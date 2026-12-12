<?php

namespace App\WhatsApp\Flow\Definitions;

use App\Models\AdvertBooking;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\NotificationService;
use App\WhatsApp\Flow\AbstractFlow;
use App\WhatsApp\Flow\FlowResult;
use App\WhatsApp\Session\SessionContext;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Book and PAY for a sponsored advert campaign. Flow id: 'advertise'.
 *   pick_package → confirm (⇄ boost: add daily ad budget) → charge
 *
 * Deliberately minimal: the customer only picks a package and pays. Everything
 * else — what they're promoting, their page, the areas to target — is gathered
 * by the team afterwards (and the video, on the tiers that include one, is
 * AI-generated). Flat-priced (config/adverts.php), paid from the wallet, and
 * fulfilled by a human, so it creates an AdvertBooking for the team rather than
 * dispatching upstream. Money-safe: the wallet is only debited on an explicit
 * confirmation, inside a transaction under a row lock.
 */
class AdvertiseFlow extends AbstractFlow
{
    public function id(): string
    {
        return 'advertise';
    }

    public function entryState(): string
    {
        return 'pick_package';
    }

    public function authRequired(): bool
    {
        return true;
    }

    /** Ordered package keys, so a tapped/typed number maps to a package. */
    private function keys(): array
    {
        return array_keys(AdvertBooking::packages());
    }

    public function prompt(string $state, SessionContext $ctx): FlowResult
    {
        // The AI may already have recommended a package — consume it and jump
        // straight to payment. Nothing else is collected here.
        $package = mb_strtolower(trim((string) $ctx->pullPrefill('package')));
        if ($package !== '' && AdvertBooking::package($package)) {
            $ctx->set('ad_package', $package);
            $this->quotePrice($package, $ctx);
            $ctx->forget('_ad_extra_per_day');
        }

        if (! $ctx->has('ad_package')) {
            return $this->packageMenu();
        }

        return $this->confirmPrompt($ctx);
    }

    public function handle(string $state, string $input, SessionContext $ctx): FlowResult
    {
        return match ($state) {
            'confirm' => $this->confirm($input, $ctx),
            'boost' => $this->pickBoost($input, $ctx),
            default => $this->pickPackage($input, $ctx),
        };
    }

    // ── Steps ────────────────────────────────────────────────────────────────

    private function packageMenu(): FlowResult
    {
        $rows = [];
        $i = 1;
        foreach (AdvertBooking::packages() as $key => $pkg) {
            $price = '$'.number_format((float) $pkg['price'], 2);
            $tag = ! empty($pkg['includes_video']) ? '🎬 ' : '';
            $q = AdvertBooking::quote($key);
            $budget = $q ? '$'.number_format($q['budget_per_day'], 2).'/day ad budget. ' : '';
            $rows[] = [
                'id' => 'fs:'.$i,
                'title' => $pkg['label'].' — '.$price,
                'description' => mb_substr($tag.(! empty($pkg['recommended']) ? '⭐ ' : '').$budget.($pkg['blurb'] ?? ''), 0, 72),
            ];
            $i++;
        }

        $result = FlowResult::step(
            "📣 *Sponsored adverts*\n\nWe run the campaign for you on Facebook & Instagram to put you in front of new customers.\n\n🔍 *No hidden costs:* every price shows exactly where your money goes. The ad budget is paid straight to Meta, payment charges are passed on at cost, and our management fee is listed separately.\n\nPick a package — from a quick 1-day test to a full month. 🎬 = we make you an AI video advert:",
            'pick_package'
        )->withList('Choose package', [['title' => 'Packages', 'rows' => $rows]], 'Advertise', 'Ad budget + charges included');
        $this->attachImage($result, AdvertBooking::overviewImage());

        return $result;
    }

    private function pickPackage(string $input, SessionContext $ctx): FlowResult
    {
        $keys = $this->keys();
        $idx = (int) preg_replace('/\D+/', '', $input) - 1;
        $key = $keys[$idx] ?? null;

        // Also accept the package said by name ("1 week", "the 20 one").
        if ($key === null) {
            $t = mb_strtolower($input);
            foreach (AdvertBooking::packages() as $k => $pkg) {
                if (str_contains($t, mb_strtolower((string) $pkg['label'])) || str_contains($t, $k)) {
                    $key = $k;
                    break;
                }
            }
        }

        if ($key === null) {
            return FlowResult::retry('Please pick one of the packages by number, or type *cancel*.', 'pick_package');
        }

        $ctx->set('ad_package', $key);
        $this->quotePrice($key, $ctx);
        $ctx->forget('_ad_extra_per_day');

        return $this->confirmPrompt($ctx);
    }

    /**
     * Lock in the price the customer is actually being shown right now — as a
     * '_'-prefixed key so it survives a flow reset (e.g. a deposit detour),
     * and so a later reprice can never change what THIS booking charges once
     * it's been quoted. Honors the grandfather window in AdvertBooking::
     * priceFor() for an existing contact caught mid price-change.
     */
    private function quotePrice(string $key, SessionContext $ctx): void
    {
        $since = WhatsAppAccount::where('wa_phone', $ctx->phone)->value('created_at');
        $price = AdvertBooking::priceFor($key, $since ? Carbon::parse($since) : null);
        $ctx->set('_ad_quoted_price', $price);
    }

    /**
     * The live quote for this conversation: the locked base price plus any
     * extra daily budget the customer added. Null if the stored choice is no
     * longer valid (e.g. the extra-budget options changed mid-conversation).
     */
    private function currentQuote(SessionContext $ctx): ?array
    {
        $key = (string) $ctx->get('ad_package');
        if (! $ctx->has('_ad_quoted_price')) {
            $this->quotePrice($key, $ctx);
        }
        $extra = (float) $ctx->get('_ad_extra_per_day', 0);
        $base = (float) $ctx->get('_ad_quoted_price');

        $quote = AdvertBooking::quote($key, $extra, null, $base);
        if ($quote === null && $extra > 0) {
            $ctx->forget('_ad_extra_per_day');
            $quote = AdvertBooking::quote($key, 0.0, null, $base);
        }

        return $quote;
    }

    private function confirmPrompt(SessionContext $ctx): FlowResult
    {
        $user = $this->user($ctx);
        $cur = $this->currency($ctx);
        $pkg = AdvertBooking::package((string) $ctx->get('ad_package')) ?? [];
        $q = $this->currentQuote($ctx);
        if (! $pkg || ! $q) {
            $ctx->forget('ad_package');

            return $this->packageMenu();
        }
        $total = $q['total'];
        $balance = (float) ($user?->balance ?? 0);
        $video = ! empty($pkg['includes_video']);
        $canBoost = AdvertBooking::extraBudgetOptions() !== [];

        $summary = "🧾 *Confirm your advert*\n\n"
            ."Package: *{$pkg['label']}*".($video ? ' 🎬 _(includes an AI video advert)_' : '')."\n\n"
            .$this->breakdown($q)."\n"
            .'Balance: '.$this->money($balance, $cur)."\n\n"
            ."Once you pay, our team messages you here to get your advert details (what you're promoting, your page, the areas to target)"
            .($video ? ' and create your AI video' : '').". 🚀\n\n"
            .($canBoost && $q['extra_per_day'] <= 0 ? "💡 Want to reach more people every day? Tap *🚀 Add budget*.\n\n" : '');

        $boost = ['id' => 'fs:boost', 'title' => $q['extra_per_day'] > 0 ? '🚀 Change budget' : '🚀 Add budget'];

        if ($balance < $total) {
            $short = round($total - $balance, 2);
            // Hand the exact shortfall to the deposit flow, same as an order.
            $ctx->set('_prefill_amount', $short);

            $result = FlowResult::step(
                $summary."⚠️ You're a bit short — you need *".$this->money($short, $cur)."* more.\n\n"
                .'Top up first (I\'ve got the amount ready 👍), then confirm your advert.',
                'confirm'
            )->withButtons(array_values(array_filter([
                ['id' => 'fl_deposit', 'title' => '💰 Deposit'],
                $canBoost ? $boost : null,
                ['id' => 'fs:cancel', 'title' => '✖ Cancel'],
            ])));
        } else {
            $result = FlowResult::step($summary.'Book & pay now?', 'confirm')->withButtons(array_values(array_filter([
                ['id' => 'fs:yes', 'title' => '✅ Pay & book'],
                $canBoost ? $boost : null,
                ['id' => 'fs:cancel', 'title' => '✖ Cancel'],
            ])));
        }

        // The package card shows the list price and its budget split. Only
        // send it when that's exactly what's being charged, so the picture
        // never contradicts the total (grandfathered price, or extra budget).
        if ($q['extra_per_day'] <= 0 && abs($q['total'] - (float) ($pkg['price'] ?? 0)) < 0.005) {
            $this->attachImage($result, $pkg['image'] ?? null);
        }

        return $result;
    }

    /** Where the money goes, in plain WhatsApp text. */
    private function breakdown(array $q): string
    {
        return '📢 Ad budget (paid to Meta): *'.$this->usd($q['total_budget'])."*\n"
            .'   ↳ about *'.$this->usd($q['budget_per_day']).'/day* for '.$q['days'].' day'.($q['days'] > 1 ? 's' : '')."\n"
            .'🏦 Payment charges (DSTW 15.5%, card & tax, at cost): '.$this->usd($q['payment_charges'])."\n"
            .'🛠 Our management fee: '.$this->usd($q['management_fee'])."\n"
            .'💵 *Total to pay: '.$this->usd($q['total'])."*\n";
    }

    /** "Add budget": every option shows the new daily budget and the new total. */
    private function boostMenu(SessionContext $ctx): FlowResult
    {
        $key = (string) $ctx->get('ad_package');
        $base = (float) $ctx->get('_ad_quoted_price');
        $current = (float) $ctx->get('_ad_extra_per_day', 0);
        $perDollar = $this->usd(1 + (float) config('adverts.extra_budget.fee_rate', 0));

        $rows = [];
        foreach ([0.0, ...AdvertBooking::extraBudgetOptions()] as $i => $perDay) {
            $q = AdvertBooking::quote($key, $perDay, null, $base);
            if (! $q) {
                continue;
            }
            $rows[] = [
                'id' => 'fs:b'.$i,
                'title' => ($perDay > 0 ? '+$'.rtrim(rtrim(number_format($perDay, 2), '0'), '.').'/day' : 'As packaged').' — '.$this->usd($q['total']),
                'description' => mb_substr(($perDay == $current ? '✓ ' : '').'Ad budget '.$this->usd($q['budget_per_day']).'/day ('.$this->usd($q['total_budget']).' total)', 0, 72),
            ];
        }

        return FlowResult::step(
            "🚀 *Add more daily budget*\n\nMore budget = your advert reaches more people every day. "
            ."Each extra \$1 of ad budget costs {$perDollar}, with DSTW, card and management charges included.\n\nPick an option:",
            'boost'
        )->withList('Choose budget', [['title' => 'Daily budget', 'rows' => $rows]], 'Ad budget', 'Totals include all charges');
    }

    private function pickBoost(string $input, SessionContext $ctx): FlowResult
    {
        $t = mb_strtolower(trim($input));
        $options = [0.0, ...AdvertBooking::extraBudgetOptions()];

        if (in_array($t, ['back', 'cancel', 'no', 'keep'], true)) {
            return $this->confirmPrompt($ctx);
        }

        // A tapped row (b0, b1…) or its 1-based number as typed.
        $idx = preg_match('/^b(\d+)$/', $t, $m) ? (int) $m[1] : (ctype_digit($t) ? (int) $t - 1 : null);
        if ($idx === null || ! array_key_exists($idx, $options)) {
            return FlowResult::retry('Please pick one of the budget options, or type *back*.', 'boost');
        }

        $options[$idx] > 0
            ? $ctx->set('_ad_extra_per_day', $options[$idx])
            : $ctx->forget('_ad_extra_per_day');

        return $this->confirmPrompt($ctx);
    }

    private function confirm(string $input, SessionContext $ctx): FlowResult
    {
        $t = mb_strtolower(trim($input));

        if (in_array($t, ['boost', 'budget', 'add budget', 'more budget', 'more'], true) && AdvertBooking::extraBudgetOptions() !== []) {
            return $this->boostMenu($ctx);
        }

        if (! in_array($t, ['yes', 'y', 'confirm', 'ok', 'pay', 'book', 'start', 'yebo', 'ehe'], true)) {
            if (in_array($t, ['no', 'n', 'cancel', 'stop', 'kwete', 'hatshi'], true)) {
                return FlowResult::fail('No problem — advert cancelled. Type *advertise* whenever you\'re ready.');
            }

            return FlowResult::retry('Tap *✅ Pay & book* (or reply *YES*) to confirm — or *✖ Cancel* to stop.', 'confirm')
                ->withButtons([
                    ['id' => 'fs:yes', 'title' => '✅ Pay & book'],
                    ['id' => 'fs:cancel', 'title' => '✖ Cancel'],
                ]);
        }

        $user = $this->user($ctx);
        if (! $user) {
            return FlowResult::fail('Please try again from the *menu*.');
        }

        $key = (string) $ctx->get('ad_package');
        $pkg = AdvertBooking::package($key);
        if (! $pkg) {
            return FlowResult::fail('Something went wrong setting that up. Type *advertise* to start again.');
        }

        $days = (int) ($pkg['days'] ?? 0);
        // The price actually SHOWN at confirm — the locked base price plus the
        // extra budget chosen — never re-read fresh here, so a reprice between
        // "here's your total" and "yes, book it" can't change what's charged.
        $q = $this->currentQuote($ctx);
        if (! $q) {
            return FlowResult::fail('Something went wrong setting that up. Type *advertise* to start again.');
        }
        $total = $q['total'];
        $cur = $this->currency($ctx);

        try {
            $booking = DB::transaction(function () use ($user, $ctx, $key, $pkg, $days, $total, $q): ?AdvertBooking {
                $locked = User::lockForUpdate()->find($user->id);
                if (! $locked || (float) $locked->balance < $total) {
                    return null; // funds moved between confirm and tap
                }

                $booking = AdvertBooking::create([
                    'user_id' => $locked->id,
                    'wa_phone' => $ctx->phone,
                    'package' => $key,
                    'days' => $days,
                    'total' => $total,
                    'ad_budget' => $q['total_budget'],
                    'extra_budget_per_day' => $q['extra_per_day'],
                    'fee' => $q['total_fee'],
                    'payment_charges' => $q['payment_charges'],
                    'status' => 'pending_setup',
                ]);

                $charged = $locked->deductBalance(
                    $total,
                    null, // not a catalogue order — referenced in the note instead
                    "Advert booking #{$booking->id} — {$pkg['label']}"
                );

                if (! $charged) {
                    throw new \RuntimeException('Advert charge failed inside transaction.');
                }

                return $booking;
            });
        } catch (\Throwable $e) {
            Log::error('Advert booking failed', ['phone' => $ctx->phone, 'message' => $e->getMessage()]);

            return FlowResult::fail('⚠️ Something went wrong taking that payment — nothing was charged. Type *advertise* to try again.');
        }

        if (! $booking) {
            return FlowResult::fail('Your balance changed — top up and type *advertise* to finish. No money was taken.');
        }

        $ctx->forget('_ad_extra_per_day');
        $this->alertTeam($booking, $user->name ?? 'Customer');

        $video = ! empty($pkg['includes_video']);

        return FlowResult::complete(
            "🎉 *Your advert is booked & paid!*\n\n"
            ."📣 *{$pkg['label']}* advert".($video ? ' 🎬 with an AI video' : '')."\n"
            .'Total paid: *'.$this->money($total, $cur)."*\n"
            .'Ad budget: *'.$this->money($q['budget_per_day'], $cur).'/day* ('.$this->money($q['total_budget'], $cur)." in total)\n"
            .'Reference: *#'.$booking->id."*\n\n"
            ."Our team will message you *right here* shortly to get your details — what you're promoting, your Facebook/Instagram page, and the areas to target"
            .($video ? ' — then create your AI video advert and get it live.' : ' — then get it live.')
            .' 🚀'
        );
    }

    // ── Helpers ──────────────────────────────────────────────────────────────

    private function alertTeam(AdvertBooking $booking, string $customer): void
    {
        try {
            NotificationService::notifyAdmins(
                'admin_advert_booking',
                "New advert booking #{$booking->id}",
                "{$customer} paid {$booking->total} for a {$booking->durationLabel()} advert"
                .($booking->includesVideo() ? ' 🎬 (GENERATE AI VIDEO). ' : ' (boost-only). ')
                .(($line = $booking->metaBudgetLine()) ? $line.'. ' : '')
                .'MESSAGE THEM to collect: what they\'re promoting, their page link, and the target areas. '
                .'Then set the campaign up and reply on WhatsApp.',
                [
                    'advert_booking_id' => $booking->id,
                    'wa_phone' => $booking->wa_phone,
                    'amount' => (string) $booking->total,
                ],
            );
        } catch (\Throwable $e) {
            // The booking is paid for — never fail it on a notification hiccup.
            Log::warning('Advert booking admin notify failed', ['id' => $booking->id, 'message' => $e->getMessage()]);
        }
    }

    /** Advert prices are set in USD (config/adverts.php), whatever the wallet's label. */
    private function usd(float $amount): string
    {
        return '$'.number_format($amount, 2);
    }

    private function currency(SessionContext $ctx): string
    {
        return $this->user($ctx)?->currency ?? 'USD';
    }

    /**
     * Attach a branded graphic (public/-relative path) to a step, if one is
     * actually configured and present. Missing/unset stays silent rather than
     * sending a broken image — a step's text always stands on its own.
     */
    private function attachImage(FlowResult $result, ?string $path): void
    {
        if ($path === null || $path === '' || ! is_file(public_path($path))) {
            return;
        }

        $result->withMedia('image', asset($path));
    }
}

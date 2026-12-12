<?php

namespace App\Services;

use App\Http\Controllers\AuthController;
use App\Models\AdvertBooking;
use App\Models\AuditLog;
use App\Models\ManualPaymentDetail;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\Paynow\PaynowMobileService;
use App\WhatsApp\Auth\WhatsAppRegistrar;
use App\WhatsApp\Messaging\Responder;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Paynow\Payments\Paynow;

/**
 * Pay-as-you-book for sponsored adverts, with or without an account.
 *
 * Two ways to pay:
 *  - MANUAL (default): the customer sends money to one of the accounts the
 *    admin configured under manual payment details (EcoCash, bank, ...),
 *    uploads proof, and an admin approves it in the deposit queue. No
 *    gateway fee.
 *  - GATEWAY (config adverts.checkout.gateway): Paynow express / web,
 *    confirmed automatically, at Paynow's collection fee.
 *
 * The booking is created up front as 'awaiting_payment' and linked to a
 * pending deposit for the exact total. When that deposit is credited
 * (webhook, return URL or the checkout page polling, whichever lands first)
 * the money goes into the customer's wallet and fulfil() immediately spends it
 * on the booking, which then joins the team's setup queue. Re-using the
 * deposit pipeline means one tested crediting path and no money held anywhere
 * except the customer's own wallet: if anything after the credit fails, the
 * funds are simply sitting in their balance.
 */
class AdvertCheckoutService
{
    /** Paynow methods a checkout can use when the gateway is on. O'mari is left out: its OTP step is account-only today. */
    public const GATEWAY_METHODS = ['ecocash', 'onemoney', 'innbucks', 'paynow'];

    private const GATEWAY_LABELS = ['ecocash' => 'EcoCash', 'onemoney' => 'OneMoney', 'innbucks' => 'InnBucks', 'paynow' => 'Card / other (Paynow)'];

    /** Unpaid checkouts one account may have open at once (each is a row in someone's queue). */
    public const MAX_OPEN = 3;

    public function __construct(
        private readonly Application $app,
        private readonly DepositService $deposits,
        private readonly PaynowMobileService $mobile,
    ) {}

    /**
     * What the checkout offers, in display order: the admin's manual payment
     * details first, then (only if enabled) Paynow methods not already
     * covered by a manual entry of the same key.
     *
     * @return list<array{key:string, label:string, kind:'manual'|'gateway'}>
     */
    public function methods(): array
    {
        $manual = $this->manualDetails()->map(fn (ManualPaymentDetail $d) => [
            'key' => (string) $d->method_key, 'label' => (string) $d->label, 'kind' => 'manual',
        ])->unique('key')->values()->all();

        if (config('adverts.checkout.gateway') && config('services.paynow.integration_id')) {
            $taken = array_column($manual, 'key');
            foreach (self::GATEWAY_METHODS as $key) {
                if (! in_array($key, $taken, true)) {
                    $manual[] = ['key' => $key, 'label' => self::GATEWAY_LABELS[$key], 'kind' => 'gateway'];
                }
            }
        }

        return $manual;
    }

    public function isManual(string $method): bool
    {
        return $this->manualDetails()->contains('method_key', $method);
    }

    /** Whether this deposit pays for an advert booking (so it is a purchase, not a top-up). */
    public static function isCheckoutDeposit(Transaction $tx): bool
    {
        return AdvertBooking::where('payment_transaction_id', $tx->id)->exists();
    }

    /** @return \Illuminate\Support\Collection<int, ManualPaymentDetail> */
    private function manualDetails()
    {
        return ManualPaymentDetail::active()->whereNull('gateway_type')->ordered()->get();
    }

    /**
     * Find the account a guest checkout belongs to, creating one when neither
     * the email nor the WhatsApp number is known.
     *
     * Only a brand-new account may be signed in automatically after payment.
     * An existing account is still credited with the booking (paying for
     * someone's advert harms nobody) but typing an email must never sign you
     * in to it: that would hand any account to whoever knows its address.
     *
     * @return array{ok:true, user:User, is_new:bool}|array{ok:false, message:string}
     */
    public function resolveGuest(string $name, string $email, string $rawPhone): array
    {
        $email = mb_strtolower(trim($email));
        $waPhone = AuthController::normalizeWhatsAppNumber($rawPhone);

        $byEmail = User::where('email', $email)->first();
        $byPhone = User::where('whatsapp_number', $waPhone)->orWhere('phone', $waPhone)->first()
            ?? WhatsAppAccount::where('wa_phone', $waPhone)->whereNotNull('user_id')->first()?->user;

        if ($byEmail && $byPhone && $byEmail->id !== $byPhone->id) {
            return ['ok' => false, 'message' => 'That email and WhatsApp number belong to two different accounts. Please log in to book.'];
        }

        if ($existing = $byEmail ?? $byPhone) {
            return ['ok' => true, 'user' => $existing, 'is_new' => false];
        }

        $result = $this->app->make(WhatsAppRegistrar::class)->register($waPhone, $name, $email, silent: true);
        if (empty($result['ok'])) {
            return ['ok' => false, 'message' => 'We could not create your account just now. Please try again.'];
        }

        return ['ok' => true, 'user' => $result['user'], 'is_new' => true];
    }

    /**
     * Create the unpaid booking and push the payment request.
     *
     * @param  array{package:string, promoting?:?string, target_link?:?string, target_audience?:?string}  $brief
     * @param  array<string, mixed>  $quote  From AdvertBooking::quote().
     * @return array{ok:bool, booking?:AdvertBooking, flow?:string, message?:string, redirect_url?:string,
     *   authorization_code?:string, authorization_expires?:string, qr_url?:string, deep_link?:string, instructions?:?string}
     */
    public function start(User $user, array $brief, array $quote, string $method, string $payPhone, string $waPhone): array
    {
        $this->expireAbandoned($user);
        if (AdvertBooking::where('user_id', $user->id)->where('status', 'awaiting_payment')->count() >= self::MAX_OPEN) {
            return ['ok' => false, 'message' => 'You already have unpaid advert bookings waiting. Finish paying for those first, or message us on WhatsApp.'];
        }

        $booking = AdvertBooking::create([
            'user_id' => $user->id,
            'wa_phone' => $waPhone,
            'package' => $brief['package'],
            'days' => (int) $quote['days'],
            'total' => $quote['total'],
            'ad_budget' => $quote['total_budget'],
            'extra_budget_per_day' => $quote['extra_per_day'],
            'fee' => $quote['total_fee'],
            'payment_charges' => $quote['payment_charges'],
            'status' => 'awaiting_payment',
            'promoting' => $brief['promoting'] ?? null,
            'target_link' => $brief['target_link'] ?? null,
            'target_audience' => $brief['target_audience'] ?? null,
        ]);

        $amount = (float) $quote['total'];

        if ($this->isManual($method)) {
            $tx = $this->pendingDeposit($user, $amount, $method, "Advert booking #{$booking->id}: awaiting proof of payment");
            $booking->update(['payment_transaction_id' => $tx->id]);

            return ['ok' => true, 'flow' => 'manual', 'manual' => $this->manualPayment($booking->fresh()), 'booking' => $booking];
        }

        if ($method === 'paynow') {
            return $this->startWeb($booking, $user, $amount);
        }

        $res = $this->mobile->initiate($user, $method, $payPhone, $amount);
        if (empty($res['ok'])) {
            $booking->update(['status' => 'payment_failed']);

            return ['ok' => false, 'message' => $res['message'] ?? 'Payment failed.'];
        }

        $booking->update(['payment_transaction_id' => $res['transaction_id']]);
        unset($res['transaction'], $res['transaction_id']);

        return $res + ['booking' => $booking];
    }

    /** Paynow's own page (cards and other wallets): redirect out, come back to the checkout page. */
    private function startWeb(AdvertBooking $booking, User $user, float $amount): array
    {
        if (empty(config('services.paynow.integration_id'))) {
            $booking->update(['status' => 'payment_failed']);

            return ['ok' => false, 'message' => 'Online payments are not available right now.'];
        }

        $tx = $this->pendingDeposit($user, $amount, 'paynow', 'Advert checkout via Paynow (PAYNOW)');
        $booking->update(['payment_transaction_id' => $tx->id]);

        try {
            $paynow = $this->paynow(route('advertise.checkout.return', $booking));
            $payment = $paynow->createPayment((string) $tx->id, (string) (config('services.paynow.test_email') ?: $user->email));
            $payment->add('Advert booking', $amount);
            $response = $paynow->send($payment);

            if (! $response->success()) {
                $this->deposits->reject($tx, 'paynow_init_failed', 'Failed to initiate Paynow transaction.');

                return ['ok' => false, 'message' => 'Could not start the payment. Please try again.'];
            }

            $tx->update(['reference' => $response->pollUrl()]);

            return ['ok' => true, 'flow' => 'redirect', 'redirect_url' => $response->redirectUrl(), 'booking' => $booking];
        } catch (\Throwable $e) {
            Log::error('Advert checkout Paynow init error', ['booking_id' => $booking->id, 'message' => $e->getMessage()]);
            $this->deposits->reject($tx, 'paynow_init_exception', 'Payment gateway error');

            return ['ok' => false, 'message' => 'Payment gateway error. Please try again later.'];
        }
    }

    /**
     * Manual checkouts with no proof after 48 hours were abandoned: release
     * them so they stop counting against MAX_OPEN and leave the review queue.
     * A booking with proof is never touched (money may have been sent).
     */
    private function expireAbandoned(User $user): void
    {
        AdvertBooking::with('paymentTransaction')
            ->where('user_id', $user->id)
            ->where('status', 'awaiting_payment')
            ->where('created_at', '<', now()->subHours(48))
            ->get()
            ->each(function (AdvertBooking $b): void {
                $tx = $b->paymentTransaction;
                if ($tx && $tx->status === 'pending' && empty($tx->proof_url) && $this->isManual((string) $tx->method)) {
                    // Quietly: nothing was sent, so no "deposit rejected" notices.
                    $tx->update(['status' => 'rejected', 'notes' => 'Advert checkout abandoned: no proof within 48 hours']);
                    $b->update(['status' => 'payment_failed']);
                }
            });
    }

    /**
     * Where and how to send the money for a manual-method booking, or null
     * when the booking isn't paid manually.
     *
     * @return array{method:string, label:string, account_name:?string, account_number:?string, instructions:?string,
     *   ussd:?string, amount:float, reference:string, proof_submitted:bool}|null
     */
    public function manualPayment(AdvertBooking $booking): ?array
    {
        $tx = $booking->paymentTransaction;
        if (! $tx || ! $this->isManual((string) $tx->method)) {
            return null;
        }

        $detail = $this->manualDetails()->firstWhere('method_key', $tx->method);
        $amount = (float) $tx->amount;

        return [
            'method' => (string) $tx->method,
            'label' => (string) $detail->label,
            'account_name' => $detail->account_name,
            'account_number' => $detail->account_number,
            'instructions' => $detail->instructions,
            'ussd' => $detail->ussdFor($amount),
            'amount' => $amount,
            'reference' => 'AD'.$booking->id,
            'proof_submitted' => ! empty($tx->proof_url),
        ];
    }

    /**
     * Attach the customer's proof of payment and put it in front of the team.
     * The admin approves it in the normal deposit queue; that credit fulfils
     * the booking through afterDepositCredited().
     */
    public function submitProof(AdvertBooking $booking, UploadedFile $file, ?string $reference): bool
    {
        $tx = $booking->paymentTransaction;
        if ($booking->status !== 'awaiting_payment' || ! $tx || $tx->status !== 'pending' || ! $this->isManual((string) $tx->method)) {
            return false;
        }

        $path = $file->store('proofs/'.$booking->user_id, 'public');
        $reference = $reference !== null ? trim($reference) : '';
        $tx->update([
            'proof_url' => '/storage/'.$path,
            'notes' => "Advert booking #{$booking->id} (ref AD{$booking->id}): proof submitted, awaiting approval"
                .($reference !== '' ? ". Customer's payment reference: {$reference}" : ''),
        ]);

        AuditLog::dispatchLog(
            action: 'transaction.deposit_proof_submitted',
            userId: (int) $booking->user_id,
            modelType: Transaction::class,
            modelId: (int) $tx->id,
            newValues: ['proof_url' => $tx->proof_url, 'advert_booking_id' => $booking->id],
        );

        try {
            $user = $booking->user;
            $amount = number_format((float) $tx->amount, 2);
            NotificationService::notifyAdmins(
                'admin_deposit_proof',
                'Advert payment proof submitted',
                "{$user?->name} sent proof for \${$amount} ({$tx->method}) for advert booking #{$booking->id}, ref AD{$booking->id}"
                    .($reference !== '' ? ", their reference {$reference}" : '')
                    .". Check it against the account statement, not the screenshot, then approve deposit #{$tx->id} in Transactions.",
                [
                    'transaction_id' => (int) $tx->id,
                    'user_name' => $user?->name,
                    'amount' => $amount,
                    'amount_display' => "\${$amount} {$tx->method}",
                    'method' => $tx->method,
                    'source' => 'advert_checkout',
                ],
            );
        } catch (\Throwable $e) {
            Log::warning('Advert proof admin notify failed', ['booking_id' => $booking->id, 'message' => $e->getMessage()]);
        }

        return true;
    }

    /**
     * Ask Paynow where an unpaid booking's payment stands, resolving it the
     * same way the webhook would. Returns the booking's fresh status.
     */
    public function refresh(AdvertBooking $booking): string
    {
        $tx = $booking->paymentTransaction;

        if ($booking->status === 'awaiting_payment' && $tx) {
            if ($tx->status === 'pending' && str_starts_with((string) $tx->reference, 'http')) {
                try {
                    $remote = $this->paynow()->pollTransaction($tx->reference);
                    if ($remote && $remote->paid()) {
                        $this->deposits->credit($tx, 'advert_checkout_poll');
                    } elseif ($remote && in_array($remote->status(), ['cancelled', 'failed'], true)) {
                        $this->deposits->reject($tx, 'advert_checkout_poll');
                    }
                } catch (\Throwable $e) {
                    Log::warning('Advert checkout poll error', ['booking_id' => $booking->id, 'message' => $e->getMessage()]);
                }
            }

            // Covers a credit that landed before the booking was linked, and
            // any earlier hook that failed: fulfil() is idempotent.
            $tx->refresh();
            if ($tx->status === 'completed') {
                $this->fulfil($booking);
            } elseif ($tx->status === 'rejected') {
                $booking->update(['status' => 'payment_failed']);
            }
        }

        return (string) $booking->fresh()->status;
    }

    /**
     * DepositService hook: a deposit was credited; book the advert it was
     * paying for, if any. Returns true when the deposit belongs to a booking,
     * so the generic "deposit confirmed, your balance is..." notice is skipped.
     */
    public function afterDepositCredited(Transaction $tx): bool
    {
        if (! self::isCheckoutDeposit($tx)) {
            return false;
        }

        $booking = AdvertBooking::where('payment_transaction_id', $tx->id)->where('status', 'awaiting_payment')->first();
        if ($booking) {
            $this->fulfil($booking);
        }

        return true;
    }

    /** DepositService hook: the payment failed or was cancelled. */
    public function afterDepositRejected(Transaction $tx): void
    {
        AdvertBooking::where('payment_transaction_id', $tx->id)
            ->where('status', 'awaiting_payment')
            ->update(['status' => 'payment_failed']);
    }

    /**
     * Spend the credited deposit on the booking. Idempotent and race-safe:
     * the booking row is locked and re-checked, so a webhook and a poll
     * arriving together charge once.
     */
    public function fulfil(AdvertBooking $booking): bool
    {
        $paid = DB::transaction(function () use ($booking): bool {
            $locked = AdvertBooking::lockForUpdate()->find($booking->id);
            if (! $locked || $locked->status !== 'awaiting_payment') {
                return false;
            }

            $user = User::lockForUpdate()->find($locked->user_id);
            $total = (float) $locked->total;
            if (! $user || (float) $user->balance < $total) {
                // Leave it awaiting; the money (if any) stays in their wallet.
                Log::warning('Advert checkout: credited but balance short', ['booking_id' => $locked->id]);

                return false;
            }

            if (! $user->deductBalance($total, null, "Advert booking #{$locked->id} — ".$locked->packageLabel())) {
                throw new \RuntimeException('Advert checkout charge failed inside transaction.');
            }

            // The 2-day setup promise runs from payment, not from when the
            // checkout form was opened.
            $locked->forceFill(['status' => 'pending_setup', 'created_at' => now()])->save();

            return true;
        });

        if ($paid) {
            $booking->refresh();
            AuditLog::dispatchLog(
                action: 'advert.checkout_paid',
                userId: (int) $booking->user_id,
                modelType: AdvertBooking::class,
                modelId: (int) $booking->id,
                newValues: ['total' => (string) $booking->total, 'transaction_id' => $booking->payment_transaction_id],
            );
            $this->notifyTeam($booking);
            $this->notifyCustomer($booking);
        }

        return $paid;
    }

    /** Tell the customer the payment landed (WhatsApp if their window is open, plus in-app). */
    private function notifyCustomer(AdvertBooking $booking): void
    {
        $label = $booking->packageLabel();
        $text = "✅ *Payment received!* Your *{$label}* advert (booking #{$booking->id}) is booked. "
            .'Our team will message you here to confirm the details, and it goes live within 2 days.';

        try {
            NotificationService::notify((int) $booking->user_id, 'advert_booking_paid', 'Advert booked', "Payment received. Your {$label} advert is booked.", []);
        } catch (\Throwable $e) {
            Log::warning('Advert paid in-app notice failed', ['booking_id' => $booking->id, 'message' => $e->getMessage()]);
        }

        if ($booking->wa_phone) {
            try {
                $this->app->make(Responder::class)->send((string) $booking->wa_phone, $text, ['handled_by' => 'system', 'intent' => 'advert_paid']);
            } catch (\Throwable $e) {
                Log::warning('Advert paid WhatsApp notice failed', ['booking_id' => $booking->id, 'message' => $e->getMessage()]);
            }
        }
    }

    /** Tell the team a paid booking is waiting for setup. */
    public function notifyTeam(AdvertBooking $booking): void
    {
        $user = $booking->user;

        try {
            NotificationService::notifyAdmins(
                'admin_advert_booking',
                "New advert booking #{$booking->id}",
                "{$user?->name} paid {$booking->total} for a {$booking->durationLabel()} advert"
                .($booking->includesVideo() ? ' 🎬 (GENERATE AI VIDEO). ' : ' (boost-only). ')
                .$booking->metaBudgetLine().'. '
                .($booking->promoting
                    ? "Brief: {$booking->promoting}"
                        .($booking->target_link ? " | {$booking->target_link}" : '')
                        .($booking->target_audience ? " | Audience: {$booking->target_audience}" : '')
                        .'. Confirm anything missing, set the campaign up and reply on WhatsApp.'
                    : 'MESSAGE THEM to collect: what they\'re promoting, their page link, and the target areas. '
                        .'Then set the campaign up and reply on WhatsApp.'),
                [
                    'advert_booking_id' => $booking->id,
                    'wa_phone' => $booking->wa_phone,
                    'amount' => (string) $booking->total,
                ],
            );
        } catch (\Throwable $e) {
            Log::warning('Advert booking admin notify failed', ['id' => $booking->id, 'message' => $e->getMessage()]);
        }
    }

    private function pendingDeposit(User $user, float $amount, string $method, string $notes): Transaction
    {
        return Transaction::create([
            'user_id' => $user->id,
            'type' => 'deposit',
            'amount' => $amount,
            'balance_before' => (float) $user->balance,
            'balance_after' => (float) $user->balance, // not credited yet
            'method' => $method,
            'status' => 'pending',
            'notes' => $notes,
        ]);
    }

    private function paynow(?string $returnUrl = null): Paynow
    {
        if ($this->app->bound(Paynow::class)) {
            return $this->app->make(Paynow::class);
        }

        return new Paynow(
            config('services.paynow.integration_id'),
            config('services.paynow.integration_key'),
            $returnUrl ?? route('advertise.index'),
            route('paynow.update'),
        );
    }
}

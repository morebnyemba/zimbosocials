<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\AdvertCheckoutService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Web counterpart to the WhatsApp AdvertiseFlow: browse sponsored-advert
 * packages and pay for one from the wallet. Same shape — pick a package, see
 * the total, confirm — and the same money-safe charge (row-locked transaction,
 * debited only on explicit submit) and grandfather-price honoring for an
 * existing customer caught mid price-change. See AdvertBooking::priceFor().
 */
class AdvertiseController extends Controller
{
    public function index(Request $request): Response
    {
        // Public: a guest configures and pays through the checkout
        // (AdvertCheckoutController) and is signed in once it clears.
        $user = Auth::user();
        $since = $user?->created_at;

        $packages = collect(AdvertBooking::packages())->map(function (array $pkg, string $key) use ($since) {
            $pkg['key'] = $key;
            $pkg['price'] = AdvertBooking::priceFor($key, $since);
            // Every extra-budget option pre-quoted by the server, so the page
            // only looks prices up; the server re-quotes on submit anyway.
            $pkg['quote'] = AdvertBooking::quote($key, 0, $since);
            $pkg['quotes'] = AdvertBooking::quoteOptions($key, $since);

            return $pkg;
        })->values();

        // The customer's own campaigns with their latest results. Spend is
        // deliberately left out (see AdvertResult::forCustomer()).
        $picks = app(\App\Services\AdvertConceptPick::class);
        $campaigns = $user === null ? collect() : AdvertBooking::where('user_id', $user->id)
            ->paid()
            ->with('latestResult')
            ->latest()
            ->limit(20)
            ->get()
            ->map(fn (AdvertBooking $b) => [
                'id' => $b->id,
                'label' => $b->packageLabel(),
                'status' => $b->status,
                'promoting' => $b->promoting,
                'total' => (float) $b->total,
                'ad_budget' => $b->ad_budget !== null ? (float) $b->ad_budget : null,
                'booked_at' => $b->created_at?->toIso8601String(),
                'started_at' => $b->started_at?->toIso8601String(),
                'ends_at' => $b->ends_at?->toIso8601String(),
                'results' => $b->latestResult?->forCustomer(),
                'video_pick' => $picks->forCustomer($b),
            ]);

        // Back from Paynow's page with the payment still clearing: the page
        // picks the checkout up and keeps polling it.
        $resume = (int) $request->query('checkout', 0);
        $resume = $resume > 0 && ($request->session()->has('advert_checkout.'.$resume)
            || ($user && AdvertBooking::where('id', $resume)->where('user_id', $user->id)->exists())) ? $resume : null;

        // "Book now" on a public plan card lands here with that plan (and any
        // extra daily budget) already picked. Unknown values are ignored.
        $wanted = (string) $request->query('package', '');
        $extra = (float) $request->query('extra', 0);
        $preselect = AdvertBooking::package($wanted) ? [
            'package' => $wanted,
            'extra' => $extra > 0 && AdvertBooking::isValidExtraBudget($extra) ? $extra : 0,
        ] : null;

        return Inertia::render('Advertise/Index', [
            'packages' => $packages,
            'preselect' => $preselect,
            'checkout' => [
                'methods' => app(AdvertCheckoutService::class)->methods(),
                'resume' => $resume ? ['booking_id' => $resume, 'status_url' => route('advertise.checkout.status', $resume)] : null,
            ],
            'recommended' => AdvertBooking::recommendedKey(),
            'campaigns' => $campaigns,
            'extraBudget' => [
                'options' => AdvertBooking::extraBudgetOptions(),
                'fee_rate' => (float) config('adverts.extra_budget.fee_rate', 0),
            ],
        ]);
    }

    /** The customer chooses which approved video concept we produce. */
    public function pickVideo(Request $request, AdvertBooking $booking): RedirectResponse
    {
        abort_unless($booking->user_id !== null && $booking->user_id === $request->user()->id, 404);
        $data = $request->validate(['concept' => ['required', 'integer', 'min:1', 'max:3']]);

        $res = app(\App\Services\AdvertConceptPick::class)->pick($booking, (int) $data['concept'], 'web');

        return $res['ok']
            ? back()->with('success', "Great choice! We'll make \"{$res['title']}\" for your advert.")
            : back()->with('error', $res['message']);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $request->validate([
            'package' => ['required', 'string'],
            'extra_budget_per_day' => ['nullable', 'numeric', 'min:0'],
            // Optional brief, so setup can start without a WhatsApp round trip.
            'promoting' => ['nullable', 'string', 'max:160'],
            'target_link' => ['nullable', 'url:http,https', 'max:500'],
            'target_audience' => ['nullable', 'string', 'max:300'],
        ]);

        $pkg = AdvertBooking::package($data['package']);
        if (! $pkg) {
            return back()->withErrors(['package' => 'Please pick a valid package.']);
        }

        $user = Auth::user();
        $quote = AdvertBooking::quote($data['package'], (float) ($data['extra_budget_per_day'] ?? 0), $user->created_at);
        if (! $quote) {
            return back()->withErrors(['extra_budget_per_day' => 'Please pick one of the listed daily budget options.']);
        }
        $total = $quote['total'];
        $days = (int) ($pkg['days'] ?? 0);

        try {
            $booking = DB::transaction(function () use ($user, $data, $pkg, $days, $total, $quote): ?AdvertBooking {
                $locked = User::lockForUpdate()->find($user->id);
                if (! $locked || (float) $locked->balance < $total) {
                    return null;
                }

                $booking = AdvertBooking::create([
                    'user_id' => $locked->id,
                    'wa_phone' => WhatsAppAccount::where('user_id', $locked->id)->value('wa_phone'),
                    'package' => $data['package'],
                    'days' => $days,
                    'total' => $total,
                    'ad_budget' => $quote['total_budget'],
                    'extra_budget_per_day' => $quote['extra_per_day'],
                    'fee' => $quote['total_fee'],
                    'payment_charges' => $quote['payment_charges'],
                    'status' => 'pending_setup',
                    'promoting' => $data['promoting'] ?? null,
                    'target_link' => $data['target_link'] ?? null,
                    'target_audience' => $data['target_audience'] ?? null,
                ]);

                $charged = $locked->deductBalance(
                    $total,
                    null,
                    "Advert booking #{$booking->id} — {$pkg['label']}"
                );

                if (! $charged) {
                    throw new \RuntimeException('Advert charge failed inside transaction.');
                }

                return $booking;
            });
        } catch (\Throwable $e) {
            Log::error('Web advert booking failed', ['user_id' => $user->id, 'message' => $e->getMessage()]);

            return back()->withErrors(['package' => 'Something went wrong taking that payment — nothing was charged.']);
        }

        if (! $booking) {
            return back()->withErrors(['balance' => 'Insufficient balance for this package.']);
        }

        app(AdvertCheckoutService::class)->notifyTeam($booking);

        return redirect()->route('advertise.index')
            ->with('success', "Booked! Your {$booking->packageLabel()} advert is paid for — our team will reach out to get your details.");
    }
}

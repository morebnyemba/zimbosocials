<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\NotificationService;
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
    public function index(): Response
    {
        $user = Auth::user();
        $since = $user->created_at;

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
        $campaigns = AdvertBooking::where('user_id', $user->id)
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
            ]);

        return Inertia::render('Advertise/Index', [
            'packages' => $packages,
            'recommended' => AdvertBooking::recommendedKey(),
            'campaigns' => $campaigns,
            'extraBudget' => [
                'options' => AdvertBooking::extraBudgetOptions(),
                'fee_rate' => (float) config('adverts.extra_budget.fee_rate', 0),
            ],
        ]);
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

        try {
            NotificationService::notifyAdmins(
                'admin_advert_booking',
                "New advert booking #{$booking->id}",
                "{$user->name} paid {$booking->total} for a {$booking->durationLabel()} advert"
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

        return redirect()->route('advertise.index')
            ->with('success', "Booked! Your {$booking->packageLabel()} advert is paid for — our team will reach out to get your details.");
    }
}

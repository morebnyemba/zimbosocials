<?php

namespace App\Services;

use App\Http\Controllers\AuthController;
use App\Models\AdvertBooking;
use App\Models\AuditLog;
use App\Models\Transaction;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\Paynow\PaynowMobileService;
use App\WhatsApp\Auth\WhatsAppRegistrar;
use Illuminate\Contracts\Foundation\Application;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Paynow\Payments\Paynow;

/**
 * Pay-as-you-book for sponsored adverts, with or without an account.
 *
 * The booking is created up front as 'awaiting_payment' and linked to a
 * pending Paynow deposit for the exact total. When that deposit is credited
 * (webhook, return URL or the checkout page polling, whichever lands first)
 * the money goes into the customer's wallet and fulfil() immediately spends it
 * on the booking, which then joins the team's setup queue. Re-using the
 * deposit pipeline means one tested crediting path and no money held anywhere
 * except the customer's own wallet: if anything after the credit fails, the
 * funds are simply sitting in their balance.
 */
class AdvertCheckoutService
{
    /** Methods a checkout can pay with. O'mari is left out: its OTP step is account-only today. */
    public const METHODS = ['ecocash', 'onemoney', 'innbucks', 'paynow'];

    public function __construct(
        private readonly Application $app,
        private readonly DepositService $deposits,
        private readonly PaynowMobileService $mobile,
    ) {}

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

        $tx = $this->pendingDeposit($user, $amount, 'paynow');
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

    /** DepositService hook: a deposit was credited; book the advert it was paying for, if any. */
    public function afterDepositCredited(Transaction $tx): void
    {
        $booking = AdvertBooking::where('payment_transaction_id', $tx->id)->where('status', 'awaiting_payment')->first();
        if ($booking) {
            $this->fulfil($booking);
        }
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
        }

        return $paid;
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

    private function pendingDeposit(User $user, float $amount, string $method): Transaction
    {
        return Transaction::create([
            'user_id' => $user->id,
            'type' => 'deposit',
            'amount' => $amount,
            'balance_before' => (float) $user->balance,
            'balance_after' => (float) $user->balance + $amount,
            'method' => $method,
            'status' => 'pending',
            'notes' => 'Advert checkout via Paynow ('.strtoupper($method).')',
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

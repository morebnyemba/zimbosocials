<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\WhatsAppAccount;
use App\Services\AdvertCheckoutService;
use App\Services\Paynow\PaynowMobileService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Validation\Rule;

/**
 * Book and pay for an advert in one go, signed in or not. A guest gives their
 * name, email and WhatsApp number; when the payment clears they are signed in
 * to the account it created (see AdvertCheckoutService::resolveGuest() for why
 * only a NEW account is ever signed in this way).
 */
class AdvertCheckoutController extends Controller
{
    private const SESSION_KEY = 'advert_checkout';

    public function __construct(private readonly AdvertCheckoutService $checkout) {}

    public function store(Request $request): JsonResponse
    {
        $guest = ! Auth::check();

        $data = $request->validate([
            'package' => ['required', 'string'],
            'extra_budget_per_day' => ['nullable', 'numeric', 'min:0'],
            'promoting' => ['nullable', 'string', 'max:160'],
            'target_link' => ['nullable', 'url:http,https', 'max:500'],
            'target_audience' => ['nullable', 'string', 'max:300'],
            'method' => ['required', Rule::in(array_column($this->checkout->methods(), 'key'))],
            'pay_phone' => ['nullable', 'string', 'max:20'],
            'name' => [Rule::requiredIf($guest), 'nullable', 'string', 'max:100'],
            'email' => [Rule::requiredIf($guest), 'nullable', 'email', 'max:190'],
            'whatsapp' => [Rule::requiredIf($guest), 'nullable', 'string', 'min:9', 'max:20'],
        ]);

        $pkg = AdvertBooking::package($data['package']);
        if (! $pkg) {
            return $this->fail('package', 'Please pick a valid package.');
        }

        if ($guest) {
            if (! app(PaynowMobileService::class)->normalizeZwPhone((string) $data['whatsapp'])) {
                return $this->fail('whatsapp', 'Please enter a valid Zimbabwean WhatsApp number (e.g. 0771234567).');
            }
            $resolved = $this->checkout->resolveGuest($data['name'], $data['email'], $data['whatsapp']);
            if (! $resolved['ok']) {
                return $this->fail('email', $resolved['message']);
            }
            $user = $resolved['user'];
            $signInAfter = $resolved['is_new'];
            $waPhone = AuthController::normalizeWhatsAppNumber($data['whatsapp']);
        } else {
            $user = $request->user();
            $signInAfter = false;
            $waPhone = WhatsAppAccount::where('user_id', $user->id)->value('wa_phone') ?? $user->whatsapp_number;
        }

        // Existing customers keep any grandfathered price; new ones get today's.
        $quote = AdvertBooking::quote($data['package'], (float) ($data['extra_budget_per_day'] ?? 0), $signInAfter ? null : $user->created_at);
        if (! $quote) {
            return $this->fail('extra_budget_per_day', 'Please pick one of the listed daily budget options.');
        }

        // Paynow mobile money is pushed to the number given, else the WhatsApp number.
        $payPhone = (string) (($data['pay_phone'] ?? null) ?: ($data['whatsapp'] ?? null) ?: $user->whatsapp_number);
        if (! $this->checkout->isManual($data['method']) && $data['method'] !== 'paynow' && $payPhone === '') {
            return $this->fail('pay_phone', 'Enter the number to pay from.');
        }
        $res = $this->checkout->start($user, $data, $quote, $data['method'], $payPhone, (string) $waPhone);

        if (empty($res['ok'])) {
            return $this->fail('pay_phone', $res['message'] ?? 'Payment failed.');
        }

        $booking = $res['booking'];
        $request->session()->put(self::SESSION_KEY.'.'.$booking->id, ['login' => $guest && $signInAfter]);
        unset($res['booking'], $res['ok']);

        return response()->json($res + [
            'success' => true,
            'booking_id' => $booking->id,
            'total' => (float) $booking->total,
            'status_url' => route('advertise.checkout.status', $booking),
        ]);
    }

    /** Polled by the checkout while a payment is confirmed (on the phone, or by our team for manual ones). */
    public function status(Request $request, AdvertBooking $booking): JsonResponse
    {
        $this->authorizeCheckout($request, $booking);

        return match ($this->checkout->refresh($booking)) {
            'awaiting_payment' => response()->json($this->pending($booking)),
            'payment_failed' => response()->json(['status' => 'failed', 'message' => $this->failedMessage($booking)]),
            default => response()->json(['status' => 'paid', 'redirect' => $this->afterPaid($request, $booking)]),
        };
    }

    /** Proof of payment for a manual method (screenshot plus, ideally, the transaction ID). */
    public function proof(Request $request, AdvertBooking $booking): JsonResponse
    {
        $this->authorizeCheckout($request, $booking);

        $data = $request->validate([
            'proof_file' => ['required', 'file', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120', 'dimensions:min_width=1,min_height=1,max_width=8000,max_height=8000'],
            'reference' => ['nullable', 'string', 'max:60'],
        ]);

        if (! $this->checkout->submitProof($booking, $data['proof_file'], $data['reference'] ?? null)) {
            return $this->fail('proof_file', 'This booking is no longer waiting for proof. Refresh the page.');
        }

        return response()->json($this->pending($booking->fresh()));
    }

    /** @return array<string, mixed> */
    private function pending(AdvertBooking $booking): array
    {
        $manual = $this->checkout->manualPayment($booking);
        if (! $manual) {
            return ['status' => 'pending'];
        }

        return ['status' => $manual['proof_submitted'] ? 'review' : 'awaiting_proof', 'manual' => $manual];
    }

    private function failedMessage(AdvertBooking $booking): string
    {
        return $this->checkout->manualPayment($booking) !== null || $booking->paymentTransaction?->proof_url
            ? 'We could not confirm this payment, so the booking was cancelled. If you did send money, message us on WhatsApp with your proof and we will sort it out.'
            : 'The payment did not go through. Nothing was charged. You can try again.';
    }

    /** Where Paynow's own payment page sends the customer back to. */
    public function return(Request $request, AdvertBooking $booking): RedirectResponse
    {
        $this->authorizeCheckout($request, $booking);

        return match ($this->checkout->refresh($booking)) {
            'awaiting_payment' => redirect()->route('advertise.index', ['checkout' => $booking->id]),
            'payment_failed' => redirect()->route('advertise.index')->with('error', 'The payment did not go through. Nothing was charged. You can try again.'),
            default => redirect()->to($this->afterPaid($request, $booking)),
        };
    }

    /** Sign a new customer in, flash the outcome, and say where to go next. */
    private function afterPaid(Request $request, AdvertBooking $booking): string
    {
        $entry = $request->session()->get(self::SESSION_KEY.'.'.$booking->id);
        $request->session()->forget(self::SESSION_KEY.'.'.$booking->id);
        $label = $booking->packageLabel();

        if (! Auth::check() && ! empty($entry['login']) && $booking->user) {
            Auth::login($booking->user, remember: true);
            $request->session()->regenerate();
        }

        if (Auth::check()) {
            $request->session()->flash('success', "Paid! Your {$label} advert is booked. Our team will message you on WhatsApp within 2 days to set it up.");

            return route('advertise.index');
        }

        // Paid into an account that already existed: never auto-sign-in to it.
        $request->session()->flash('success', "Paid! Your {$label} advert is booked. You already have an account with us, so log in to follow it. Our team will also message you on WhatsApp.");

        return route('login');
    }

    /** Only the browser that started the checkout, or the booking's owner, may see or settle it. */
    private function authorizeCheckout(Request $request, AdvertBooking $booking): void
    {
        $mine = $request->session()->has(self::SESSION_KEY.'.'.$booking->id)
            || (Auth::check() && (int) Auth::id() === (int) $booking->user_id);

        abort_unless($mine, 403);
    }

    private function fail(string $field, string $message): JsonResponse
    {
        return response()->json(['success' => false, 'message' => $message, 'errors' => [$field => [$message]]], 422);
    }
}

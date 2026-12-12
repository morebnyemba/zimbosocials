<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\Transaction;
use App\Models\User;
use App\Services\AdvertCheckoutService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Paynow\Core\InitResponse;
use Paynow\Core\StatusResponse;
use Paynow\Payments\Paynow;
use Tests\TestCase;

/**
 * Configure and pay for an advert without an account. The account is created
 * at checkout; the guest is signed in only when the payment clears AND the
 * account is one this checkout created (never an existing one, which would
 * let anyone take over an account by typing its email).
 */
class AdvertGuestCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config([
            'services.paynow.integration_id' => '123',
            'services.paynow.integration_key' => 'test-key',
            'adverts.checkout.gateway' => true,
        ]);
        $this->fakePaynow('Sent');
    }

    /** Paynow double: push always accepted; polls report $pollStatus. */
    private function fakePaynow(string $pollStatus): void
    {
        $paynow = new class($pollStatus) extends Paynow {
            public function __construct(private string $pollStatus) {}

            public function sendMobile(\Paynow\Payments\FluentBuilder $builder, $phone, $method)
            {
                return new InitResponse(['status' => 'Ok', 'pollurl' => 'https://paynow.co.zw/interface/poll/?guid=test']);
            }

            public function pollTransaction($url)
            {
                return new StatusResponse(['status' => $this->pollStatus]);
            }
        };
        $this->app->bind(Paynow::class, fn () => $paynow);
    }

    private function guestPayload(array $over = []): array
    {
        return array_merge([
            'package' => 'week1',
            'method' => 'ecocash',
            'name' => 'Tendai Shop',
            'email' => 'tendai@example.com',
            'whatsapp' => '0771234567',
            'promoting' => 'School uniforms',
        ], $over);
    }

    public function test_advertise_page_is_public(): void
    {
        $this->get(route('advertise.index'))->assertOk();
    }

    public function test_guest_checkout_creates_account_and_signs_in_once_paid(): void
    {
        $res = $this->postJson(route('advertise.checkout'), $this->guestPayload())->assertOk()->assertJson(['success' => true]);

        $booking = AdvertBooking::findOrFail($res->json('booking_id'));
        $this->assertSame('awaiting_payment', $booking->status);
        $this->assertGuest();
        $user = User::where('email', 'tendai@example.com')->firstOrFail();
        $this->assertSame($user->id, $booking->user_id);

        // Still pending at Paynow.
        $this->getJson($res->json('status_url'))->assertOk()->assertJson(['status' => 'pending']);
        $this->assertGuest();

        // Paid.
        $this->fakePaynow('Paid');
        $this->getJson($res->json('status_url'))->assertOk()->assertJson(['status' => 'paid']);

        $this->assertAuthenticatedAs($user);
        $booking->refresh();
        $this->assertSame('pending_setup', $booking->status);
        // Deposit credited then spent: wallet back to zero, charged once.
        $this->assertEquals(0.0, (float) $user->fresh()->balance);
        $this->assertSame(1, Transaction::where('user_id', $user->id)->where('type', 'order_charge')->count());
    }

    public function test_existing_email_gets_booking_but_is_never_signed_in(): void
    {
        $owner = User::factory()->create(['email' => 'owner@example.com', 'balance' => 0]);

        $res = $this->postJson(route('advertise.checkout'), $this->guestPayload(['email' => 'owner@example.com']))->assertOk();
        $this->assertSame($owner->id, AdvertBooking::find($res->json('booking_id'))->user_id);

        $this->fakePaynow('Paid');
        $this->getJson($res->json('status_url'))->assertOk()->assertJson(['status' => 'paid']);

        $this->assertGuest();
        $this->assertSame('pending_setup', AdvertBooking::find($res->json('booking_id'))->status);
    }

    public function test_email_and_phone_of_different_accounts_is_rejected(): void
    {
        User::factory()->create(['email' => 'a@example.com']);
        User::factory()->create(['email' => 'b@example.com', 'whatsapp_number' => '263771234567']);

        $this->postJson(route('advertise.checkout'), $this->guestPayload(['email' => 'a@example.com']))
            ->assertStatus(422)->assertJsonValidationErrors('email');

        $this->assertSame(0, AdvertBooking::count());
    }

    public function test_failed_payment_marks_booking_failed_and_hides_it(): void
    {
        $res = $this->postJson(route('advertise.checkout'), $this->guestPayload())->assertOk();

        $this->fakePaynow('Failed');
        $this->getJson($res->json('status_url'))->assertOk()->assertJson(['status' => 'failed']);

        $booking = AdvertBooking::find($res->json('booking_id'));
        $this->assertSame('payment_failed', $booking->status);
        $this->assertSame(0, AdvertBooking::where('user_id', $booking->user_id)->paid()->count());
        $this->assertGuest();
    }

    public function test_status_is_private_to_the_checkout_session(): void
    {
        $res = $this->postJson(route('advertise.checkout'), $this->guestPayload())->assertOk();
        $url = $res->json('status_url');

        $this->flushSession();
        $this->getJson($url)->assertForbidden();

        $stranger = User::factory()->create();
        $this->actingAs($stranger)->getJson($url)->assertForbidden();
    }

    public function test_fulfil_is_idempotent(): void
    {
        $res = $this->postJson(route('advertise.checkout'), $this->guestPayload())->assertOk();
        $booking = AdvertBooking::findOrFail($res->json('booking_id'));

        $this->fakePaynow('Paid');
        $svc = app(AdvertCheckoutService::class);
        $svc->refresh($booking);
        $svc->refresh($booking->fresh());
        $this->assertFalse($svc->fulfil($booking->fresh()));

        $this->assertSame(1, Transaction::where('user_id', $booking->user_id)->where('type', 'order_charge')->count());
        $this->assertSame('pending_setup', $booking->fresh()->status);
    }

    public function test_guest_needs_contact_details(): void
    {
        $this->postJson(route('advertise.checkout'), ['package' => 'week1', 'method' => 'ecocash'])
            ->assertStatus(422)->assertJsonValidationErrors(['name', 'email', 'whatsapp']);
    }

    public function test_signed_in_user_can_pay_directly(): void
    {
        $user = User::factory()->create(['balance' => 0, 'whatsapp_number' => '263779999999']);

        $res = $this->actingAs($user)->postJson(route('advertise.checkout'), ['package' => 'week1', 'method' => 'ecocash'])->assertOk();

        $this->fakePaynow('Paid');
        $this->getJson($res->json('status_url'))->assertOk()->assertJson(['status' => 'paid']);
        $this->assertSame('pending_setup', AdvertBooking::find($res->json('booking_id'))->status);
    }
}

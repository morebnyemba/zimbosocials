<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\ManualPaymentDetail;
use App\Models\Setting;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * Manual advert checkout (the default, no Paynow fee): book, send money to
 * the admin's configured account, upload proof, admin approves in the normal
 * deposit queue, and the booking is fulfilled. It's a purchase, so no
 * deposit bonus is paid on it.
 */
class AdvertManualCheckoutTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        config(['adverts.checkout.gateway' => false]);

        ManualPaymentDetail::create([
            'method_key' => 'ecocash_manual',
            'label' => 'EcoCash',
            'account_name' => 'Zimbo Socials',
            'account_number' => '0771111111',
            'instructions' => 'Send money, then upload the confirmation.',
            'ussd_template' => '*151*1*1*{number}*{amount}#',
            'is_active' => true,
            'sort_order' => 1,
            'gateway_type' => null,
        ]);
    }

    private function book(array $over = []): \Illuminate\Testing\TestResponse
    {
        return $this->postJson(route('advertise.checkout'), array_merge([
            'package' => 'week1',
            'method' => 'ecocash_manual',
            'name' => 'Rudo Bakes',
            'email' => 'rudo@example.com',
            'whatsapp' => '0772222222',
        ], $over));
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    public function test_only_manual_methods_are_offered_by_default(): void
    {
        $this->get(route('advertise.index'))->assertOk()->assertInertia(fn ($page) => $page
            ->where('checkout.methods', [['key' => 'ecocash_manual', 'label' => 'EcoCash', 'kind' => 'manual']]));

        // A Paynow method can't be forced through the API either.
        $this->book(['method' => 'ecocash'])->assertStatus(422)->assertJsonValidationErrors('method');
    }

    public function test_full_manual_flow_books_the_advert_without_a_bonus(): void
    {
        Setting::set('manual_deposit_bonus_percent', 5);

        $res = $this->book()->assertOk()->assertJson(['flow' => 'manual'])
            ->assertJsonPath('manual.account_number', '0771111111')
            ->assertJsonPath('manual.ussd', '*151*1*1*0771111111*30#');
        $bookingId = $res->json('booking_id');
        $this->assertSame('AD'.$bookingId, $res->json('manual.reference'));

        $status = $res->json('status_url');
        $this->getJson($status)->assertJson(['status' => 'awaiting_proof']);

        $this->post(route('advertise.checkout.proof', $bookingId), [
            'proof_file' => UploadedFile::fake()->image('proof.jpg'),
            'reference' => 'MP2612.1234.A00001',
        ], ['Accept' => 'application/json'])->assertOk()->assertJson(['status' => 'review']);

        $booking = AdvertBooking::findOrFail($bookingId);
        $tx = $booking->paymentTransaction;
        $this->assertNotNull($tx->proof_url);
        $this->assertStringContainsString('MP2612.1234.A00001', $tx->notes);
        $this->assertGuest();

        // Admin approves it in the normal deposit queue.
        $this->actingAs($this->admin())->post(route('admin.transactions.approve', $tx))->assertRedirect();
        auth()->logout();

        $this->assertSame('pending_setup', $booking->fresh()->status);
        $user = $booking->user->fresh();
        $this->assertEquals(0.0, (float) $user->balance);
        $this->assertSame(0, Transaction::where('user_id', $user->id)->where('type', 'bonus')->count());

        // The checkout page, still polling, signs the new customer in.
        $this->getJson($status)->assertJson(['status' => 'paid']);
        $this->assertAuthenticatedAs($user);
    }

    public function test_admin_rejecting_the_proof_fails_the_booking(): void
    {
        $res = $this->book()->assertOk();
        $booking = AdvertBooking::findOrFail($res->json('booking_id'));

        $this->actingAs($this->admin())->post(route('admin.transactions.reject', $booking->paymentTransaction))->assertRedirect();
        auth()->logout();

        $this->assertSame('payment_failed', $booking->fresh()->status);
    }

    public function test_proof_upload_is_private_to_the_checkout(): void
    {
        $res = $this->book()->assertOk();
        $this->flushSession();

        $this->post(route('advertise.checkout.proof', $res->json('booking_id')), [
            'proof_file' => UploadedFile::fake()->image('proof.jpg'),
        ], ['Accept' => 'application/json'])->assertForbidden();
    }

    public function test_open_unpaid_bookings_are_capped_and_stale_ones_expire(): void
    {
        $this->book()->assertOk();
        $this->book()->assertOk();
        $this->book()->assertOk();
        $this->book()->assertStatus(422);

        // Two days later, with no proof sent, the old ones are released.
        $this->travel(49)->hours();
        $this->book()->assertOk();
        $this->assertSame(3, AdvertBooking::where('status', 'payment_failed')->count());
    }
}

<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\AdvertResult;
use App\Models\User;
use App\Models\WhatsAppMessage;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * Advert results: the team records reach/clicks/messages (and the private ad
 * spend), the customer sees the numbers on their Advertise page, and never
 * the spend.
 */
class AdvertResultsTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['services.whatsapp.api_token' => 't', 'services.whatsapp.phone_number_id' => '1']);
        Http::fake(['*' => Http::response(['messages' => [['id' => 'wamid.r']]])]);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    private function booking(User $customer, string $status = 'active'): AdvertBooking
    {
        return AdvertBooking::create([
            'user_id' => $customer->id, 'wa_phone' => '263771234567',
            'package' => 'week1', 'days' => 7, 'total' => 25.00,
            'promoting' => 'my salon', 'status' => $status,
        ]);
    }

    public function test_going_live_starts_the_campaign_clock_once(): void
    {
        $booking = $this->booking(User::factory()->create(), 'pending_setup');
        $admin = $this->admin();

        $this->actingAs($admin)->post(route('admin.adverts.status', $booking), ['status' => 'active']);
        $booking->refresh();
        $this->assertNotNull($booking->started_at);
        $this->assertSame(7, (int) round($booking->started_at->diffInDays($booking->ends_at)));

        $started = $booking->started_at;
        $this->travel(2)->days();
        $this->actingAs($admin)->post(route('admin.adverts.status', $booking), ['status' => 'active']);
        $this->assertTrue($started->equalTo($booking->fresh()->started_at));
    }

    public function test_admin_records_results_and_customer_is_told(): void
    {
        $customer = User::factory()->create();
        $booking = $this->booking($customer);

        $this->actingAs($this->admin())->post(route('admin.adverts.results', $booking), [
            'reach' => 12400, 'clicks' => 310, 'messages' => 27, 'spend' => 9.5,
            'notes' => 'Strong response from Ruwa.', 'notify' => true,
        ])->assertSessionHasNoErrors();

        $result = AdvertResult::firstOrFail();
        $this->assertSame(12400, $result->reach);
        $this->assertSame('9.50', (string) $result->spend);

        $sent = WhatsAppMessage::where('intent', 'advert_update')->latest('id')->first();
        $this->assertNotNull($sent);
        $this->assertStringContainsString('12,400 people reached', $sent->body);
        $this->assertStringNotContainsString('9.5', $sent->body, 'spend must never reach the customer');
    }

    public function test_at_least_one_number_is_required(): void
    {
        $booking = $this->booking(User::factory()->create());

        $this->actingAs($this->admin())->post(route('admin.adverts.results', $booking), ['spend' => 5, 'notify' => false])
            ->assertSessionHasErrors('reach');
        $this->assertSame(0, AdvertResult::count());
    }

    public function test_customer_sees_their_latest_results_without_spend(): void
    {
        $customer = User::factory()->create();
        $booking = $this->booking($customer);
        $booking->results()->create(['reach' => 100, 'spend' => 3, 'captured_at' => now()->subDay()]);
        $booking->results()->create(['reach' => 900, 'clicks' => 40, 'spend' => 8, 'captured_at' => now()]);
        // Someone else's campaign must not show.
        $this->booking(User::factory()->create());

        $this->actingAs($customer)->get(route('advertise.index'))
            ->assertInertia(fn (AssertableInertia $p) => $p
                ->component('Advertise/Index')
                ->has('campaigns', 1)
                ->where('campaigns.0.results.reach', 900)
                ->where('campaigns.0.results.clicks', 40)
                ->missing('campaigns.0.results.spend'));
    }

    public function test_customers_cannot_record_results(): void
    {
        $customer = User::factory()->create();
        $booking = $this->booking($customer);

        $this->actingAs($customer)->post(route('admin.adverts.results', $booking), ['reach' => 1])->assertForbidden();
    }
}

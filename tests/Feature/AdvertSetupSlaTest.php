<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\Notification;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * The public FAQ promises an advert goes live within 2 days of payment. These
 * tests pin the alarm that keeps that promise honest.
 */
class AdvertSetupSlaTest extends TestCase
{
    use RefreshDatabase;

    private User $admin;

    protected function setUp(): void
    {
        parent::setUp();
        Http::fake(['*' => Http::response(['messages' => [['id' => 'wamid.s']]])]);
        $this->admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    private function bookingAgedHours(int $hours, string $status = 'pending_setup'): AdvertBooking
    {
        $booking = AdvertBooking::create([
            'user_id' => User::factory()->create()->id, 'wa_phone' => '263771234567',
            'package' => 'week1', 'days' => 7, 'total' => 25.00, 'status' => $status,
        ]);
        $booking->forceFill(['created_at' => now()->subHours($hours)])->saveQuietly();

        return $booking;
    }

    private function alerts(): Collection
    {
        return Notification::where('user_id', $this->admin->id)->where('type', 'admin_advert_overdue')->get();
    }

    public function test_warns_at_36h_and_alerts_again_at_48h_once_each(): void
    {
        $this->bookingAgedHours(10);              // fine
        $soon = $this->bookingAgedHours(40);      // warning
        $late = $this->bookingAgedHours(50);      // warning + overdue
        $this->bookingAgedHours(80, 'active');    // already live: ignored

        $this->artisan('adverts:flag-overdue')->assertSuccessful();

        $alerts = $this->alerts();
        $this->assertCount(2, $alerts);
        $this->assertStringContainsString('past the 2-day promise', $alerts->firstWhere('data.stage', 'overdue')->title);
        $this->assertSame([$late->id], $alerts->firstWhere('data.stage', 'overdue')->data['advert_booking_ids']);
        $this->assertEqualsCanonicalizing([$soon->id, $late->id], $alerts->firstWhere('data.stage', 'warning')->data['advert_booking_ids']);

        // Re-running the hourly job does not re-alert the same bookings.
        $this->artisan('adverts:flag-overdue')->assertSuccessful();
        $this->assertCount(2, $this->alerts());
    }

    public function test_admin_queue_lists_oldest_first_and_counts_late_bookings(): void
    {
        $new = $this->bookingAgedHours(2);
        $old = $this->bookingAgedHours(60);

        $this->actingAs($this->admin)
            ->get(route('admin.adverts.index', ['status' => 'pending_setup']))
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('stats.setup_overdue', 1)
                ->where('slaHours', 48)
                ->where('bookings.data.0.id', $old->id)
                ->where('bookings.data.1.id', $new->id));
    }
}

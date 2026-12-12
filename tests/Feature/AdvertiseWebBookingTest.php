<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/**
 * Web counterpart to AdvertiseFlowTest: same money-safe booking, reached from
 * the website instead of WhatsApp.
 */
class AdvertiseWebBookingTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Http::fake(['*' => Http::response(['messages' => [['id' => 'wamid.x']]])]);
    }

    public function test_the_page_lists_packages_with_prices(): void
    {
        $this->actingAs(User::factory()->create())
            ->get(route('advertise.index'))
            ->assertInertia(fn (AssertableInertia $p) => $p
                ->component('Advertise/Index')
                ->has('packages', 2)
                ->where('packages.0.key', 'week1')
                ->where('packages.0.price', fn ($v) => (float) $v === 30.0)
                ->where('packages.0.quote.ad_budget', fn ($v) => (float) $v === 15.0)
                ->where('packages.0.quote.budget_per_day', fn ($v) => (float) $v === 2.14)
                ->where('packages.1.key', 'month1')
                ->where('extraBudget.options', fn ($v) => array_map('floatval', collect($v)->all()) === [1.0, 2.0, 3.0, 5.0, 10.0])
            );
    }

    public function test_booking_a_package_charges_the_wallet_and_creates_it(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'week1'])
            ->assertRedirect(route('advertise.index'))
            ->assertSessionHas('success');

        $this->assertDatabaseHas('advert_bookings', [
            'user_id' => $user->id,
            'package' => 'week1',
            'days' => 7,
            'total' => 30.00,
            'ad_budget' => 15.00,
            'fee' => 15.00,
            'payment_charges' => 4.35,
            'status' => 'pending_setup',
        ]);
        $this->assertSame(70.0, (float) $user->fresh()->balance);
        $this->assertDatabaseHas('transactions', ['user_id' => $user->id, 'type' => 'order_charge', 'amount' => -30.0]);
    }

    public function test_the_optional_brief_is_saved_with_the_booking(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        $this->actingAs($user)->post(route('advertise.store'), [
            'package' => 'week1',
            'promoting' => 'Chiedza Hair Studio',
            'target_link' => 'https://facebook.com/chiedzahair',
            'target_audience' => 'Women 20-40 in Harare',
        ])->assertRedirect(route('advertise.index'));

        $this->assertDatabaseHas('advert_bookings', [
            'user_id' => $user->id,
            'promoting' => 'Chiedza Hair Studio',
            'target_link' => 'https://facebook.com/chiedzahair',
            'target_audience' => 'Women 20-40 in Harare',
        ]);
    }

    public function test_a_non_http_link_is_rejected_and_nothing_is_charged(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'week1', 'target_link' => 'javascript:alert(1)'])
            ->assertSessionHasErrors('target_link');

        $this->assertSame(100.0, (float) $user->fresh()->balance);
        $this->assertDatabaseCount('advert_bookings', 0);
    }

    public function test_insufficient_balance_blocks_the_booking(): void
    {
        $user = User::factory()->create(['balance' => 5]);

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'week1'])
            ->assertSessionHasErrors(['balance']);

        $this->assertDatabaseCount('advert_bookings', 0);
        $this->assertSame(5.0, (float) $user->fresh()->balance);
    }

    public function test_an_unknown_package_is_rejected(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'not-a-real-package'])
            ->assertSessionHasErrors(['package']);

        $this->assertDatabaseCount('advert_bookings', 0);
    }

    public function test_an_existing_customer_is_grandfathered_into_the_old_price(): void
    {
        config(['adverts.repriced_at' => now()->subDay()->toDateTimeString(), 'adverts.reprice_grace_days' => 7]);

        $user = User::factory()->create(['balance' => 100]);
        $user->forceFill(['created_at' => now()->subDays(3)])->save();

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'month1'])
            ->assertSessionHas('success');

        // Grandfathered to the previous $80, not the current $100. Meta still
        // gets the full $60 budget; only our share is smaller.
        $this->assertDatabaseHas('advert_bookings', ['user_id' => $user->id, 'total' => 80.00, 'ad_budget' => 60.00, 'fee' => 20.00]);
        $this->assertSame(20.0, (float) $user->fresh()->balance);
    }

    public function test_extra_daily_budget_raises_the_budget_and_the_charge(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        $this->actingAs($user)
            ->post(route('advertise.store'), ['package' => 'week1', 'extra_budget_per_day' => 2])
            ->assertSessionHas('success');

        // $30 + $2 x 7 days + 30% of $14 = $48.20; Meta budget $15 + $14 = $29.
        $this->assertDatabaseHas('advert_bookings', [
            'user_id' => $user->id, 'total' => 48.20, 'ad_budget' => 29.00, 'extra_budget_per_day' => 2.00, 'fee' => 19.20,
        ]);
        $this->assertSame(51.8, (float) $user->fresh()->balance);
    }

    public function test_an_extra_budget_that_is_not_on_offer_is_rejected_and_nothing_is_charged(): void
    {
        $user = User::factory()->create(['balance' => 100]);

        foreach ([4, -1, 'lots'] as $bad) {
            $this->actingAs($user)
                ->post(route('advertise.store'), ['package' => 'week1', 'extra_budget_per_day' => $bad])
                ->assertSessionHasErrors('extra_budget_per_day');
        }

        $this->assertDatabaseCount('advert_bookings', 0);
        $this->assertSame(100.0, (float) $user->fresh()->balance);
    }

    public function test_no_package_spends_less_than_the_daily_budget_floor(): void
    {
        $floor = (float) config('adverts.min_budget_per_day');
        $this->assertGreaterThan(0, $floor);

        foreach (array_keys(AdvertBooking::packages()) as $key) {
            $this->assertGreaterThanOrEqual($floor, AdvertBooking::quote($key)['budget_per_day'], $key);
        }
    }

    public function test_every_package_still_makes_money_after_funding_meta(): void
    {
        foreach (array_keys(AdvertBooking::packages()) as $key) {
            $q = AdvertBooking::quote($key);
            $net = $q['total'] - $q['total_budget'] - AdvertBooking::fundingCost($q['total_budget']);
            $this->assertGreaterThanOrEqual(2.0, round($net, 2), "{$key} nets \${$net} after funding Meta");
        }

        // The charge on extra budget has to cover the DSTW + card share with
        // at least 10 points to spare.
        $this->assertGreaterThanOrEqual(
            round(AdvertBooking::fundingRate() + 0.10, 3),
            round((float) config('adverts.extra_budget.fee_rate'), 3)
        );
    }

    public function test_the_quote_splits_every_package_into_budget_and_charges(): void
    {
        // Every dollar is accounted for: Meta budget + payment charges + our fee.
        foreach ([0.0, ...AdvertBooking::extraBudgetOptions()] as $perDay) {
            foreach (array_keys(AdvertBooking::packages()) as $key) {
                $q = AdvertBooking::quote($key, $perDay);
                $this->assertEqualsWithDelta($q['total'], $q['total_budget'] + $q['payment_charges'] + $q['management_fee'], 0.001, "{$key} +{$perDay}");
                $this->assertEqualsWithDelta($q['total_fee'], $q['payment_charges'] + $q['management_fee'], 0.001);
                $this->assertGreaterThan(0, $q['management_fee'], "{$key} +{$perDay}");
            }
        }

        foreach (AdvertBooking::packages() as $key => $pkg) {
            $q = AdvertBooking::quote($key);
            $this->assertEqualsWithDelta($q['total'], $q['total_budget'] + $q['total_fee'], 0.001, $key);
            $this->assertSame((float) $pkg['price'], (float) $q['total'], $key);

            // Every option raises budget, charges and total together.
            $prev = $q;
            foreach (AdvertBooking::extraBudgetOptions() as $perDay) {
                $next = AdvertBooking::quote($key, $perDay);
                $this->assertGreaterThan($prev['total'], $next['total']);
                $this->assertGreaterThan($prev['total_budget'], $next['total_budget']);
                $this->assertGreaterThan($prev['total_fee'], $next['total_fee']);
                $this->assertEqualsWithDelta($next['total'], $next['total_budget'] + $next['total_fee'], 0.001);
                $prev = $next;
            }
        }
    }
}

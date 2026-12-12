<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\WhatsApp\Flow\FlowEngine;
use App\WhatsApp\Session\SessionContext;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Booking a sponsored advert takes real money, so it follows the same rules as
 * an order: nothing is charged until an explicit confirmation, the wallet is
 * checked again under a lock at that moment, and a short balance routes to a
 * top-up instead of failing.
 */
class AdvertiseFlowTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '263771234567';

    private function start(float $balance): array
    {
        $user = User::factory()->create(['balance' => $balance]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $engine = app(FlowEngine::class);
        $engine->start($ctx, 'advertise');

        return [$engine, $ctx, $user];
    }

    /** Pick option 1 = the flat "1 week" package ($30) — payment is the only step. */
    private function toConfirm(FlowEngine $engine, SessionContext $ctx): void
    {
        $engine->advance($ctx, '1'); // 1 week — $30 → straight to confirm
    }

    public function test_a_confirmed_advert_charges_the_wallet_and_books_it(): void
    {
        [$engine, $ctx, $user] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);

        $this->assertSame('confirm', $ctx->state);
        // Nothing charged yet — confirm is the money gate.
        $this->assertSame(100.0, (float) $user->fresh()->balance);

        $res = $engine->advance($ctx, 'yes');

        $this->assertStringContainsString('booked', (string) $res->reply);
        $this->assertDatabaseHas('advert_bookings', [
            'user_id' => $user->id,
            'package' => 'week1',
            'days' => 7,
            'total' => 30.00,
            'ad_budget' => 15.00,
            'extra_budget_per_day' => 0,
            'fee' => 15.00,
            'status' => 'pending_setup',
        ]);
        // Details are collected by the team afterwards — not at booking.
        $this->assertNull(AdvertBooking::first()->promoting);
        $this->assertSame(70.0, (float) $user->fresh()->balance); // 100 - 30
        $this->assertDatabaseHas('transactions', ['user_id' => $user->id, 'type' => 'order_charge', 'amount' => -30.0]);
    }

    public function test_an_unconfirmed_advert_never_charges(): void
    {
        [$engine, $ctx, $user] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);

        $engine->advance($ctx, 'no');

        $this->assertSame(100.0, (float) $user->fresh()->balance);
        $this->assertDatabaseCount('advert_bookings', 0);
    }

    public function test_a_short_balance_offers_a_top_up_with_the_exact_shortfall(): void
    {
        [$engine, $ctx, $user] = $this->start(balance: 5); // week1 needs 30
        $this->toConfirm($engine, $ctx);

        $res = $engine->resume($ctx);

        $this->assertStringContainsString('short', (string) $res->reply);
        $this->assertSame('fl_deposit', $res->buttons[0]['id']);
        // The deposit flow is handed the exact amount still needed.
        $this->assertSame(25.0, (float) $ctx->get('_prefill_amount'));
        $this->assertDatabaseCount('advert_bookings', 0);
    }

    public function test_the_ai_can_open_the_flow_already_filled_in(): void
    {
        $user = User::factory()->create(['balance' => 100]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $ctx->set('_prefill_package', 'month1');

        $res = app(FlowEngine::class)->start($ctx, 'advertise');

        // Everything gathered → straight to the money gate.
        $this->assertSame('confirm', $ctx->state);
        $this->assertStringContainsString('100.00', (string) $res->reply); // 1 month = $100 flat
    }

    /** The package picker itself leads with the plans overview graphic. */
    public function test_the_package_menu_sends_the_intro_image(): void
    {
        $user = User::factory()->create(['balance' => 100]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);

        $res = app(FlowEngine::class)->start($ctx, 'advertise');

        $this->assertNotNull($res->media);
        $this->assertSame('image', $res->media['kind']);
        $this->assertStringContainsString('images/adverts/cards/overview.jpg', $res->media['source']);
    }

    /** Picking a package sends that package's own branded plans-card image. */
    public function test_picking_a_package_sends_its_branded_image(): void
    {
        $user = User::factory()->create(['balance' => 100]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);

        app(FlowEngine::class)->start($ctx, 'advertise');
        $res = app(FlowEngine::class)->advance($ctx, '1'); // 1 week

        $this->assertNotNull($res->media);
        $this->assertSame('image', $res->media['kind']);
        $this->assertStringContainsString('images/adverts/cards/week1.jpg', $res->media['source']);
    }

    /** The AI can prefill a package straight to confirm — the image still attaches. */
    public function test_ai_prefilled_package_also_sends_its_branded_image(): void
    {
        $user = User::factory()->create(['balance' => 100]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $ctx->set('_prefill_package', 'month1');

        $res = app(FlowEngine::class)->start($ctx, 'advertise');

        $this->assertNotNull($res->media);
        $this->assertStringContainsString('images/adverts/cards/month1.jpg', $res->media['source']);
    }

    public function test_both_packages_on_sale_include_a_video(): void
    {
        foreach (AdvertBooking::packages() as $key => $pkg) {
            $this->assertTrue($pkg['includes_video'], "{$key} should include the AI video");
        }
    }

    public function test_retired_packages_are_not_sold_but_old_bookings_still_read_right(): void
    {
        // Retired 1-day / 3-day: not offerable or quotable...
        $this->assertNull(AdvertBooking::package('day1'));
        $this->assertNull(AdvertBooking::quote('day3'));

        // ...but a booking made on one still shows its label and entitlement.
        $old = AdvertBooking::create([
            'user_id' => User::factory()->create()->id, 'wa_phone' => self::PHONE,
            'package' => 'day1', 'days' => 1, 'total' => 7.0, 'promoting' => 'x', 'status' => 'completed',
        ]);
        $this->assertSame('1 day', $old->packageLabel());
        $this->assertFalse($old->includesVideo());
        $this->assertTrue(AdvertBooking::definition('day3')['includes_video']);
    }

    public function test_only_the_week_and_month_are_offered(): void
    {
        [$engine, $ctx] = $this->start(balance: 0);

        $res = $engine->resume($ctx); // the package menu
        $rows = $res->list['sections'][0]['rows'];
        $titles = collect($rows)->pluck('title')->implode(' | ');

        $this->assertCount(2, $rows);
        $this->assertStringContainsString('1 week — $30.00', $titles);
        $this->assertStringContainsString('1 month — $100.00', $titles);
        $this->assertStringNotContainsString('1 day', $titles);
        // Each row says how much of it is daily ad budget.
        $this->assertStringContainsString('$2.14/day ad budget', collect($rows)->pluck('description')->implode(' '));
    }

    public function test_a_stale_retired_pick_mid_conversation_falls_back_to_the_menu(): void
    {
        $user = User::factory()->create(['balance' => 100]);
        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $ctx->set('_prefill_package', 'day3'); // e.g. the AI, or a session from before the change

        app(FlowEngine::class)->start($ctx, 'advertise');

        $this->assertSame('pick_package', $ctx->state);
        $this->assertDatabaseCount('advert_bookings', 0);
    }

    public function test_an_existing_contact_still_sees_the_old_price_during_the_grace_window(): void
    {
        // Own fixture price, independent of the real previous_packages default
        // (which now reflects the actual $65->$80 month1 reprice history).
        config([
            'adverts.repriced_at' => now()->subDay()->toDateTimeString(),
            'adverts.reprice_grace_days' => 7,
            'adverts.previous_packages.week1.price' => 20.00,
        ]);

        $user = User::factory()->create(['balance' => 100]);
        // Existed BEFORE the reprice — grandfathered.
        $account = WhatsAppAccount::create([
            'wa_phone' => self::PHONE, 'user_id' => $user->id,
            'link_status' => 'linked', 'opted_in' => true,
        ]);
        $account->forceFill(['created_at' => now()->subDays(3)])->save();

        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $res = app(FlowEngine::class)->start($ctx, 'advertise');
        $res = app(FlowEngine::class)->advance($ctx, '1'); // 1 week

        $this->assertStringContainsString('20.00', (string) $res->reply);
        $this->assertSame(20.0, (float) $ctx->get('_ad_quoted_price'));
    }

    public function test_a_brand_new_contact_gets_the_current_price_even_during_the_grace_window(): void
    {
        config(['adverts.repriced_at' => now()->subDay()->toDateTimeString(), 'adverts.reprice_grace_days' => 7]);

        $user = User::factory()->create(['balance' => 100]);
        // Created AFTER the reprice — never saw the old price, doesn't get it.
        WhatsAppAccount::create([
            'wa_phone' => self::PHONE, 'user_id' => $user->id,
            'link_status' => 'linked', 'opted_in' => true,
            'created_at' => now(),
        ]);

        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        app(FlowEngine::class)->start($ctx, 'advertise');
        $res = app(FlowEngine::class)->advance($ctx, '1');

        $this->assertStringContainsString('30.00', (string) $res->reply);
    }

    public function test_the_grandfathered_price_survives_a_flow_reset_mid_booking(): void
    {
        // '_ad_quoted_price' is '_'-prefixed, so a detour that resets the flow
        // (e.g. to deposit funds) must not lose the price already locked in.
        config([
            'adverts.repriced_at' => now()->subDay()->toDateTimeString(),
            'adverts.reprice_grace_days' => 7,
            'adverts.previous_packages.week1.price' => 20.00,
        ]);

        $user = User::factory()->create(['balance' => 0]);
        $account = WhatsAppAccount::create([
            'wa_phone' => self::PHONE, 'user_id' => $user->id,
            'link_status' => 'linked', 'opted_in' => true,
        ]);
        $account->forceFill(['created_at' => now()->subDays(3)])->save();

        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        app(FlowEngine::class)->start($ctx, 'advertise');
        app(FlowEngine::class)->advance($ctx, '1'); // quotes $20, locks it in

        $ctx->resetFlow(); // simulates a detour flow completing elsewhere

        $this->assertSame(20.0, (float) $ctx->get('_ad_quoted_price'));
    }

    public function test_confirm_shows_where_the_money_goes(): void
    {
        [$engine, $ctx] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);

        $res = $engine->resume($ctx);
        $reply = (string) $res->reply;

        $this->assertStringContainsString('Ad budget (paid to Meta): *$15.00*', $reply);
        $this->assertStringContainsString('$2.14/day', $reply);
        // Transparent split: Meta budget, payment charges at cost, our fee.
        $this->assertStringContainsString('Payment charges (DSTW 15.5%, card & tax, at cost): $4.35', $reply);
        $this->assertStringContainsString('Our management fee: $10.65', $reply);
        $this->assertStringContainsString('Total to pay: $30.00', $reply);
        $this->assertSame(['fs:yes', 'fs:boost', 'fs:cancel'], array_column($res->buttons, 'id'));
    }

    public function test_adding_daily_budget_raises_the_budget_and_the_total_and_charges_it(): void
    {
        [$engine, $ctx, $user] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);

        $menu = $engine->advance($ctx, 'boost');
        $this->assertSame('boost', $ctx->state);
        $rows = collect($menu->list['sections'][0]['rows']);
        $this->assertStringContainsString('+$2/day — $48.20', $rows->firstWhere('id', 'fs:b2')['title']);

        $res = $engine->advance($ctx, 'b2'); // +$2/day for 7 days
        $this->assertSame('confirm', $ctx->state);
        $this->assertStringContainsString('*$29.00*', (string) $res->reply); // 15 + 14
        $this->assertStringContainsString('$4.14/day', (string) $res->reply);
        $this->assertStringContainsString('Total to pay: $48.20', (string) $res->reply); // 30 + 14 + 30% of 14
        $this->assertNull($res->media, 'the package card shows the base price, so it must not go with a boosted total');

        $engine->advance($ctx, 'yes');

        $this->assertDatabaseHas('advert_bookings', [
            'user_id' => $user->id, 'package' => 'week1', 'total' => 48.20,
            'ad_budget' => 29.00, 'extra_budget_per_day' => 2.00, 'fee' => 19.20, 'payment_charges' => 7.01,
        ]);
        $this->assertSame(51.8, (float) $user->fresh()->balance);
        $this->assertNull($ctx->get('_ad_extra_per_day'), 'the extra must not carry into the next booking');
    }

    public function test_keeping_as_packaged_removes_the_extra(): void
    {
        [$engine, $ctx] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);
        $engine->advance($ctx, 'boost');
        $engine->advance($ctx, 'b3');
        $engine->advance($ctx, 'boost');

        $res = $engine->advance($ctx, 'b0');

        $this->assertStringContainsString('Total to pay: $30.00', (string) $res->reply);
    }

    public function test_an_unknown_budget_option_is_refused(): void
    {
        [$engine, $ctx] = $this->start(balance: 100);
        $this->toConfirm($engine, $ctx);
        $engine->advance($ctx, 'boost');

        $engine->advance($ctx, 'b99');

        $this->assertSame('boost', $ctx->state);
        $this->assertNull($ctx->get('_ad_extra_per_day'));
    }

    public function test_a_grandfathered_price_keeps_the_full_ad_budget_with_extra(): void
    {
        config([
            'adverts.repriced_at' => now()->subDay()->toDateTimeString(),
            'adverts.reprice_grace_days' => 7,
            'adverts.previous_packages.week1.price' => 25.00,
        ]);
        $user = User::factory()->create(['balance' => 100]);
        $account = WhatsAppAccount::create([
            'wa_phone' => self::PHONE, 'user_id' => $user->id, 'link_status' => 'linked', 'opted_in' => true,
        ]);
        $account->forceFill(['created_at' => now()->subDays(3)])->save();

        $ctx = new SessionContext(self::PHONE);
        $ctx->set('_user_id', $user->id);
        $engine = app(FlowEngine::class);
        $engine->start($ctx, 'advertise');
        $engine->advance($ctx, '1');
        $engine->advance($ctx, 'boost');
        $engine->advance($ctx, 'b1'); // +$1/day
        $engine->advance($ctx, 'yes');

        // $25 old price + $7 extra + $2.10 charge; Meta still gets the full $15 + $7.
        $this->assertDatabaseHas('advert_bookings', ['total' => 34.10, 'ad_budget' => 22.00, 'fee' => 12.10]);
    }

    public function test_the_team_alert_tells_them_the_meta_budget(): void
    {
        $booking = AdvertBooking::create([
            'user_id' => User::factory()->create()->id, 'wa_phone' => self::PHONE, 'package' => 'week1',
            'days' => 7, 'total' => 60, 'ad_budget' => 40, 'extra_budget_per_day' => 2, 'fee' => 20, 'status' => 'pending_setup',
        ]);

        config(['adverts.funding_cost' => ['dstw_rate' => 0.155, 'card_rate' => 0.015, 'card_cap' => 20.0, 'tax_rate' => 0.02, 'free_up_to' => 5.0]]);

        // $40 + 15.5% DSTW + 1.5% card + 2% tax ($7.60) = $47.60 to fund.
        $this->assertSame('Meta budget $40.00 total (about $5.71/day for 7 days), about $47.60 to fund with charges', $booking->metaBudgetLine());
    }

    public function test_funding_cost_follows_the_ecocash_mastercard_tariff(): void
    {
        config(['adverts.funding_cost' => ['dstw_rate' => 0.155, 'card_rate' => 0.015, 'card_cap' => 20.0, 'tax_rate' => 0.02, 'free_up_to' => 5.0]]);

        $this->assertSame(0.62, AdvertBooking::fundingCost(4));      // $5 and under: DSTW only
        $this->assertSame(1.9, AdvertBooking::fundingCost(10));      // 19%
        $this->assertSame(5.7, AdvertBooking::fundingCost(30));
        $this->assertSame(370.0, AdvertBooking::fundingCost(2000));  // 310 DSTW + card capped at $20 + 40 tax
        $this->assertSame(0.0, AdvertBooking::fundingCost(0));
    }
}

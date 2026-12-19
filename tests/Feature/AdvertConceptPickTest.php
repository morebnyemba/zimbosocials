<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\AdvertCreative;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Services\AdvertConceptPick;
use App\Services\AdvertStudio;
use App\WhatsApp\Routing\MessageRouter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * 1-month plans promise two video concepts to pick from: the team approves
 * both scripts, then the customer chooses one (WhatsApp buttons or the
 * website), and only that one goes to Claude for production.
 */
class AdvertConceptPickTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '263771234567';

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config([
            'services.gemini.api_key' => 'test-key',
            'services.whatsapp.api_token' => 't',
            'services.whatsapp.phone_number_id' => '1',
        ]);

        $script = fn (int $n) => [
            'title' => "Idea {$n}", 'hook' => 'Hungry?',
            'narration' => "Narration for idea {$n}.", 'voice_direction' => 'warm', 'music_direction' => 'light',
            'call_to_action' => 'Order on WhatsApp', 'duration_seconds' => 20,
            'shots' => [['seconds' => 5, 'visual' => 'A plate of sadza', 'narration' => 'Fresh', 'on_screen_text' => 'Hungry?']],
        ];
        Http::fake([
            '*cachedContents*' => Http::response(['error' => ['message' => 'too small']], 400),
            '*generateContent*' => Http::response(['candidates' => [['content' => ['parts' => [[
                'text' => json_encode(['concepts' => [$script(1), $script(2)]]),
            ]]]]]]),
            // Every send gets its own id (the transcript keys on it).
            '*' => fn () => Http::response(['messages' => [['id' => 'wamid.'.uniqid('', true)]]]),
        ]);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    private function booking(string $package = 'month1', ?User $owner = null): AdvertBooking
    {
        return AdvertBooking::create([
            'user_id' => ($owner ?? User::factory()->create())->id,
            'wa_phone' => self::PHONE,
            'package' => $package, 'days' => $package === 'month1' ? 30 : 7, 'total' => 80.00,
            'promoting' => "Mai Tino's takeaway", 'target_audience' => 'Harare office workers',
            'status' => 'pending_setup',
        ]);
    }

    private function windowOpen(bool $open = true): void
    {
        WhatsAppAccount::updateOrCreate(['wa_phone' => self::PHONE], ['last_seen_at' => $open ? now()->subHour() : now()->subDays(3)]);
    }

    private function approveAll(AdvertBooking $booking): void
    {
        $admin = $this->admin();
        foreach ($booking->creatives()->orderBy('concept')->get() as $c) {
            $this->assertNull(app(AdvertStudio::class)->approve($c, null, $admin->id));
        }
    }

    /** @return array<int, array<string, mixed>> */
    private function pickMessages(): array
    {
        return collect(Http::recorded())
            ->filter(fn ($r) => str_contains($r[0]->url(), '/messages'))
            ->map(fn ($r) => $r[0]->data())
            ->filter(fn ($d) => ($d['interactive']['type'] ?? null) === 'button'
                && str_starts_with($d['interactive']['action']['buttons'][0]['reply']['id'] ?? '', 'vpick:'))
            ->values()->all();
    }

    private function tap(string $id, string $title = 'Concept 1'): void
    {
        $this->inbound(self::PHONE, $title, $id);
    }

    /** An inbound message as InboundNormalizer hands it to the router. */
    private function inbound(string $from, string $text, ?string $tapId = null): void
    {
        app(MessageRouter::class)->handle([
            'from' => $from, 'wa_message_id' => 'wamid.'.uniqid('', true),
            'type' => $tapId ? 'interactive' : 'text', 'text' => $text, 'interactive_id' => $tapId,
            'media' => null, 'ad_referral' => null, 'quoted_wa_message_id' => null, 'name' => 'Tino',
        ], 'Tino');
    }

    public function test_month_plan_concepts_wait_for_the_customer_and_week_plan_goes_straight_to_claude(): void
    {
        $this->windowOpen();
        $month = $this->booking();
        $first = $month->creatives()->where('concept', 1)->sole();
        $this->assertNull(app(AdvertStudio::class)->approve($first, null, $this->admin()->id));
        $this->assertSame('awaiting_pick', $first->fresh()->status);
        // One approved concept is not a choice yet.
        $this->assertNull($month->fresh()->video_pick_requested_at);
        $this->assertSame([], $this->pickMessages());

        $week = $this->booking('week1');
        $this->approveAll($week);
        $this->assertSame(['approved'], $week->creatives()->pluck('status')->unique()->values()->all());
        $this->assertNull(AdvertCreative::needsPick($week) ? 'needs' : null);
    }

    public function test_both_approved_sends_whatsapp_buttons_when_the_window_is_open(): void
    {
        $this->windowOpen();
        $booking = $this->booking();
        $this->approveAll($booking);

        $booking->refresh();
        $this->assertNotNull($booking->video_pick_requested_at);
        $this->assertNotNull($booking->video_pick_sent_at);
        $sent = $this->pickMessages();
        $this->assertCount(1, $sent);
        $ids = array_map(fn ($b) => $b['reply']['id'], $sent[0]['interactive']['action']['buttons']);
        $this->assertSame(["vpick:{$booking->id}:1", "vpick:{$booking->id}:2"], $ids);
        $this->assertStringContainsString('Idea 1', $sent[0]['interactive']['body']['text']);
        // Shot lists stay internal.
        $this->assertStringNotContainsString('A plate of sadza', $sent[0]['interactive']['body']['text']);
    }

    public function test_a_closed_window_holds_the_message_until_the_customer_writes(): void
    {
        $this->windowOpen(false);
        $booking = $this->booking();
        $this->approveAll($booking);

        $booking->refresh();
        $this->assertNotNull($booking->video_pick_requested_at);
        $this->assertNull($booking->video_pick_sent_at);
        $this->assertSame([], $this->pickMessages());

        $this->inbound(self::PHONE, 'hello');

        $this->assertNotNull($booking->fresh()->video_pick_sent_at);
        $this->assertCount(1, $this->pickMessages());
    }

    public function test_tapping_a_concept_approves_it_and_drops_the_other(): void
    {
        $this->windowOpen();
        $booking = $this->booking();
        $this->approveAll($booking);

        $this->tap("vpick:{$booking->id}:2", 'Concept 2');

        $booking->refresh();
        $this->assertNotNull($booking->video_picked_at);
        $this->assertSame('whatsapp', $booking->video_picked_via);
        $this->assertSame('approved', $booking->creatives()->where('concept', 2)->value('status'));
        $this->assertSame('not_chosen', $booking->creatives()->where('concept', 1)->value('status'));
        $this->assertDatabaseHas('whatsapp_messages', ['direction' => 'out', 'body' => "✅ Great choice! We'll make *Idea 2* for your advert. Our team produces it and runs it in your campaign. We'll keep you posted."]);

        // Only the chosen one is offered to Claude.
        $this->assertSame([$booking->creatives()->where('concept', 2)->value('id')],
            AdvertCreative::whereIn('status', AdvertCreative::OPEN_FOR_PRODUCTION)->pluck('id')->all());

        // A second tap changes nothing.
        $this->tap("vpick:{$booking->id}:1");
        $this->assertSame('approved', $booking->creatives()->where('concept', 2)->value('status'));
        $this->assertSame('not_chosen', $booking->creatives()->where('concept', 1)->value('status'));
    }

    public function test_typing_concept_one_also_picks(): void
    {
        $this->windowOpen();
        $booking = $this->booking();
        $this->approveAll($booking);

        $this->inbound(self::PHONE, 'Concept 1');

        $this->assertSame('approved', $booking->creatives()->where('concept', 1)->value('status'));
    }

    public function test_another_number_cannot_pick(): void
    {
        $this->windowOpen();
        $booking = $this->booking();
        $this->approveAll($booking);

        $this->inbound('263719999999', 'Concept 1', "vpick:{$booking->id}:1");

        $this->assertNull($booking->fresh()->video_picked_at);
        $this->assertSame(2, $booking->creatives()->where('status', 'awaiting_pick')->count());
    }

    public function test_the_customer_can_pick_on_the_website_and_others_cannot(): void
    {
        $owner = User::factory()->create();
        $booking = $this->booking(owner: $owner);
        $this->approveAll($booking);

        $page = $this->actingAs($owner)->get('/advertise')->assertOk();
        $campaign = collect($page->viewData('page')['props']['campaigns'])->firstWhere('id', $booking->id);
        $this->assertTrue($campaign['video_pick']['open']);
        $this->assertSame(['Idea 1', 'Idea 2'], array_column($campaign['video_pick']['options'], 'title'));
        $this->assertArrayNotHasKey('shots', $campaign['video_pick']['options'][0]);

        $this->actingAs(User::factory()->create())
            ->post(route('advertise.video-pick', $booking), ['concept' => 1])->assertNotFound();
        $this->assertNull($booking->fresh()->video_picked_at);

        $this->actingAs($owner)->post(route('advertise.video-pick', $booking), ['concept' => 1])
            ->assertSessionHas('success');
        $this->assertSame('web', $booking->fresh()->video_picked_via);

        $page = $this->actingAs($owner)->get('/advertise');
        $campaign = collect($page->viewData('page')['props']['campaigns'])->firstWhere('id', $booking->id);
        $this->assertFalse($campaign['video_pick']['open']);
        $this->assertSame('Idea 1', $campaign['video_pick']['chosen']['title']);
    }

    public function test_the_team_can_pick_for_the_customer(): void
    {
        $booking = $this->booking();
        $this->approveAll($booking);
        $c2 = $booking->creatives()->where('concept', 2)->sole();

        $this->actingAs(User::factory()->create())->post(route('admin.adverts.studio.pick', $c2))->assertForbidden();

        $this->actingAs($this->admin())->post(route('admin.adverts.studio.pick', $c2))->assertSessionHas('success');
        $booking->refresh();
        $this->assertSame('team', $booking->video_picked_via);
        $this->assertSame('approved', $c2->fresh()->status);
    }

    public function test_the_customer_cannot_pick_before_both_scripts_are_approved(): void
    {
        $booking = $this->booking();
        $first = $booking->creatives()->where('concept', 1)->sole();
        app(AdvertStudio::class)->approve($first, null, $this->admin()->id);

        $res = app(AdvertConceptPick::class)->pick($booking, 1, 'web');
        $this->assertFalse($res['ok']);
        $this->assertSame('awaiting_pick', $first->fresh()->status);
    }

    public function test_a_redraft_starts_the_choice_again(): void
    {
        $booking = $this->booking();
        $this->approveAll($booking);
        app(AdvertConceptPick::class)->pick($booking, 1, 'team', $this->admin()->id);
        $this->assertNotNull($booking->fresh()->video_picked_at);

        $this->assertNull(app(AdvertStudio::class)->requestDraft($booking->fresh(), 'Make it funnier', $this->admin()->id));

        $booking->refresh();
        $this->assertNull($booking->video_picked_at);
        $this->assertNull($booking->video_pick_requested_at);
        $this->assertSame(2, $booking->creatives()->where('status', 'draft_ready')->count());
    }
}

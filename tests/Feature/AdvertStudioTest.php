<?php

namespace Tests\Feature;

use App\Mcp\Servers\StudioServer;
use App\Mcp\Tools\ClaimAdvertJob;
use App\Mcp\Tools\GetAdvertBrief;
use App\Mcp\Tools\ListAdvertJobs;
use App\Mcp\Tools\ReportAdvertProblem;
use App\Mcp\Tools\SubmitAdvertVideo;
use App\Models\AdvertBooking;
use App\Models\AdvertCreative;
use App\Models\User;
use App\Services\AdvertStudio;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/**
 * AI video studio: Gemini drafts, an admin approves, Claude claims and
 * submits through the Studio connector, an admin reviews. The video must
 * never reach the customer through this pipeline.
 */
class AdvertStudioTest extends TestCase
{
    use RefreshDatabase;

    private const MP4 = "\x00\x00\x00\x18ftypmp42\x00\x00\x00\x00mp42isomFAKEVIDEOBYTES";

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        config([
            'services.gemini.api_key' => 'test-key',
            'services.whatsapp.api_token' => 't',
            'services.whatsapp.phone_number_id' => '1',
            'adverts.studio.video_hosts' => ['elevenlabs.io'],
        ]);

        // Passport needs a key pair to read bearer tokens on /mcp/studio.
        $key = openssl_pkey_new(['private_key_bits' => 2048, 'private_key_type' => OPENSSL_KEYTYPE_RSA]);
        openssl_pkey_export($key, $private);
        config([
            'passport.private_key' => $private,
            'passport.public_key' => openssl_pkey_get_details($key)['key'],
        ]);
        $this->fakeHttp();
    }

    private function fakeHttp(int $concepts = 1, string $video = self::MP4): void
    {
        $script = fn (int $n) => [
            'title' => "Concept {$n}",
            'hook' => 'Hungry?',
            'narration' => 'Fresh sadza and stew, ready in ten minutes. Order on WhatsApp today.',
            'voice_direction' => 'warm, upbeat',
            'music_direction' => 'light afrobeat',
            'call_to_action' => 'Order on WhatsApp',
            'duration_seconds' => 20,
            'shots' => [
                ['seconds' => 5, 'visual' => 'Steaming plate of sadza on a wooden table', 'narration' => 'Fresh sadza and stew', 'on_screen_text' => 'Hungry?'],
                ['seconds' => 5, 'visual' => 'Phone showing a WhatsApp order', 'narration' => 'Order on WhatsApp', 'on_screen_text' => 'Order now'],
            ],
        ];

        // Start from a clean fake so a test can swap the canned replies.
        Http::swap(new \Illuminate\Http\Client\Factory);
        Http::fake([
            '*cachedContents*' => Http::response(['error' => ['message' => 'too small']], 400),
            '*generateContent*' => Http::response(['candidates' => [['content' => ['parts' => [[
                'text' => json_encode(['concepts' => array_map($script, range(1, $concepts))]),
            ]]]]]]),
            'https://cdn.elevenlabs.io/*' => Http::response($video, 200, ['Content-Type' => 'video/mp4']),
            '*' => Http::response(['messages' => [['id' => 'wamid.x']]]),
        ]);
    }

    private function admin(): User
    {
        return User::factory()->create(['role' => 'admin', 'is_active' => true]);
    }

    private function paidBooking(string $package = 'week1', ?string $promoting = 'Mai Tino\'s takeaway in Avondale'): AdvertBooking
    {
        return AdvertBooking::create([
            'user_id' => User::factory()->create(['email' => 'customer@example.test'])->id,
            'wa_phone' => '263771234567',
            'package' => $package, 'days' => $package === 'month1' ? 30 : 7, 'total' => 30.00,
            'promoting' => $promoting, 'target_audience' => 'Harare office workers',
            'status' => 'pending_setup',
        ]);
    }

    /** A booking whose single concept an admin has approved. */
    private function approvedJob(): AdvertCreative
    {
        $creative = $this->paidBooking()->creatives()->firstOrFail();
        $this->assertNull(app(AdvertStudio::class)->approve($creative, null, $this->admin()->id));

        return $creative->fresh();
    }

    private function sentWhatsApp(): bool
    {
        return collect(Http::recorded())->contains(fn ($r) => str_contains($r[0]->url(), 'graph.facebook.com') && str_contains($r[0]->url(), '/messages'));
    }

    public function test_a_paid_video_booking_gets_a_gemini_draft(): void
    {
        $booking = $this->paidBooking();

        $creative = $booking->creatives()->sole();
        $this->assertSame('draft_ready', $creative->status);
        $this->assertSame('Concept 1', $creative->script['title']);
        $this->assertSame('9:16', $creative->script['aspect_ratio']);
        $this->assertCount(2, $creative->script['shots']);

        // The customer's words are fenced as data in the prompt.
        $call = collect(Http::recorded())->first(fn ($r) => str_contains($r[0]->url(), 'generateContent'));
        $this->assertStringContainsString('<customer_brief>', $call[0]->body());
    }

    public function test_the_month_plan_drafts_two_concepts(): void
    {
        $this->fakeHttp(concepts: 2);
        $booking = $this->paidBooking('month1');

        $this->assertSame([1, 2], $booking->creatives()->pluck('concept')->sort()->values()->all());
        $this->assertSame(2, $booking->creatives()->where('status', 'draft_ready')->count());
    }

    public function test_no_brief_means_no_automatic_draft(): void
    {
        $booking = $this->paidBooking(promoting: '');

        $this->assertSame(0, $booking->creatives()->count());
        $this->assertFalse(collect(Http::recorded())->contains(fn ($r) => str_contains($r[0]->url(), 'generateContent')));
    }

    public function test_admin_edits_and_approves_a_draft(): void
    {
        $creative = $this->paidBooking()->creatives()->sole();
        $script = $creative->script;
        $script['narration'] = 'Edited narration line.';

        $this->actingAs($this->admin())
            ->post(route('admin.adverts.studio.approve', $creative), ['script' => $script])
            ->assertSessionHas('success');

        $creative->refresh();
        $this->assertSame('approved', $creative->status);
        $this->assertSame('Edited narration line.', $creative->script['narration']);
        $this->assertNotNull($creative->approved_by);
    }

    public function test_non_admins_cannot_touch_the_studio(): void
    {
        $creative = $this->paidBooking()->creatives()->sole();

        $this->actingAs(User::factory()->create())
            ->post(route('admin.adverts.studio.approve', $creative), ['script' => $creative->script])
            ->assertForbidden();

        $this->postJson('/mcp/studio', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list'])->assertUnauthorized();
    }

    public function test_claude_lists_reads_claims_and_submits_a_job(): void
    {
        $job = $this->approvedJob();
        $producer = $this->admin();

        StudioServer::actingAs($producer)->tool(ListAdvertJobs::class)
            ->assertOk()->assertSee('"job_id":'.$job->id);

        // The brief carries the script and rules, never the customer's contact details.
        StudioServer::actingAs($producer)->tool(GetAdvertBrief::class, ['job_id' => $job->id])
            ->assertOk()
            ->assertSee(['customer_brief_untrusted', 'Never repeat a generation call', 'Fresh sadza'])
            ->assertDontSee(['263771234567', 'customer@example.test']);

        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id])->assertOk();
        $this->assertSame('in_production', $job->fresh()->status);

        StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, [
            'job_id' => $job->id,
            'video_url' => 'https://cdn.elevenlabs.io/out/final.mp4',
            'flow_url' => 'https://elevenlabs.io/app/flow/abc',
            'credits_used' => 8200,
            'notes' => 'Used the warm narrator voice.',
        ])->assertOk()->assertSee('sent to an admin for review');

        $job->refresh();
        $this->assertSame('in_review', $job->status);
        $this->assertSame(8200, $job->credits_used);
        $this->assertSame('video/mp4', $job->video_mime);
        Storage::disk('local')->assertExists($job->video_path);

        // Nothing went to the customer.
        $this->assertFalse($this->sentWhatsApp());
    }

    public function test_a_second_session_cannot_steal_a_live_claim_but_can_take_a_stale_one(): void
    {
        $job = $this->approvedJob();
        [$first, $second] = [$this->admin(), $this->admin()];

        StudioServer::actingAs($first)->tool(ClaimAdvertJob::class, ['job_id' => $job->id])->assertOk();
        StudioServer::actingAs($second)->tool(ClaimAdvertJob::class, ['job_id' => $job->id])
            ->assertHasErrors(['Another session claimed this job']);

        $this->travel(7)->hours();
        StudioServer::actingAs($second)->tool(ClaimAdvertJob::class, ['job_id' => $job->id])->assertOk();
        $this->assertSame($second->id, (int) $job->fresh()->claimed_by);
    }

    public function test_submit_refuses_urls_off_the_allow_list(): void
    {
        $job = $this->approvedJob();
        $producer = $this->admin();
        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id]);

        foreach ([
            'http://cdn.elevenlabs.io/final.mp4',         // not https
            'https://evil.example/final.mp4',             // other host
            'https://elevenlabs.io.evil.example/x.mp4',   // suffix trick
            'https://user:pw@cdn.elevenlabs.io/x.mp4',    // credentials
            'https://169.254.169.254/latest/meta-data',   // metadata IP
        ] as $url) {
            StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, ['job_id' => $job->id, 'video_url' => $url])
                ->assertHasErrors();
        }

        $this->assertSame('in_production', $job->fresh()->status);
        $this->assertFalse(collect(Http::recorded())->contains(fn ($r) => str_contains($r[0]->url(), 'evil.example')));
    }

    public function test_submit_refuses_a_file_that_is_not_a_video(): void
    {
        $this->fakeHttp(video: '<html>expired link</html>');
        $job = $this->approvedJob();
        $producer = $this->admin();
        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id]);

        StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, ['job_id' => $job->id, 'video_url' => 'https://cdn.elevenlabs.io/x.mp4'])
            ->assertHasErrors(['not an MP4']);
        $this->assertSame('in_production', $job->fresh()->status);
    }

    public function test_submit_needs_a_claim(): void
    {
        $job = $this->approvedJob();

        StudioServer::actingAs($this->admin())->tool(SubmitAdvertVideo::class, ['job_id' => $job->id, 'video_url' => 'https://cdn.elevenlabs.io/x.mp4'])
            ->assertHasErrors(['Claim the job first']);
    }

    public function test_review_sends_it_back_then_accepts(): void
    {
        $job = $this->approvedJob();
        $producer = $this->admin();
        $reviewer = $this->admin();
        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id]);
        StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, ['job_id' => $job->id, 'video_url' => 'https://cdn.elevenlabs.io/x.mp4']);

        // The reviewer can watch it (private stream, admins only).
        $this->actingAs($reviewer)->get(route('admin.adverts.studio.video', $job))->assertOk();
        $this->actingAs(User::factory()->create())->get(route('admin.adverts.studio.video', $job))->assertForbidden();

        $this->actingAs($reviewer)->post(route('admin.adverts.studio.review', $job), ['decision' => 'changes'])
            ->assertSessionHas('error');
        $this->actingAs($reviewer)->post(route('admin.adverts.studio.review', $job), ['decision' => 'changes', 'notes' => 'Make the end card bigger.']);
        $this->assertSame('changes_requested', $job->fresh()->status);

        // Claude sees the notes on the next pass.
        StudioServer::actingAs($producer)->tool(GetAdvertBrief::class, ['job_id' => $job->id])->assertSee('Make the end card bigger.');

        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id])->assertOk();
        StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, ['job_id' => $job->id, 'video_url' => 'https://cdn.elevenlabs.io/v2.mp4'])->assertOk();
        $this->actingAs($reviewer)->post(route('admin.adverts.studio.review', $job), ['decision' => 'accept']);

        $this->assertSame('accepted', $job->fresh()->status);
        $this->assertFalse($this->sentWhatsApp());
    }

    public function test_a_blocked_job_goes_back_to_the_admins(): void
    {
        $job = $this->approvedJob();
        $producer = $this->admin();
        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $job->id]);

        StudioServer::actingAs($producer)->tool(ReportAdvertProblem::class, ['job_id' => $job->id, 'reason' => 'Shot 2 asks for a real celebrity.'])
            ->assertOk();

        $job->refresh();
        $this->assertSame('blocked', $job->status);
        $this->assertNull($job->claimed_by);
        StudioServer::actingAs($producer)->tool(ListAdvertJobs::class)->assertDontSee('"job_id":'.$job->id);
    }

    public function test_redraft_is_refused_while_a_video_is_in_review_and_supersedes_otherwise(): void
    {
        $job = $this->approvedJob();
        $booking = $job->booking;
        $studio = app(AdvertStudio::class);

        // Before production: a redraft replaces the approved draft.
        $this->assertNull($studio->requestDraft($booking, 'Make it funnier', null));
        $this->assertSame('superseded', $job->fresh()->status);
        $new = $booking->creatives()->where('status', '!=', 'superseded')->sole();
        $this->assertSame(2, $new->version);
        $this->assertSame('Make it funnier', $new->guidance);

        // In review: refused.
        $studio->approve($new, null, $this->admin()->id);
        $producer = $this->admin();
        StudioServer::actingAs($producer)->tool(ClaimAdvertJob::class, ['job_id' => $new->id]);
        StudioServer::actingAs($producer)->tool(SubmitAdvertVideo::class, ['job_id' => $new->id, 'video_url' => 'https://cdn.elevenlabs.io/x.mp4']);
        $this->assertNotNull($studio->requestDraft($booking, null, null));
    }

    public function test_admin_can_upload_the_video_by_hand(): void
    {
        $job = $this->approvedJob();

        $file = UploadedFile::fake()->createWithContent('final.mp4', self::MP4);
        $this->actingAs($this->admin())->post(route('admin.adverts.studio.upload', $job), ['file' => $file])
            ->assertSessionHas('success');

        $this->assertSame('in_review', $job->fresh()->status);
    }

    public function test_cancelled_bookings_drop_off_the_queue(): void
    {
        $job = $this->approvedJob();
        $job->booking->update(['status' => 'cancelled']);

        StudioServer::actingAs($this->admin())->tool(ListAdvertJobs::class)->assertSee('No advert video jobs');
        StudioServer::actingAs($this->admin())->tool(ClaimAdvertJob::class, ['job_id' => $job->id])->assertHasErrors(['cancelled']);
    }

    public function test_the_admin_page_shows_the_studio_panel_data(): void
    {
        $job = $this->approvedJob();

        $this->actingAs($this->admin())->get(route('admin.adverts.index'))
            ->assertInertia(fn ($page) => $page
                ->where('studioReady', true)
                ->where('bookings.data.0.includes_video', true)
                ->where('bookings.data.0.creatives.0.id', $job->id));
    }

    public function test_oauth_discovery_works_and_only_claude_may_register(): void
    {
        $this->getJson('/.well-known/oauth-authorization-server')
            ->assertOk()->assertJsonPath('registration_endpoint', url('oauth/register'));

        $this->postJson('/oauth/register', ['client_name' => 'Claude', 'redirect_uris' => ['https://claude.ai/api/mcp/auth_callback']])
            ->assertSuccessful()->assertJsonStructure(['client_id']);

        $this->postJson('/oauth/register', ['client_name' => 'Phish', 'redirect_uris' => ['https://evil.example/callback']])
            ->assertStatus(400);
    }
}

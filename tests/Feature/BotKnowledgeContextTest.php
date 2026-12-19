<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Services\AI\GeminiClient;
use App\WhatsApp\AI\GeminiProvider;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Mockery;
use Tests\TestCase;

/** What the WhatsApp assistant is told about courses, web booking and the AI video. */
class BotKnowledgeContextTest extends TestCase
{
    use RefreshDatabase;

    private function capturePrompt(string $message = 'hi'): string
    {
        $prompt = '';
        $client = Mockery::mock(GeminiClient::class);
        $client->shouldReceive('isConfigured')->andReturn(true);
        $client->shouldReceive('generateJson')->andReturnUsing(
            function (string $p, float $temperature = 0.2, ?array $schema = null, ?string $system = null) use (&$prompt) {
                $prompt = $system."\n".$p;

                return ['reply' => 'ok', 'flow' => 'none', 'flow_data' => []];
            }
        );
        $this->app->instance(GeminiClient::class, $client);

        app(GeminiProvider::class)->respond($message, ['user' => null, 'authenticated' => true, 'history' => []]);

        return $prompt;
    }

    public function test_only_published_courses_reach_the_model_with_their_real_price(): void
    {
        config(['app.url' => 'https://zimbosocials.co.zw']);
        Course::create(['slug' => 'grow-on-facebook', 'title' => 'Grow on Facebook', 'summary' => 'Grow a real audience.', 'price' => 25, 'is_published' => true]);
        Course::create(['slug' => 'secret-draft', 'title' => 'Unreviewed Draft Course', 'price' => 99, 'is_published' => false]);

        $prompt = $this->capturePrompt('do you have courses?');

        $this->assertStringContainsString('=== COURSES', $prompt);
        $this->assertStringContainsString('Grow on Facebook ($25) — Grow a real audience. — https://zimbosocials.co.zw/courses/grow-on-facebook', $prompt);
        $this->assertStringNotContainsString('Unreviewed Draft Course', $prompt);
        $this->assertStringNotContainsString('$99', $prompt);
    }

    public function test_no_published_courses_means_coming_soon_not_invented_ones(): void
    {
        Course::create(['slug' => 'draft', 'title' => 'Draft', 'price' => 25, 'is_published' => false]);

        $prompt = $this->capturePrompt();

        $this->assertStringContainsString('No courses are on sale yet', $prompt);
    }

    public function test_website_booking_links_preselect_each_package(): void
    {
        config(['app.url' => 'https://zimbosocials.co.zw']);

        $prompt = $this->capturePrompt('can I book on the website?');

        foreach (array_keys(\App\Models\AdvertBooking::packages()) as $key) {
            $this->assertStringContainsString("https://zimbosocials.co.zw/advertise?package={$key}", $prompt);
        }
        $this->assertStringNotContainsString('zimsocials.co.zw', $prompt);
    }

    public function test_bot_never_promises_the_video_file_and_overview_matches_plan_count(): void
    {
        $prompt = $this->capturePrompt();

        $this->assertStringContainsString('Never promise to send them the video file', $prompt);
        $this->assertStringNotContainsString('all 4 prices', $prompt);
    }
}

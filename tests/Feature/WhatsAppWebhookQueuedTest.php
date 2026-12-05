<?php

namespace Tests\Feature;

use App\Jobs\ProcessInboundWhatsApp;
use App\Models\WhatsAppMessage;
use App\WhatsApp\Routing\MessageRouter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Queue;
use Mockery;
use Tests\TestCase;

/**
 * The webhook must answer Meta without doing any routing/AI work itself: it
 * records each message once and hands it to a queued job. These pin that, and
 * the per-phone lock the job takes so two messages from one customer never race
 * for the same session.
 */
class WhatsAppWebhookQueuedTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '263771234567';

    private function inbound(string $waId, string $text = 'hi'): array
    {
        return ['entry' => [['changes' => [['value' => [
            'contacts' => [['profile' => ['name' => 'Tino'], 'wa_id' => self::PHONE]],
            'messages' => [[
                'from' => self::PHONE, 'id' => $waId, 'timestamp' => (string) time(),
                'type' => 'text', 'text' => ['body' => $text],
            ]],
        ]]]]]];
    }

    public function test_webhook_records_the_message_and_queues_it_instead_of_routing_inline(): void
    {
        Queue::fake();
        $router = Mockery::mock(MessageRouter::class);
        $router->shouldNotReceive('handle', 'process');
        $this->app->instance(MessageRouter::class, $router);

        $this->postJson('/webhooks/whatsapp', $this->inbound('wamid.q1'))->assertOk();

        $row = WhatsAppMessage::where('wa_message_id', 'wamid.q1')->firstOrFail();
        $this->assertSame('in', $row->direction);

        Queue::assertPushedOn(ProcessInboundWhatsApp::QUEUE, ProcessInboundWhatsApp::class,
            fn (ProcessInboundWhatsApp $job) => $job->inboundId === $row->id
                && $job->message['from'] === self::PHONE);
    }

    public function test_a_redelivered_message_is_not_queued_twice(): void
    {
        Queue::fake();

        $this->postJson('/webhooks/whatsapp', $this->inbound('wamid.dup'))->assertOk();
        $this->postJson('/webhooks/whatsapp', $this->inbound('wamid.dup'))->assertOk();

        Queue::assertPushed(ProcessInboundWhatsApp::class, 1);
        $this->assertSame(1, WhatsAppMessage::where('wa_message_id', 'wamid.dup')->count());
    }

    public function test_job_processes_under_the_session_lock_and_releases_it(): void
    {
        $router = Mockery::mock(MessageRouter::class);
        $router->shouldReceive('process')->once()
            ->withArgs(function (array $msg, int $id, $name, bool $held) {
                // The lock must be held by the job while the router runs.
                $this->assertFalse(Cache::lock(MessageRouter::sessionLockKey(self::PHONE), 5)->get());

                return $id === 42 && $held === true;
            });

        $job = (new ProcessInboundWhatsApp(['from' => self::PHONE, 'text' => 'hi'], 42))->withFakeQueueInteractions();
        $job->handle($router);

        $job->assertNotReleased();
        $this->assertTrue(Cache::lock(MessageRouter::sessionLockKey(self::PHONE), 5)->get(), 'lock was not released');
    }

    public function test_job_requeues_instead_of_processing_unlocked_when_the_phone_is_busy(): void
    {
        $held = Cache::lock(MessageRouter::sessionLockKey(self::PHONE), 60);
        $this->assertTrue($held->get());

        $router = Mockery::mock(MessageRouter::class);
        $router->shouldNotReceive('process');

        $job = (new ProcessInboundWhatsApp(['from' => self::PHONE, 'text' => 'second'], 7))->withFakeQueueInteractions();
        $job->handle($router);

        $job->assertReleased(2);
        $held->release();
    }
}

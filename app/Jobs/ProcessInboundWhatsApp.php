<?php

namespace App\Jobs;

use App\WhatsApp\Routing\MessageRouter;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * Runs one inbound WhatsApp message through the router, off the webhook
 * request. The webhook has already verified the signature and recorded the
 * message (that row is the idempotency key), so Meta got its 200 in
 * milliseconds instead of waiting on Gemini.
 *
 * Per-phone serialization: the job takes the session lock before routing. If
 * another message from the same phone is mid-flight, the job goes back on the
 * queue for a moment rather than processing unlocked, which is what used to
 * corrupt sessions when a customer double-sent.
 *
 * Never retried on an exception: by the time something throws, the customer may
 * already have had a reply, and a retry would send it again. The router
 * already catches dispatch failures and apologises to the customer itself.
 * Lock-contention releases do not count as exceptions, so they're allowed up
 * to $tries times.
 */
class ProcessInboundWhatsApp implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public const QUEUE = 'whatsapp';

    /** Lock-contention re-queues allowed (about a minute of waiting in total). */
    public int $tries = 30;

    /** Any real exception fails the job at once; see class doc. */
    public int $maxExceptions = 1;

    /**
     * Must stay below the queue's retry_after (90s by default): past that, a
     * second worker would pick up the same message while this one is still
     * on it, and the customer would get two replies. The lock TTL sits above
     * both, so a job that's killed mid-way still frees the phone eventually.
     */
    public int $timeout = 75;

    private const LOCK_TTL = 120;

    /**
     * @param  array<string,mixed>  $message  Normalized message from InboundNormalizer.
     */
    public function __construct(
        public readonly array $message,
        public readonly int $inboundId,
    ) {
        $this->onQueue(self::QUEUE);
    }

    public function handle(MessageRouter $router): void
    {
        $phone = (string) ($this->message['from'] ?? '');
        if ($phone === '') {
            return;
        }

        $lock = Cache::lock(MessageRouter::sessionLockKey($phone), self::LOCK_TTL);

        if (! $lock->get()) {
            // Another message from this customer is being handled. Come back
            // shortly instead of racing it for the session.
            if ($this->attempts() >= $this->tries) {
                Log::warning('WhatsApp inbound gave up waiting for session lock — processing unlocked', [
                    'inbound_id' => $this->inboundId,
                ]);
                $router->process($this->message, $this->inboundId, $this->message['name'] ?? null, sessionLockHeld: true);

                return;
            }
            $this->release(2);

            return;
        }

        try {
            $router->process($this->message, $this->inboundId, $this->message['name'] ?? null, sessionLockHeld: true);
        } finally {
            $lock->release();
        }
    }
}

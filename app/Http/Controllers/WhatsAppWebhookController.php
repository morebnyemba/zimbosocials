<?php

namespace App\Http\Controllers;

use App\Jobs\ProcessInboundWhatsApp;
use App\WhatsApp\Persistence\MessageStore;
use App\WhatsApp\Webhook\InboundNormalizer;
use App\WhatsApp\Webhook\SignatureVerifier;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

/**
 * Meta Cloud API webhook for the WhatsApp conversational assistant.
 *
 *   GET  /webhooks/whatsapp  — one-time verification handshake
 *   POST /webhooks/whatsapp  — inbound messages & delivery statuses
 */
class WhatsAppWebhookController extends Controller
{
    public function __construct(
        private readonly SignatureVerifier $signatures,
        private readonly InboundNormalizer $normalizer,
        private readonly MessageStore $messages,
    ) {}

    /** Verification handshake: echo hub.challenge when the token matches. */
    public function verify(Request $request)
    {
        $mode = $request->query('hub_mode');
        $token = $request->query('hub_verify_token');
        $challenge = $request->query('hub_challenge');

        $expected = (string) config('services.whatsapp.webhook_verify_token', '');

        if ($mode === 'subscribe' && $expected !== '' && hash_equals($expected, (string) $token)) {
            return response((string) $challenge, 200)->header('Content-Type', 'text/plain');
        }

        Log::warning('WhatsApp webhook verify rejected', ['mode' => $mode]);

        return response('Forbidden', 403);
    }

    /**
     * Receive inbound events. Always 200 quickly so Meta does not retry.
     *
     * Each message is recorded here (the unique wa_message_id is the
     * idempotency key) and then routed by a queued ProcessInboundWhatsApp job.
     * No AI or media work happens on this request, so a slow Gemini call
     * can no longer make Meta time out and redeliver, or tie up php-fpm workers.
     */
    public function receive(Request $request)
    {
        $raw = $request->getContent();

        if (! $this->signatures->verify($request->header('X-Hub-Signature-256'), $raw)) {
            Log::warning('WhatsApp webhook signature mismatch');

            return response('Invalid signature', 403);
        }

        if (! config('services.whatsapp.assistant_enabled', true)) {
            return response('', 200);
        }

        try {
            $payload = json_decode($raw, true) ?: [];
            $parsed = $this->normalizer->normalize($payload);
        } catch (\Throwable $e) {
            Log::error('WhatsApp webhook payload error', ['message' => $e->getMessage()]);

            return response('', 200);
        }

        // Each item is isolated: one bad message or status must not drop the
        // rest of the batch, and nothing here may surface a 500 to Meta (that
        // triggers aggressive retries).
        $redeliver = false;
        foreach ($parsed['messages'] as $message) {
            $inboundId = 0;
            try {
                $inboundId = $this->messages->recordInbound($message);
                if ($inboundId === 0) {
                    continue; // duplicate delivery
                }
                ProcessInboundWhatsApp::dispatch($message, $inboundId);
            } catch (\Throwable $e) {
                Log::error('WhatsApp webhook message error', [
                    'wa_message_id' => $message['wa_message_id'] ?? null,
                    'message' => $e->getMessage(),
                ]);
                // Recorded but never queued (queue backend down): un-record it
                // and ask Meta to redeliver. Otherwise the redelivery would be
                // deduped against this row and the message silently lost.
                if ($inboundId > 0) {
                    $this->messages->forgetInbound($inboundId);
                    $redeliver = true;
                }
            }
        }

        foreach ($parsed['statuses'] as $status) {
            try {
                if (! empty($status['wa_message_id'])) {
                    $this->messages->updateDeliveryStatus($status['wa_message_id'], $status['status'] ?? null, $status['errors'] ?? null);
                }
            } catch (\Throwable $e) {
                Log::error('WhatsApp webhook status error', ['message' => $e->getMessage()]);
            }
        }

        // A 5xx is the one case where Meta's retry is exactly what we want.
        return $redeliver ? response('', 503) : response('', 200);
    }
}

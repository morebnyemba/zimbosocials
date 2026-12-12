<?php

namespace App\WhatsApp\Persistence;

use App\Models\WhatsAppAccount;
use App\Models\WhatsAppMessage;
use Illuminate\Database\UniqueConstraintViolationException;

/**
 * Reads/writes the unified WhatsApp transcript and provides idempotency:
 * recordInbound() returns 0 when Meta redelivers a message we've already seen
 * (deduped on the unique wa_message_id), so the router can bail early.
 */
class MessageStore
{
    /** @return int inserted row id, or 0 if this is a duplicate delivery. */
    public function recordInbound(array $msg): int
    {
        $waId = $msg['wa_message_id'] ?? null;

        if ($waId !== null && WhatsAppMessage::where('wa_message_id', $waId)->exists()) {
            return 0;
        }

        // The exists() check above is only a fast path. Meta retries a slow
        // delivery while the first copy is still in flight, so two requests can
        // both pass it; the unique index on wa_message_id is what actually
        // decides. Losing that race is a duplicate, not an error — throwing here
        // used to abort the whole webhook batch and drop the other messages.
        try {
            $row = WhatsAppMessage::create([
                'wa_phone' => $msg['from'] ?? '',
                'direction' => 'in',
                'wa_message_id' => $waId,
                'msg_type' => $msg['type'] ?? 'text',
                'body' => $msg['text'] ?? null,
                'payload' => $msg['raw'] ?? null,
            ]);
        } catch (UniqueConstraintViolationException) {
            return 0;
        }

        return (int) $row->id;
    }

    /** Remove an inbound row that was recorded but could not be queued. */
    public function forgetInbound(int $id): void
    {
        try {
            WhatsAppMessage::where('id', $id)->where('direction', 'in')->delete();
        } catch (\Throwable) {
            // Best effort: if the database is the thing that's down, there's
            // nothing more useful to do here.
        }
    }

    public function recordOutbound(string $phone, string $body, array $meta = [], ?string $waMessageId = null): void
    {
        WhatsAppMessage::create(array_merge([
            'wa_phone' => $phone,
            'direction' => 'out',
            'wa_message_id' => $waMessageId,
            'msg_type' => $meta['msg_type'] ?? 'text',
            'body' => $body,
        ], array_intersect_key($meta, array_flip(['flow', 'handled_by', 'intent', 'confidence', 'ai_used', 'payload', 'media_url', 'media_mime']))));
    }

    public function tagInbound(int $id, array $meta): void
    {
        if ($id <= 0) {
            return;
        }
        WhatsAppMessage::where('id', $id)->update(
            array_intersect_key($meta, array_flip(['flow', 'handled_by', 'intent', 'confidence', 'ai_used']))
        );
    }

    /**
     * @param  array|null  $errors  Meta's `errors` array on a 'failed' status callback.
     */
    public function updateDeliveryStatus(string $waMessageId, ?string $status, ?array $errors = null): void
    {
        if ($status === null) {
            return;
        }

        $message = WhatsAppMessage::where('wa_message_id', $waMessageId)->first();
        if (! $message) {
            return;
        }

        $update = ['delivery_status' => $status];
        if ($errors) {
            $update['payload'] = array_merge((array) $message->payload, ['delivery_errors' => $errors]);
        }
        $message->update($update);

        // Only outbound sends tell us anything about deliverability — an
        // inbound message never carries a delivery status from Meta.
        if ($message->direction !== 'out') {
            return;
        }

        $account = WhatsAppAccount::where('wa_phone', $message->wa_phone)->first();
        if (! $account) {
            return;
        }

        if ($status === 'failed') {
            $account->recordSendFailure();
        } elseif (in_array($status, ['sent', 'delivered', 'read'], true)) {
            $account->recordSendSuccess();
        }
    }
}

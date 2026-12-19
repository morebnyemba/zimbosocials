<?php

namespace App\Services;

use App\Models\AdvertBooking;
use App\Models\AdvertCreative;
use App\Models\AuditLog;
use App\Models\WhatsAppAccount;
use App\WhatsApp\Messaging\WhatsAppGateway;
use App\WhatsApp\Persistence\MessageStore;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * The customer's choice between video concepts (1-month plan: "pick from 2").
 *
 *   both drafts approved by the team ('awaiting_pick')
 *   → the customer gets them on WhatsApp with Concept 1 / Concept 2 buttons,
 *     and on their Advertise page on the website
 *   → their pick becomes 'approved' (Claude can produce it), the rest
 *     'not_chosen'. The team can pick for them if they never answer.
 *
 * The customer only ever sees the approved script summary (title, hook,
 * narration, call to action), never the video file: nothing here sends one.
 *
 * WhatsApp free-form messages only reach someone inside the 24-hour service
 * window. Outside it the message is held, and sent the next time the
 * customer messages us (MessageRouter calls deliverHeld()); the website
 * works either way.
 */
class AdvertConceptPick
{
    public const VIA = ['whatsapp', 'web', 'team'];

    public function __construct(
        private readonly WhatsAppGateway $gateway,
        private readonly MessageStore $messages,
    ) {}

    /** The approved concepts the customer chooses between, in order. */
    public function options(AdvertBooking $booking): Collection
    {
        return $booking->creatives()->where('status', 'awaiting_pick')->orderBy('concept')->get();
    }

    /**
     * Ready for the customer: no pick yet, at least two approved concepts,
     * and nothing still being drafted or awaiting the team's approval.
     */
    public function isOpen(AdvertBooking $booking): bool
    {
        if ($booking->video_picked_at !== null || $booking->status === 'cancelled') {
            return false;
        }

        $current = $booking->creatives()->whereNotIn('status', ['superseded', 'not_chosen'])->pluck('status');

        return $current->filter(fn ($s) => $s === 'awaiting_pick')->count() >= 2
            && ! $current->contains(fn ($s) => in_array($s, ['drafting', 'draft_ready'], true));
    }

    /** Called after each approval: once every concept is approved, ask the customer. */
    public function requestIfReady(AdvertBooking $booking): void
    {
        $booking->refresh();
        if (! $this->isOpen($booking)) {
            return;
        }

        if ($booking->video_pick_requested_at === null) {
            $booking->updateQuietly(['video_pick_requested_at' => now()]);
            AuditLog::log('advert.video_pick_requested', null, AdvertBooking::class, $booking->id, null, []);
        }

        $sent = $this->sendWhatsApp($booking);

        $this->notifyAdmins(
            "Customer choosing a video: advert #{$booking->id}",
            $sent
                ? 'Both concepts are approved and were sent to the customer on WhatsApp to pick from. Nothing goes to Claude until they choose (or you pick for them).'
                : 'Both concepts are approved. The customer has not messaged us in 24 hours, so WhatsApp could not deliver the choice yet: it goes out when they next message us, and they can pick on the website now. You can also pick for them.',
            $booking,
        );
    }

    /** Send the choice on WhatsApp if the window is open and it hasn't gone out yet. */
    public function sendWhatsApp(AdvertBooking $booking): bool
    {
        $phone = (string) $booking->wa_phone;
        if ($phone === '' || $booking->video_pick_sent_at !== null || ! $this->isOpen($booking)
            || ! WhatsAppAccount::serviceWindowOpen($phone)) {
            return false;
        }

        $options = $this->options($booking);
        $body = $this->message($booking, $options);
        $buttons = $options->take(3)->map(fn (AdvertCreative $c) => [
            'id' => "vpick:{$booking->id}:{$c->concept}",
            'title' => "Concept {$c->concept}",
        ])->values()->all();

        $res = $this->gateway->sendButtons($phone, $body, $buttons);
        if (empty($res['ok'])) {
            Log::warning('Video concept pick not sent', ['booking' => $booking->id, 'error' => $res['error'] ?? null]);

            return false;
        }

        $this->messages->recordOutbound($phone, $body, ['msg_type' => 'interactive', 'handled_by' => 'system', 'intent' => 'video_pick'], $res['message_id'] ?? null);
        $booking->updateQuietly(['video_pick_sent_at' => now()]);

        return true;
    }

    /** A customer just messaged us: send a choice that was held back for the 24h window. */
    public function deliverHeld(string $phone): void
    {
        foreach ($this->openFor($phone)->whereNull('video_pick_sent_at') as $booking) {
            $this->sendWhatsApp($booking);
        }
    }

    /**
     * Bookings with an open choice for this WhatsApp number. Matched on the
     * last nine digits, the same way the service-window check does.
     *
     * @return Collection<int, AdvertBooking>
     */
    public function openFor(string $phone): Collection
    {
        $key = WhatsAppAccount::phoneKey($phone);
        if ($key === '') {
            return collect();
        }

        return AdvertBooking::query()
            ->where('wa_phone', 'like', '%'.$key)
            ->whereNotNull('video_pick_requested_at')
            ->whereNull('video_picked_at')
            ->where('status', '!=', 'cancelled')
            ->latest('id')
            ->get()
            ->filter(fn (AdvertBooking $b) => $this->isOpen($b))
            ->values();
    }

    /**
     * Record the pick. Idempotent: a second tap on an already-decided booking
     * changes nothing and says what was chosen.
     *
     * @return array{ok:bool, message:string, title?:string}
     */
    public function pick(AdvertBooking $booking, int $concept, string $via, ?int $byUserId = null): array
    {
        if (! in_array($via, self::VIA, true)) {
            return ['ok' => false, 'message' => 'Unknown pick source.'];
        }

        $result = DB::transaction(function () use ($booking, $concept, $via): array {
            $locked = AdvertBooking::lockForUpdate()->find($booking->id);
            if (! $locked || $locked->status === 'cancelled') {
                return ['ok' => false, 'message' => 'This advert was cancelled.'];
            }
            if ($locked->video_picked_at !== null) {
                $chosen = $locked->creatives()->whereNotIn('status', ['superseded', 'not_chosen', 'awaiting_pick'])->orderByDesc('version')->first();

                return ['ok' => false, 'already' => true, 'message' => 'A concept was already chosen'.($chosen?->script['title'] ?? null ? ': '.$chosen->script['title'] : '').'.'];
            }

            $chosen = $locked->creatives()->where('status', 'awaiting_pick')->where('concept', $concept)->lockForUpdate()->first();
            if (! $chosen) {
                return ['ok' => false, 'message' => "Concept {$concept} isn't available to choose."];
            }
            // The customer only chooses between two finished, approved
            // scripts; the team may also settle for one if the other failed.
            if ($via !== 'team' && ! $this->isOpen($locked)) {
                return ['ok' => false, 'message' => 'The concepts are not ready to choose from yet.'];
            }

            $chosen->update(['status' => 'approved']);
            $locked->creatives()
                ->whereKeyNot($chosen->id)
                ->whereIn('status', ['awaiting_pick', 'draft_ready', 'draft_failed', 'drafting'])
                ->update(['status' => 'not_chosen']);
            $locked->updateQuietly(['video_picked_at' => now(), 'video_picked_via' => $via]);

            return ['ok' => true, 'message' => 'Chosen.', 'title' => (string) ($chosen->script['title'] ?? "Concept {$concept}"), 'creative_id' => $chosen->id];
        });

        if ($result['ok']) {
            $booking->refresh();
            AuditLog::log('advert.video_picked', $byUserId, AdvertBooking::class, $booking->id, null, ['concept' => $concept, 'via' => $via]);
            $who = $via === 'team' ? 'The team picked' : 'The customer picked';
            $this->notifyAdmins(
                "Video concept chosen: advert #{$booking->id}",
                "{$who} concept {$concept} ({$result['title']}). It is approved: ask Claude to check ZimboSocials Studio for work.",
                $booking,
            );
        }

        unset($result['creative_id']);

        return $result;
    }

    /** What the customer's Advertise page shows: the open choice, or what was chosen. */
    public function forCustomer(AdvertBooking $booking): ?array
    {
        if (! AdvertCreative::needsPick($booking)) {
            return null;
        }

        if ($booking->video_picked_at !== null) {
            $chosen = $booking->creatives()->whereIn('status', ['approved', 'in_production', 'in_review', 'changes_requested', 'accepted', 'blocked'])
                ->orderByDesc('version')->first();

            return $chosen ? ['open' => false, 'chosen' => $this->summary($chosen)] : null;
        }

        if ($booking->video_pick_requested_at === null || ! $this->isOpen($booking)) {
            return null;
        }

        return ['open' => true, 'options' => $this->options($booking)->map(fn (AdvertCreative $c) => $this->summary($c))->values()->all()];
    }

    /** The parts of an approved script a customer sees. No shot list, no directions, no internal notes. */
    public function summary(AdvertCreative $c): array
    {
        $s = (array) $c->script;

        return [
            'concept' => (int) $c->concept,
            'title' => (string) ($s['title'] ?? "Concept {$c->concept}"),
            'hook' => (string) ($s['hook'] ?? ''),
            'narration' => (string) ($s['narration'] ?? ''),
            'call_to_action' => (string) ($s['call_to_action'] ?? ''),
        ];
    }

    /** The WhatsApp body: both concepts, each cut to fit WhatsApp's 1,024-character limit. */
    public function message(AdvertBooking $booking, Collection $options): string
    {
        $head = "🎬 *Your video advert: pick a concept*\n\n"
            ."We've written {$options->count()} ideas for your *{$booking->packageLabel()}* advert. Which one should we make?";
        $tail = "\n\nTap a button below to choose.";

        $per = (int) floor((1000 - mb_strlen($head) - mb_strlen($tail)) / max(1, $options->count())) - 12;
        $blocks = $options->map(function (AdvertCreative $c) use ($per) {
            $s = $this->summary($c);
            $text = trim(($s['hook'] !== '' ? $s['hook']."\n" : '').'_'.$s['narration'].'_');
            $title = mb_strimwidth($s['title'], 0, 60, '…');
            $room = max(40, $per - mb_strlen($title));

            return "*{$s['concept']}. {$title}*\n".mb_strimwidth($text, 0, $room, '…_');
        });

        return $head."\n\n".$blocks->implode("\n\n").$tail;
    }

    private function notifyAdmins(string $title, string $body, AdvertBooking $booking): void
    {
        try {
            NotificationService::notifyAdmins('admin_advert_studio', $title, $body, ['advert_booking_id' => $booking->id]);
        } catch (\Throwable $e) {
            Log::warning('Video pick admin notify failed', ['message' => $e->getMessage()]);
        }
    }
}

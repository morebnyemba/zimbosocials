<?php

namespace App\WhatsApp\Routing;

use App\Models\WhatsAppAccount;
use App\WhatsApp\Flow\FlowEngine;
use App\WhatsApp\Flow\FlowResult;
use App\WhatsApp\Intent\IntentEngine;
use App\WhatsApp\Menu\MenuProvider;
use App\WhatsApp\Messaging\Responder;
use App\WhatsApp\Persistence\AccountStore;
use App\WhatsApp\Persistence\MessageStore;
use App\WhatsApp\Session\SessionContext;
use App\WhatsApp\Session\SessionManager;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

/**
 * MessageRouter (Wave 2) — the deterministic dispatch ladder.
 *
 *   1. Resume / restart buttons (after a timeout)
 *   2. Typed universal command / data shortcut       [no AI]
 *   3. Timed-out active flow → offer resume/restart   [no AI]
 *   4. Any menu/button selection → navigate           [no AI]
 *   5. Active flow → advance with free text           [no AI]
 *   6. Fallback → menu (Wave 5 inserts rule → KB → AI here)
 *
 * Flows in Wave 2 collect input as free text (numbers), so every interactive
 * selection is treated as global navigation.
 */
class MessageRouter
{
    /** Flows a guest may start without authenticating. */
    private array $guestFlows = ['register', 'login', 'link', 'forgot', 'faq'];

    public function __construct(
        private readonly AccountStore $accounts,
        private readonly MessageStore $messages,
        private readonly Responder $responder,
        private readonly MenuProvider $menus,
        private readonly SessionManager $sessions,
        private readonly FlowEngine $engine,
        private readonly CommandRegistry $commands,
        private readonly RateLimiter $limiter,
        private readonly IntentEngine $intent,
        private readonly \App\WhatsApp\Deposit\ProofIntake $proof,
        private readonly \App\WhatsApp\Messaging\WhatsAppGateway $gateway,
        private readonly \App\WhatsApp\Messaging\MediaArchive $archive,
        private readonly \App\WhatsApp\Order\LiveOrderStatus $liveOrders,
        private readonly \App\WhatsApp\Admin\DepositApprovalCommand $depositApproval,
        private readonly \App\WhatsApp\FollowUp\FollowUpRequestParser $followUp,
    ) {}

    /**
     * Record and process one inbound message in the current process. The
     * webhook does NOT use this — it records the message, then hands it to
     * ProcessInboundWhatsApp so Meta gets its 200 immediately. Kept for
     * callers that genuinely want synchronous handling (tests, tinker).
     */
    public function handle(array $msg, ?string $displayName = null): void
    {
        $inboundId = $this->messages->recordInbound($msg);
        if ($inboundId === 0) {
            return; // duplicate delivery
        }

        $this->process($msg, $inboundId, $displayName);
    }

    /**
     * Process an inbound message that has already been recorded.
     *
     * @param  bool  $sessionLockHeld  True when the caller (the queued job)
     *                                 already holds wa:sess-lock:{phone}, so
     *                                 this must not try to take it again.
     */
    public function process(array $msg, int $inboundId, ?string $displayName = null, bool $sessionLockHeld = false): void
    {
        $phone = $msg['from'] ?? '';
        if ($phone === '') {
            return;
        }

        $this->responder->markRead($msg['wa_message_id'] ?? null);
        $this->responder->typing($msg['wa_message_id'] ?? null);

        // Flood control.
        $rl = $this->limiter->check($phone);
        if (! $rl['allowed']) {
            if ($rl['warn']) {
                $this->responder->send($phone, "⏳ You're sending messages too quickly. Please wait a moment.");
            }
            $this->messages->tagInbound($inboundId, ['handled_by' => 'system', 'intent' => 'rate_limited']);

            return;
        }

        $account = $this->accounts->resolveOrCreate($phone, $displayName ?? ($msg['name'] ?? null));

        // Admin deposit approval ("APPROVE 161", or a bare "approve"/"received"
        // swipe-replied to the alert itself) — the ONLY WhatsApp path that
        // moves money, so it's checked before anything else, including
        // handoff/opt-out state, and short-circuits entirely either way.
        $text = trim((string) ($msg['text'] ?? ''));
        if ($text !== '') {
            $approvalReply = $this->depositApproval->tryHandle($account, $text, $msg['quoted_wa_message_id'] ?? null);
            if ($approvalReply !== null) {
                $this->responder->send($phone, $approvalReply, ['handled_by' => 'system', 'intent' => 'deposit_approval']);
                $this->messages->tagInbound($inboundId, ['handled_by' => 'system', 'intent' => 'deposit_approval']);

                return;
            }
        }

        // Agent handoff — a human is handling this chat; record but stay silent.
        if ($account->inAgentHandoff()) {
            $this->messages->tagInbound($inboundId, ['handled_by' => 'agent', 'intent' => 'handoff']);

            return;
        }

        // Opt-out gate.
        if (! $account->opted_in) {
            if (in_array(mb_strtolower($text), ['start', 'menu', 'hi', 'hello'], true)) {
                $this->accounts->setOptOut($phone, true);
                $account->opted_in = true;
            } else {
                $this->messages->tagInbound($inboundId, ['handled_by' => 'system', 'intent' => 'opted_out']);

                return;
            }
        }

        // A contact telling us when THEY want a follow-up ("remind me next
        // week", "stop following up for now") sets the schedule every
        // automated sender already respects (WhatsAppAccount::
        // canReceiveAutomatedMessage). Checked deterministically, before
        // flows/AI, same as the gates above — narrow enough (needs an
        // explicit follow-up reference) that it won't hijack unrelated text.
        if ($text !== '') {
            $snooze = $this->followUp->parse($text);
            if ($snooze !== null) {
                $account->snoozeFollowUpsUntil($snooze['until']);
                $reply = "👍 Got it — I'll check back {$snooze['label']}. Message me any time before then if you need something sooner!";
                $this->responder->send($phone, $reply, ['handled_by' => 'system', 'intent' => 'followup_snooze']);
                $this->messages->tagInbound($inboundId, ['handled_by' => 'system', 'intent' => 'followup_snooze']);

                return;
            }
        }

        // Serialize processing per phone: session persistence is last-write-wins,
        // and a slow AI call widens the load→save race window when the user
        // double-sends. The queued path (ProcessInboundWhatsApp) takes this
        // lock itself and re-queues on contention, so nothing runs unlocked
        // there. Only the synchronous handle() path still falls back to
        // processing unlocked when the lock is busy.
        $lock = Cache::lock(self::sessionLockKey($phone), 20);
        $locked = false;
        if (! $sessionLockHeld) {
            try {
                $locked = $lock->block(8);
            } catch (\Illuminate\Contracts\Cache\LockTimeoutException) {
                Log::warning('WhatsApp session lock timeout — processing unlocked', ['phone' => $phone]);
            }
        }

        try {
            $ctx = $this->sessions->load($phone);
            if ($account->isLinked()) {
                $ctx->set('_user_id', $account->user_id);
            }

            $selection = $msg['interactive_id'] ?? null;

            // Ad-origin signal for this message; also remembered for the AI's
            // first-contact intro while the account remains fresh.
            $ad = $msg['ad_referral'] ?? null;
            if ($ad !== null && ! empty($ad['headline'])) {
                $ctx->set('_ad_headline', mb_substr((string) $ad['headline'], 0, 120));
            }

            try {
                $media = $msg['media'] ?? null;
                if (is_array($media) && ! empty($media['id'])) {
                    // Keep a local copy first — Meta's media id expires, so this
                    // is our only chance to make it viewable later. It also
                    // hands the bytes to the proof/AI paths so they don't each
                    // re-download the same file.
                    $media = $this->archive->capture($media, $phone, $inboundId);
                    // Any caption rides on the message, not the media node.
                    $tag = $this->handleMedia($account, $ctx, $media + ['caption' => $text]);
                } else {
                    $tag = $this->dispatch($ctx, $account, $text, $selection, $ad);
                }
            } catch (\Throwable $e) {
                Log::error('WhatsApp dispatch error', ['message' => $e->getMessage()]);
                $ctx->resetFlow();
                $this->responder->send($phone, "⚠️ Oops, something went wrong on my end. Tell me what you'd like to do and we'll try again — or type *menu* for options.", ['handled_by' => 'system', 'intent' => 'error']);
                $tag = ['handled_by' => 'system', 'intent' => 'error'];
            }

            $this->sessions->save($ctx);
            $this->messages->tagInbound($inboundId, array_merge(['flow' => $ctx->flow], $tag));
        } finally {
            if ($locked) {
                $lock->release();
            }
        }
    }

    private function handleVideoPick(SessionContext $ctx, string $text, ?string $selection): ?array
    {
        $picks = app(\App\Services\AdvertConceptPick::class);
        $phone = $ctx->phone;

        $bookingId = null;
        $concept = null;
        if ($selection !== null && preg_match('/^vpick:(\d+):(\d+)$/', $selection, $m)) {
            [$bookingId, $concept] = [(int) $m[1], (int) $m[2]];
        } elseif ($selection === null && preg_match('/^\s*concept\s*([1-3])\s*[.!]?\s*$/i', $text, $m)) {
            $open = $picks->openFor($phone);
            if ($open->count() === 1) {
                [$bookingId, $concept] = [(int) $open->first()->id, (int) $m[1]];
            }
        }

        if ($bookingId === null) {
            $picks->deliverHeld($phone);

            return null;
        }

        // Only the number the advert was booked from can choose for it.
        $booking = \App\Models\AdvertBooking::find($bookingId);
        if (! $booking || \App\Models\WhatsAppAccount::phoneKey((string) $booking->wa_phone) !== \App\Models\WhatsAppAccount::phoneKey($phone)) {
            $this->responder->send($phone, "I couldn't find that video choice on your account. Message us if you need a hand.", ['handled_by' => 'system', 'intent' => 'video_pick_invalid']);

            return ['handled_by' => 'system', 'intent' => 'video_pick_invalid'];
        }

        $res = $picks->pick($booking, $concept, 'whatsapp');
        $reply = $res['ok']
            ? "✅ Great choice! We'll make *{$res['title']}* for your advert. Our team produces it and runs it in your campaign. We'll keep you posted."
            : $res['message'];
        $this->responder->send($phone, $reply, ['handled_by' => 'system', 'intent' => $res['ok'] ? 'video_picked' : 'video_pick_refused']);

        return ['handled_by' => 'system', 'intent' => $res['ok'] ? 'video_picked' : 'video_pick_refused'];
    }

    public static function sessionLockKey(string $phone): string
    {
        return 'wa:sess-lock:'.$phone;
    }

    private function dispatch(SessionContext $ctx, WhatsAppAccount $account, string $text, ?string $selection, ?array $ad = null): array
    {
        $phone = $ctx->phone;

        // 0. Very first message from an unknown number. Greetings — and the
        //    generic canned texts click-to-WhatsApp ads produce ("Hi! Can I
        //    get more info about this?") — get a platform introduction and an
        //    invitation to say what they want. No signup gate: the account is
        //    auto-created silently the moment they take an action. Substantive
        //    first messages skip this — the AI handles them with a
        //    first-contact intro (see consultAi).
        if ($account->wasRecentlyCreated && ! $account->isLinked() && $selection === null) {
            $greetings = ['', 'hi', 'hello', 'hey', 'hie', 'menu', 'start', 'hesi', 'mhoro', 'makadii', 'sawubona', 'salibonani'];
            $fromAd = $ad !== null || $this->looksLikeAdCta($text);

            if (in_array(mb_strtolower($text), $greetings, true) || ($fromAd && ! $this->mentionsAProduct($text))) {
                // Let the AI speak first — it greets in THEIR language, can react
                // to the ad they clicked, and opens the sale in its own words
                // (the FIRST CONTACT block briefs it). One voice from message one.
                if ($this->consultAi($ctx, $account, $text, inFlow: false)) {
                    return ['handled_by' => 'ai', 'intent' => 'first_contact_intro'];
                }

                // Fallback ONLY when the AI is unavailable/over budget: a brand-new
                // contact must never be met with silence.
                // Profile names are free text and are often an email or a phone
                // number — greet by name only when it actually looks like one.
                $friendly = $account->firstName();
                $name = $friendly !== null ? " {$friendly}" : '';
                $site = \App\WhatsApp\AI\GeminiProvider::siteName();
                $intro = $fromAd
                    ? "👋 Hi{$name}, thanks for reaching out — you've found *{$site}*! 🎉"
                    : "👋 *Welcome to {$site}{$name}!* 🎉";

                // Lead with the outcome, then lower the barrier (free advice, any
                // of our languages), then a short scannable menu of what to do.
                $this->responder->send(
                    $phone,
                    $intro." We grow pages with *followers, likes and views*, and run *sponsored adverts* that bring you new customers.\n\n"
                    ."So — what would you like to do today?\n"
                    ."• *Grow your page* — e.g. *\"1000 Instagram followers\"*\n"
                    ."• *Advertise* to find new customers",
                    ['handled_by' => 'system', 'intent' => $fromAd ? 'first_contact_ad' : 'first_contact']
                );

                return ['handled_by' => 'system', 'intent' => 'first_contact_intro'];
            }
        }

        // 0b. Video concept choice (1-month adverts). A tap on Concept 1/2, or
        //     the same typed, records the pick. Any other message from someone
        //     whose choice was held back (24h window closed when it was ready)
        //     gets it now, then carries on as normal.
        if ($tag = $this->handleVideoPick($ctx, $text, $selection)) {
            return $tag;
        }

        // 1. Resume / restart buttons. Nothing offers these any more (see step
        // 3), but a customer can still tap one sitting in their chat history —
        // honouring it is friendlier than treating the tap as gibberish.
        if ($selection === 'wa_resume') {
            $res = $this->engine->resume($ctx);
            $this->emit($account, $ctx, $res);

            return ['handled_by' => 'command', 'intent' => 'resume'];
        }
        if ($selection === 'wa_restart') {
            $this->engine->cancel($ctx);
            $this->sendMenuFor($account, $ctx);

            return ['handled_by' => 'command', 'intent' => 'restart'];
        }

        // 2. Typed keyword. Conversation controls (menu/cancel/stop/help) act
        //    instantly — never via AI. Data shortcuts ("balance", "deposit",
        //    "hi", ...) give the AI first crack so the user gets a warm,
        //    contextual reply; the mapped command is the deterministic
        //    fallback when AI is off or over budget.
        if ($selection === null) {
            $cmd = $this->commands->match($text);
            $orderIdHint = null;

            // No exact keyword — try the same two intents phrased naturally.
            // Only outside an active flow: mid-flow, free text belongs to
            // whatever step is waiting (section 5 below), not to this shortcut.
            if ($cmd === null && ! $ctx->inFlow() && $text !== '') {
                $phrase = $this->commands->matchPhrase($text);
                if ($phrase !== null) {
                    $cmd = $phrase['command'];
                    $orderIdHint = $phrase['order_id'];
                }
            }

            if ($cmd !== null) {
                // Extracted up front (before the AI even runs) so the deterministic
                // flow has it either way: if the AI resolves this itself it can
                // still use it as a flow_data prefill, and if the AI is unavailable
                // the fallback below jumps straight to the named order instead of
                // asking again.
                if ($orderIdHint !== null) {
                    $ctx->set('_prefill_order_id', $orderIdHint);
                }

                if (! $this->commands->isControl($text)
                    && $this->consultAi($ctx, $account, $text, inFlow: $ctx->inFlow())
                ) {
                    return ['handled_by' => 'ai', 'intent' => $cmd, 'ai_used' => true];
                }

                $this->runCommand($cmd, $ctx, $account);

                return ['handled_by' => 'command', 'intent' => $cmd];
            }
        }

        // 3. Came back after the flow timed out → just answer them.
        //
        // This used to interrupt with "You have an unfinished action. Resume
        // where you left off?" and two buttons. Someone who reopens the chat to
        // ask a question does not want a menu about a half-finished step from
        // hours ago — they want an answer, and being handed admin instead reads
        // as the bot ignoring them. The stale flow is simply dropped, and the
        // message goes down the normal ladder to the AI, which can see their
        // orders and history and pick the thread back up naturally if that is
        // what they meant.
        if ($ctx->wasExpired && $ctx->inFlow() && $selection === null && $text !== '') {
            $ctx->resetFlow();
        }

        // 4a. Flow-internal selection (fs:<value>) — a tapped list row / button
        //     that belongs to the active flow. Feed the value to the flow as if
        //     the user had typed it. A stale tap (flow already ended) → menu.
        if ($selection !== null && str_starts_with($selection, 'fs:')) {
            if ($ctx->inFlow()) {
                $res = $this->engine->advance($ctx, substr($selection, 3));
                $this->emit($account, $ctx, $res);

                return ['handled_by' => 'flow', 'intent' => $selection];
            }

            // Tap on a button/list whose flow has ended (or a tap we couldn't
            // route). Never dump the menu — re-render if mid-flow, else nudge.
            $this->handleStuck($account, $ctx);

            return ['handled_by' => 'system', 'intent' => 'stale_selection'];
        }

        // 4b. Global navigation selection (menu tap, fl_* action). Only a KNOWN
        //     nav target cancels the active flow and navigates; an unknown or
        //     stale selection must NOT dump the main menu — re-render the step
        //     or nudge instead.
        if ($selection !== null) {
            $isNav = isset(MenuProvider::$actionFlow[$selection])
                || in_array($selection, ['menu', 'menu_home', 'guest_learn'], true);

            if (! $isNav) {
                // The id wasn't one of ours (some payloads deliver the button's
                // title as the id). Try to map it — by the raw value or its
                // title form — back to the option we sent before giving up.
                if ($tag = $this->routeMappedOption($ctx, $account, $selection, $text)) {
                    return $tag;
                }

                $this->handleStuck($account, $ctx);

                return ['handled_by' => 'system', 'intent' => 'unknown_selection'];
            }

            if ($ctx->inFlow()) {
                $this->engine->cancel($ctx);
            }
            $this->handleSelection($selection, $ctx, $account);

            return ['handled_by' => 'menu', 'intent' => $selection];
        }

        // 4c. Tap that arrived as its plain TITLE (no interactive id). Some
        //     WhatsApp payloads/clients deliver a button/list tap as the option
        //     label text instead of its id — which would otherwise fall through
        //     as stray free text, fail the flow, and bounce off the AI (slow +
        //     wrong). Map the title back to the id we sent and route it as a
        //     real tap so buttons always advance the flow.
        if ($selection === null && $text !== '') {
            if ($tag = $this->routeMappedOption($ctx, $account, $text)) {
                return $tag;
            }
        }

        // 5. Active flow consumes free text. When the flow doesn't understand
        //    the input, the AI brain gets first crack at it — it can answer,
        //    adjust the current flow's data, or switch to another flow. The
        //    flow's own error text is only sent when the AI can't help.
        //
        //    Registration is exempt: seen live — a customer typed "Ahh" instead
        //    of an email, the AI "rescued" it with an unrelated pitch about
        //    service pricing, never mentioned the email at all, and the actual
        //    "that's not a valid email" message only surfaced a turn later,
        //    reading as if it were about something else entirely. Nothing can
        //    be ordered or funded without an account, so a wrong AI tangent
        //    here costs more than anywhere else — always show the plain retry.
        //
        //    Also exempt: the deposit flow's awaiting_sender_name step. Seen
        //    live — a customer replied "#46" (an order number, not a name),
        //    that failed validation, the AI "rescued" it by answering about
        //    order #46 instead of re-asking, and the customer's NEXT message
        //    ("Ndikuda ma followers pliz" — not a name either) was what
        //    actually got captured and stored as the sender name an admin
        //    later matches against a real bank statement. Garbage here isn't
        //    just a bad reply, it corrupts money verification — same reasoning
        //    as registration, always show the plain retry.
        $exemptFromAiRescue = $ctx->flow === 'register'
            || ($ctx->flow === 'deposit' && $ctx->state === 'awaiting_sender_name');

        if ($ctx->inFlow() && $text !== '') {
            $res = $this->engine->advance($ctx, $text);

            if ($res->isRetry() && ! $exemptFromAiRescue
                && $this->consultAi($ctx, $account, $text, inFlow: true)
            ) {
                return ['handled_by' => 'ai', 'intent' => 'flow_rescue', 'ai_used' => true];
            }

            $this->emit($account, $ctx, $res);

            return ['handled_by' => 'flow'];
        }

        // 6. Free text → AI brain. Gemini always replies and may trigger a flow;
        //    the knowledge base is used only as grounding context inside it.
        if ($text !== '' && $this->consultAi($ctx, $account, $text, inFlow: false)) {
            return ['handled_by' => 'ai', 'intent' => 'ai', 'ai_used' => true];
        }

        // 7. AI unavailable / over budget / nothing matched → feedback, never
        //    the main menu (that only appears on an explicit *menu*).
        $this->handleStuck($account, $ctx);

        return ['handled_by' => 'menu', 'intent' => 'fallback'];
    }

    /** The canned texts Meta's click-to-WhatsApp ad CTAs pre-fill. */
    private function looksLikeAdCta(string $text): bool
    {
        $t = mb_strtolower(preg_replace('/[^a-z ]/i', '', $text));

        foreach (['interested', 'more info', 'tell me more', 'get more info', 'saw your ad', 'about this'] as $phrase) {
            if (str_contains($t, $phrase)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Has the assistant just said essentially the same thing again?
     *
     * Compared on a fingerprint (letters/digits only, first 80 chars) so cosmetic
     * differences — a changed emoji, the service name spelled out, "Sharp!"
     * prepended — still count as a repeat.
     */
    private function isRepeating(SessionContext $ctx, string $reply): bool
    {
        $words = $this->significantWords($reply);
        $previous = (array) $ctx->get('_last_reply_words', []);

        // Compared on MEANING, not wording. The model rarely repeats itself
        // verbatim — it rewords the same question ("which sounds better?" →
        // "which are you leaning towards?"), which reads to the customer as the
        // same question asked again. Overlapping vocabulary catches that.
        // 0.55 sits in a wide gap: measured against real transcripts, reworded
        // repeats score 0.64-0.82 while genuinely different replies score
        // 0.00-0.14. False positives are costly (a good conversation handed to
        // a human), so the threshold stays well clear of normal talk.
        $repeats = $this->overlap($words, $previous) >= 0.55
            ? (int) $ctx->get('_reply_repeats', 0) + 1
            : 0;

        $ctx->set('_last_reply_words', $words);
        $ctx->set('_reply_repeats', $repeats);

        // Deliberately slow to fire. Restating a point, or asking again after a
        // vague answer, is ordinary conversation — and treating it as a fault
        // hands people to a human who did not need one, which is worse than the
        // repetition. Four similar replies in a row is a genuine loop.
        return $repeats >= 3;
    }

    /** Content words only — the filler is identical in every message. */
    private function significantWords(string $reply): array
    {
        $stop = ['the', 'and', 'for', 'you', 'your', 'with', 'that', 'this', 'are', 'our', 'can', 'would', 'like',
            'what', 'which', 'want', 'weve', 'well', 'lets', 'let', 'know', 'one', 'first', 'start', 'shaa',
            'sharp', 'great', 'okay', 'here', 'there', 'have', 'help', 'more', 'they', 'them', 'its', 'from'];

        $normalized = mb_strtolower((string) preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', $reply));
        $words = array_filter(
            preg_split('/\s+/', $normalized) ?: [],
            fn ($w) => mb_strlen($w) > 2 && ! in_array($w, $stop, true)
        );

        return array_values(array_unique($words));
    }

    /**
     * Overlap coefficient — shared words over the SMALLER set. Deliberately not
     * Jaccard: a long pitch followed by a short restatement of the same question
     * scores low on Jaccard (the union balloons) even though the short one adds
     * nothing new, which is exactly the case we need to catch.
     */
    private function overlap(array $a, array $b): float
    {
        if ($a === [] || $b === []) {
            return 0.0;
        }

        return count(array_intersect($a, $b)) / max(1, min(count($a), count($b)));
    }

    /**
     * Escape a loop: hand the conversation to the deterministic order flow when
     * we know what they're buying, otherwise get a human in. Returns false when
     * neither is possible, so the caller just sends the reply as usual.
     */
    private function breakLoop(SessionContext $ctx, WhatsAppAccount $account, array $flowData): bool
    {
        // The flow is a confirmation step, never an interviewer — so we only
        // hand over when everything is already gathered and it can open
        // straight at the price. Anything less would put the customer through
        // the step-by-step questioning we're trying to spare them.
        $serviceId = $flowData['service_id'] ?? $ctx->get('order_service_id');
        $link = $flowData['link'] ?? $ctx->get('order_link');
        $quantity = $flowData['quantity'] ?? $ctx->get('order_quantity');

        if ($serviceId && $link && $quantity && ! $ctx->inFlow()) {
            Log::info('WhatsApp AI loop broken — jumping straight to confirmation', [
                'phone' => $ctx->phone, 'service_id' => $serviceId,
            ]);
            $ctx->set('_reply_repeats', 0);
            $ctx->set('_prefill_service_id', $serviceId);
            $ctx->set('_prefill_link', $link);
            $ctx->set('_prefill_quantity', $quantity);
            $this->startFlow('order', $ctx, $account);

            return true;
        }

        // Nothing to hand the flow. Tell the team, but DON'T silence the bot:
        // handing over stops the conversation dead, and if nobody is watching
        // the customer is left with nothing at all. A nudge reaches someone who
        // can step in, while the assistant carries on trying.
        if (! $ctx->get('_loop_nudged')) {
            $ctx->set('_loop_nudged', true);
            // The counter is NOT reset: a loop that carries on after a nudge
            // shouldn't get a fresh budget before anyone steps in.
            Log::info('WhatsApp AI repeating — nudging the team, bot continues', ['phone' => $ctx->phone]);
            \App\WhatsApp\AdminNudge::raise($ctx->phone, 'assistant is repeating itself — may need a person', 'loop');

            return false; // reply still goes out
        }

        // Nudged already and STILL going round: now it is worth interrupting.
        Log::warning('WhatsApp AI loop persists — escalating to a human', ['phone' => $ctx->phone]);
        $ctx->set('_reply_repeats', 0);
        if ($ctx->inFlow()) {
            $this->engine->cancel($ctx);
        }
        $this->accounts->startAgentHandoff($ctx->phone);
        $this->responder->send(
            $ctx->phone,
            "Sorry — I'm going in circles here. 🙏 Let me get a real person to help you; they'll reply right here shortly.",
            ['handled_by' => 'system', 'intent' => 'loop_handoff']
        );
        \App\Services\NotificationService::notifyAdmins(
            'admin_whatsapp_handoff',
            'WhatsApp chat stuck in a loop',
            "The assistant kept repeating itself to +{$ctx->phone} and has handed over.\n\n"
            .'💬 Reply to them directly: https://wa.me/'.preg_replace('/\D+/', '', $ctx->phone),
            ['wa_phone' => $ctx->phone]
        );

        return true;
    }

    /** Whether the text already names a platform/product — a real ask, not a canned CTA. */
    private function mentionsAProduct(string $text): bool
    {
        return (bool) preg_match(
            '/instagram|tiktok|youtube|facebook|twitter|telegram|whatsapp|spotify|follow|like|view|subscriber|comment|share/i',
            $text
        );
    }

    /**
     * Hand a message to the AI brain — ONE VOICE: the AI both decides and
     * speaks. When it triggers a flow, its reply is NOT sent separately; the
     * flow runs silently and the AI's draft is fused with the step's facts
     * into a single message (money steps stay verbatim). Answer-only turns
     * send just the answer — the AI steers back to any pending step itself.
     * Returns false when AI is unavailable/over budget so the caller can fall
     * back deterministically.
     */
    private function consultAi(SessionContext $ctx, WhatsAppAccount $account, string $text, bool $inFlow, array $media = []): bool
    {
        $authenticated = $account->isLinked();
        $history = (array) $ctx->get('_ai_history', []);
        $nudgeAllowed = $authenticated && \App\WhatsApp\ReferralNudge::allowed($ctx->phone);

        // Someone chasing an order gets an answer that is true NOW, not one
        // built from whatever the five-minute sync last wrote. Bounded, cached
        // and failure-tolerant — see LiveOrderStatus.
        if ($authenticated && $account->user && $this->liveOrders->isStatusQuestion($text)) {
            $this->liveOrders->refresh($account->user);
        }

        $r = $this->intent->resolve($text, $ctx->phone, [
            'user' => $authenticated ? $account->user : null,
            'authenticated' => $authenticated,
            'current_flow' => $ctx->flow,
            'current_state' => $ctx->state,
            'history' => $history,
            'referral_nudge_allowed' => $nudgeAllowed,
            // First-ever message (often straight off an ad): the model opens
            // with a one-line introduction of itself and the platform.
            'first_contact' => $account->wasRecentlyCreated && ! $authenticated,
            'ad_headline' => $ctx->get('_ad_headline'),
            // A known contact returning after a day+ away — open with a warm,
            // personalised welcome-back rather than a cold greeting.
            'returning_after_gap' => $account->returningAfterGap(24),
        ], $media);

        if (empty($r['handled'])) {
            return false;
        }

        $reply = (string) ($r['reply'] ?? '');
        $flow = $r['flow'] ?? null;
        $flowData = array_filter((array) ($r['flow_data'] ?? []), fn ($v) => $v !== null && $v !== '');

        // The model picked a branded image BY NAME (never by looking at pixels —
        // it can't). Pulled out of flow_data now so it never leaks into a flow's
        // '_prefill_*' context if the model also happens to set a flow this turn.
        $sendImage = $flowData['send_image'] ?? null;
        unset($flowData['send_image']);

        // Only a *different* flow or *new data* warrants a (re)start — the
        // model sometimes re-names the active flow for a plain side answer.
        $willStartFlow = $flow !== null && $flow !== 'handoff'
            && ($flow !== $ctx->flow || $flowData !== []);

        // Full decision, kept for offline accuracy analysis (ai-eval).
        $decision = [
            'flow' => $flow,
            'flow_data' => $r['flow_data'] ?? [],
            'prompt_version' => $r['prompt_version'] ?? null,
            'in_flow' => $inFlow ? $ctx->flow : null,
        ];

        if ($reply !== '') {
            // Keep short-term memory for follow-ups. Gemini's context window has
            // ample room for this — 18 exchanges is still a small fraction of it
            // — and a longer memory is what stops the model re-asking something
            // the customer answered a few turns back (a repeat cause of the
            // stuck-loop handoffs this bot used to trigger too eagerly).
            $history[] = ['user' => $text, 'model' => $reply];
            $ctx->set('_ai_history', array_slice($history, -18));
        }

        // STUCK-LOOP BREAKER. Asking the same thing over and over is how a sale
        // dies: a customer who has answered twice and is asked a third time
        // concludes the bot is broken and leaves. When the model repeats itself,
        // stop trusting it to get out on its own and switch to the deterministic
        // flow (which asks once, with an example, and validates the answer).
        if (! $willStartFlow && $reply !== '' && $this->isRepeating($ctx, $reply)) {
            $rescued = $this->breakLoop($ctx, $account, $flowData);
            if ($rescued) {
                return true;
            }
        }

        // Send the picked image ahead of the text reply — same ordering as a
        // flow step's own media. Skipped when a flow is about to start: the
        // flow (e.g. AdvertiseFlow) sends its own image for that moment, and
        // sending both would double up.
        if (! $willStartFlow && $sendImage && $sendImage !== 'none') {
            $path = \App\Models\AdvertBooking::imagePath((string) $sendImage);
            if ($path !== null && is_file(public_path($path))) {
                $this->responder->sendMedia($ctx->phone, 'image', asset($path), null, [
                    'handled_by' => 'ai', 'ai_used' => true, 'intent' => 'send_image',
                ]);
            }
        }

        // Standalone reply ONLY when no flow will speak — one voice, never two.
        if (! $willStartFlow && $reply !== '') {
            $this->responder->send($ctx->phone, $reply, [
                'handled_by' => 'ai', 'ai_used' => true, 'intent' => $flow ?? 'ai',
                'payload' => $decision,
            ]);
        }

        // The model spotted something a person should see — confusion, a
        // complaint, a wobble before spending money. Unlike handoff this does
        // NOT silence the bot: it keeps helping while the team gets a nudge.
        if (! empty($flowData['notify_admin'])) {
            \App\WhatsApp\AdminNudge::raise($ctx->phone, (string) $flowData['notify_admin'], 'ai');
        }

        // The model escalated to a human: pause the bot for this chat (same
        // window as the admin takeover button) and alert the team.
        if ($flow === 'handoff') {
            if ($ctx->inFlow()) {
                $this->engine->cancel($ctx);
            }
            $this->accounts->startAgentHandoff($ctx->phone);
            $digits = preg_replace('/\D+/', '', $ctx->phone);
            \App\Services\NotificationService::notifyAdmins(
                'admin_whatsapp_handoff',
                'WhatsApp chat needs a human',
                "The assistant handed +{$digits} over and has gone quiet — they are waiting on a person.\n\n"
                ."💬 Reply to them directly: https://wa.me/{$digits}",
                ['wa_phone' => $ctx->phone]
            );

            return true;
        }

        // Optional AI follow-up nudge — answer-only turns; a flow turn already
        // ends in the step's question, a nudge on top would be a second voice.
        // ...but never on top of a question. If the reply already asked them
        // something, a second message talks over the answer we just invited —
        // and because the model writes the nudge without knowing what the reply
        // ended up saying, it lands as a non-sequitur: someone who has just
        // said they cannot afford it gets "manual deposits earn a +5% bonus!".
        if (! $willStartFlow && ! empty($r['follow_up'])
            && ! \App\WhatsApp\AI\GeminiProvider::asksSomething($reply)
        ) {
            $this->responder->send($ctx->phone, (string) $r['follow_up'], ['handled_by' => 'ai', 'ai_used' => true, 'intent' => 'follow_up']);
        }

        // The model spent its one allowed referral mention — start the cooldown
        // so the program isn't plugged again for a while on any surface.
        if ($nudgeAllowed && $reply !== ''
            && (mb_stripos($reply.' '.($r['follow_up'] ?? ''), 'refer') !== false || mb_stripos($reply, 'invite') !== false)
        ) {
            \App\WhatsApp\ReferralNudge::mark($ctx->phone);
        }

        if ($willStartFlow) {
            // Switching away from an in-progress order (e.g. to deposit funds)
            // completes THAT flow when it's done, and FlowEngine::apply() ->
            // SessionContext::resetFlow() wipes every non-'_' context key on
            // any flow completion — order_service_id/order_quantity/order_link
            // included. Seen live: a customer confirmed her TikTok handle in
            // chat, then deposited, and the resumed order had no memory of any
            // of it — asked for the same link again from a blank slate. Stash
            // what's already known before it's lost, so the deposit-resume
            // path (OrderResumeService) has it once funds land.
            if ($ctx->flow === 'order' && $flow !== 'order' && $account->user_id
                && $ctx->has('order_service_id') && $ctx->has('order_quantity')
            ) {
                \App\WhatsApp\Order\OrderResumeService::stash(
                    (int) $account->user_id,
                    $ctx->phone,
                    (int) $ctx->get('order_service_id'),
                    (string) $ctx->get('order_link', ''),
                    (int) $ctx->get('order_quantity'),
                );
            }

            foreach ($flowData as $k => $v) {
                $ctx->set('_prefill_'.$k, $v);
            }
            $this->startFlow($flow, $ctx, $account, voiceDraft: $reply, decisionMeta: $decision, userText: $text);
        }
        // Answer-only mid-flow: the step is NOT re-blasted — the prompt makes
        // the AI steer back to the pending question in its own words, and the
        // flow state is untouched so their next input still lands on the step.

        return true;
    }

    private function runCommand(string $cmd, SessionContext $ctx, WhatsAppAccount $account): void
    {
        $phone = $ctx->phone;

        switch ($cmd) {
            case 'menu':
                $this->engine->cancel($ctx);
                $this->sendMenuFor($account, $ctx);

                return;
            case 'help':
                // The help text already lists every command — no menu on top.
                $this->responder->send($phone, $this->helpText());

                return;
            case 'back':
            case 'cancel':
                $wasInFlow = $ctx->inFlow();
                $this->engine->cancel($ctx);
                $this->responder->send($phone, $wasInFlow
                    ? "✖ Cancelled 👍 What would you like to do next? (or type *menu* for options)"
                    : "All good — what can I help you with? Type *menu* to see your options.");

                return;
            case 'stop':
                $this->accounts->setOptOut($phone, false);
                $this->responder->send($phone, "🔕 You've been unsubscribed. Send *menu* anytime to come back.");

                return;
        }

        // Auth entry-points and data shortcuts map to flows.
        $flowMap = [
            'register' => 'register', 'login' => 'link', 'link' => 'link', 'forgot' => 'forgot',
            'order' => 'order',
            'balance' => 'balance', 'orders' => 'my_orders', 'services' => 'browse',
            'support' => 'ticket', 'tickets' => 'tickets', 'deposit' => 'deposit',
            'track' => 'track', 'profile' => 'profile', 'history' => 'history',
            'search' => 'search', 'faq' => 'faq', 'settings' => 'settings',
            'ask_ai' => 'ask_ai', 'referral' => 'referral',
            'advertise' => 'advertise',
            'account_help' => 'account_help',
            'weblogin' => 'weblogin',
        ];
        $flowId = $flowMap[$cmd] ?? null;
        if ($flowId !== null) {
            $this->startFlow($flowId, $ctx, $account);

            return;
        }

        $this->handleStuck($account, $ctx);
    }

    /**
     * An inbound image/PDF — treat it as proof of payment for a pending manual
     * deposit (the in-chat version of the wallet's proof upload). If there's no
     * deposit waiting on proof, or the file isn't usable, guide them warmly.
     */
    private function handleMedia(WhatsAppAccount $account, SessionContext $ctx, array $media): array
    {
        $account->refresh();

        if (! $account->isLinked() || ! $account->user) {
            $this->responder->send($ctx->phone,
                "Thanks for the file! 📎 If you're sending proof of a deposit, reply *deposit* first, choose a *manual* method, pay, then send the screenshot here.",
                ['handled_by' => 'system', 'intent' => 'media_no_user']
            );

            return ['handled_by' => 'system', 'intent' => 'media_no_user'];
        }

        // Proof of payment comes first — money before conversation. intake()
        // only claims the file when a manual deposit is actually awaiting one.
        $res = $this->proof->intake($account->user, $media);

        // Nothing was waiting on proof → it's a normal message that happens to
        // be a photo or a voice note. Let the AI actually look/listen.
        if (empty($res['ok']) && ($res['reason'] ?? '') === 'no_pending') {
            $mediaFailure = $this->understandMedia($ctx, $account, $media);
            if ($mediaFailure === null) {
                return ['handled_by' => 'ai', 'intent' => 'media', 'ai_used' => true];
            }

            // The AI genuinely tried to look/listen and came back empty — that
            // is a different problem from "nothing was pending," and telling
            // the customer to go start a deposit is actively misleading here.
            if ($mediaFailure === 'ai_failed') {
                $kind = (string) ($media['kind'] ?? 'file');
                $message = $kind === 'audio'
                    ? "Hmm, I couldn't quite listen to that voice note 🎧 Could you try sending it again?"
                    : "Hmm, I couldn't quite see that image 📸 Could you try resending it?";
                $this->responder->send($ctx->phone, $message, ['handled_by' => 'system', 'intent' => 'media_ai_failed']);

                return ['handled_by' => 'system', 'intent' => 'media_ai_failed'];
            }
        }

        if (! empty($res['ok'])) {
            $tx = $res['transaction'];
            $cur = $account->user->currency ?? 'USD';
            $amount = number_format((float) abs($tx->amount), 2);
            $bonus = app(\App\Services\DepositService::class)->manualDepositBonusPercent();
            $bonusLine = $bonus > 0
                ? " You'll also get your *+".rtrim(rtrim(number_format($bonus, 2), '0'), '.').'% bonus* once it clears.'
                : '';

            $this->responder->send($ctx->phone,
                "✅ *Proof received!* Thanks — I've attached it to your *{$amount} {$cur}* deposit. Our team will verify and credit your wallet shortly.{$bonusLine} 🙌",
                ['handled_by' => 'system', 'intent' => 'proof_received']
            );

            return ['handled_by' => 'system', 'intent' => 'proof_received'];
        }

        $message = match ($res['reason'] ?? '') {
            'no_pending' => "Thanks for the file! 📎 I couldn't find a manual deposit waiting on proof. To top up, reply *deposit*, pick a *manual* method, pay, then send your screenshot here.",
            'bad_type' => "I can only read a *photo* or *PDF* of your payment. Please resend it as an image (JPG/PNG) or PDF. 📸",
            'too_large' => "That file's a bit large for me (max 5MB). Please send a smaller *photo* of your payment confirmation. 📸",
            default => "Hmm, I couldn't open that file 🤔 Please resend a clear *photo* of your payment confirmation right here, or upload it at ".url('/wallet').".",
        };

        $this->responder->send($ctx->phone, $message, ['handled_by' => 'system', 'intent' => 'proof_'.($res['reason'] ?? 'error')]);

        return ['handled_by' => 'system', 'intent' => 'proof_'.($res['reason'] ?? 'error')];
    }

    /**
     * Hand a photo / voice note to the AI so it answers what the media actually
     * contains.
     *
     * Returns null on success (the AI answered). On failure returns WHY, so the
     * caller can tell "we never even tried" (disabled/unsupported_type) apart
     * from "we tried and it didn't work" (download_failed/too_large/ai_failed)
     * — those two used to look identical to the customer and to the logs.
     */
    private function understandMedia(SessionContext $ctx, WhatsAppAccount $account, array $media): ?string
    {
        if (! config('services.whatsapp.media_ai', true)) {
            return 'disabled';
        }

        $mime = strtolower(trim(explode(';', (string) ($media['mime'] ?? ''))[0]));
        $kind = (string) ($media['kind'] ?? 'file');

        $imageOk = str_starts_with($mime, 'image/');
        // Audio is gated separately: WhatsApp voice notes are OGG/Opus and not
        // every deployment wants to pay for / rely on speech understanding.
        $audioOk = str_starts_with($mime, 'audio/') && config('services.whatsapp.audio_ai', true);

        if (! $imageOk && ! $audioOk) {
            return 'unsupported_type';
        }

        // The archive already fetched these bytes on the way in — reuse them
        // rather than paying for a second round-trip inside the webhook.
        $dl = isset($media['contents'])
            ? ['ok' => true, 'contents' => $media['contents'], 'mime' => $mime]
            : $this->gateway->downloadMedia((string) $media['id']);
        if (empty($dl['ok']) || ($dl['contents'] ?? '') === '') {
            Log::warning('WhatsApp media understanding: download failed', ['mime' => $mime, 'kind' => $kind]);

            return 'download_failed';
        }

        // Inline parts must stay well under the request cap.
        $maxBytes = (int) config('services.whatsapp.media_ai_max_bytes', 8 * 1024 * 1024);
        if (strlen((string) $dl['contents']) > $maxBytes) {
            Log::warning('WhatsApp media understanding: too large', ['mime' => $mime, 'bytes' => strlen((string) $dl['contents'])]);

            return 'too_large';
        }

        // Shrink photos before they become billable input. Gemini tiles images
        // at 768px, so a full-resolution phone photo costs several times what
        // the same picture costs at 1024px wide — and nothing we ask of an
        // image needs the difference. The archived copy keeps full quality.
        $contents = (string) $dl['contents'];
        if ($imageOk) {
            $contents = app(\App\WhatsApp\Messaging\MediaDownscaler::class)->shrink($contents, $mime);
        }

        $handled = $this->consultAi(
            $ctx,
            $account,
            trim((string) ($media['caption'] ?? '')),
            inFlow: $ctx->inFlow(),
            media: [[
                // A downscaled photo is always re-encoded as JPEG.
                'mime' => $imageOk && $contents !== (string) $dl['contents']
                    ? 'image/jpeg'
                    : (string) ($dl['mime'] ?: $mime),
                'data' => $contents,
                'kind' => $kind === 'audio' && ! empty($media['voice']) ? 'voice note' : $kind,
            ]],
        );

        if (! $handled) {
            Log::warning('WhatsApp media understanding: AI did not respond', ['mime' => $mime, 'kind' => $kind]);

            return 'ai_failed';
        }

        return null;
    }

    /**
     * Nothing actionable matched — but NEVER dump the main menu here (it appears
     * only on an explicit *menu*). If they're mid-flow, re-render the step so a
     * mis-registered tap or stray message doesn't derail them; otherwise a
     * short, warm nudge that invites them to say what they want.
     */
    private function handleStuck(WhatsAppAccount $account, SessionContext $ctx): void
    {
        if ($ctx->inFlow()) {
            $this->emit($account, $ctx, $this->engine->resume($ctx));

            return;
        }

        $this->responder->send(
            $ctx->phone,
            "I didn't quite catch that 🤔 Just tell me what you'd like — an *order*, a *deposit*, your *balance*, or ask me anything about growing your socials. Type *menu* to see all options.",
            ['handled_by' => 'system', 'intent' => 'stuck']
        );
    }

    private function handleSelection(string $selection, SessionContext $ctx, WhatsAppAccount $account): void
    {
        if ($selection === 'menu' || $selection === 'menu_home') {
            $this->sendMenuFor($account, $ctx);

            return;
        }
        if ($selection === 'guest_learn') {
            $this->responder->send($ctx->phone, $this->learnMoreText());

            return;
        }

        $flowId = MenuProvider::$actionFlow[$selection] ?? null;
        if ($flowId === null) {
            $this->handleStuck($account, $ctx);

            return;
        }

        $this->startFlow($flowId, $ctx, $account);
    }

    private function startFlow(string $flowId, SessionContext $ctx, WhatsAppAccount $account, ?string $voiceDraft = null, array $decisionMeta = [], string $userText = ''): void
    {
        $isGuestFlow = in_array($flowId, $this->guestFlows, true);

        if (! $isGuestFlow && ! $account->isLinked()) {
            // Silent auto-registration: create a real account in the background
            // ({phone}@auto-domain, random password, no questions) and proceed
            // straight into what they asked for — the conversation IS the
            // onboarding. They can attach a real email later via register/link.
            $auto = app(\App\WhatsApp\Auth\WhatsAppRegistrar::class)->autoRegister($ctx->phone, $account->display_name);

            if (! empty($auto['ok'])) {
                $account->refresh();
                $ctx->set('_user_id', $account->user_id);
            } else {
                // Couldn't auto-create (rare) → fall back to guided sign-up,
                // remembering the action so it resumes after registration.
                $ctx->set('_pending_flow', $flowId);
                $res = $this->engine->start($ctx, 'register');
                $this->emit($account, $ctx, $res, $voiceDraft, $decisionMeta, $userText);

                return;
            }
        }

        if (! $this->engine->canStart($flowId)) {
            $label = ucwords(str_replace('_', ' ', $flowId));
            $this->responder->send($ctx->phone, "🛠️ *{$label}* is coming in the next update. Type *menu* to go back.");

            return;
        }

        $res = $this->engine->start($ctx, $flowId);
        $this->emit($account, $ctx, $res, $voiceDraft, $decisionMeta, $userText);
    }

    /**
     * Money-critical steps whose wording must stay verbatim: confirmation
     * summaries (exact amounts) and OTP entry. Everything else may be voiced.
     */
    private function isMoneyStep(FlowResult $res, SessionContext $ctx): bool
    {
        if (in_array($ctx->state, ['confirm', 'ask_otp'], true)) {
            return true;
        }
        foreach ((array) ($res->buttons ?? []) as $button) {
            if (($button['id'] ?? '') === 'fs:yes') {
                return true;
            }
        }

        return false;
    }

    private function emit(WhatsAppAccount $account, SessionContext $ctx, FlowResult $res, ?string $voiceDraft = null, array $decisionMeta = [], string $userText = ''): void
    {
        $meta = ['flow' => $ctx->flow, 'handled_by' => 'flow'];
        $body = $res->reply;

        // ONE VOICE: this flow output is the consequence of an AI decision —
        // Simbah speaks it. Fuse the AI's draft with the step's facts into a
        // single message. Money steps and terminal results stay verbatim (the
        // factual card/summary IS the message); on any voice failure the
        // scripted text sends unchanged — never both.
        if ($voiceDraft !== null) {
            $meta = ['flow' => $ctx->flow, 'handled_by' => 'ai', 'ai_used' => true, 'payload' => $decisionMeta];

            if (! $res->isDone() && ! $this->isMoneyStep($res, $ctx) && $body !== null && $body !== '') {
                $voiced = $this->intent->voice($voiceDraft, (string) $body, $userText);
                if ($voiced !== null) {
                    $body = $voiced;
                }
            }
        }

        // Media rides ahead of the step's text as its own WhatsApp message —
        // an interactive list/buttons message can't carry inline media, so
        // this is never merged with the branches below, only sequenced before.
        if ($res->media !== null) {
            $this->responder->sendMedia(
                $ctx->phone,
                $res->media['kind'],
                $res->media['source'],
                $res->media['caption'] ?? null,
                $meta,
            );
        }

        if ($res->buttons !== null && $body !== null) {
            $this->responder->sendButtons($ctx->phone, $body, $res->buttons, $meta);
        } elseif ($res->list !== null) {
            $this->responder->sendMenu($ctx->phone, [
                'body' => (string) $body,
                'button' => $res->list['button'],
                'sections' => $res->list['sections'],
                'header' => $res->list['header'] ?? null,
                'footer' => $res->list['footer'] ?? null,
            ], $meta);
        } elseif ($body !== null && $body !== '') {
            $this->responder->send($ctx->phone, $body, $meta);
        }

        // Remember this step's tappable options (title → id). Some WhatsApp
        // payloads deliver a button/list tap as the option's plain TITLE with no
        // interactive id; the dispatcher uses this map to route such a tap back
        // to the flow instead of treating it as stray free text. See dispatch().
        $this->rememberOptions($ctx, $res);

        if (! $res->isDone()) {
            return; // still mid-flow, awaiting input
        }

        // If the user just authenticated, resume the action they originally
        // wanted (e.g. asked for "balance" as a guest → registered → balance).
        $pending = $ctx->get('_pending_flow');
        if ($pending !== null) {
            $ctx->forget('_pending_flow');
            $account->refresh();
            if ($account->isLinked()
                && ! in_array($pending, ['register', 'link', 'forgot'], true)
                && $this->engine->canStart($pending)
            ) {
                $ctx->set('_user_id', $account->user_id);
                $this->emit($account, $ctx, $this->engine->start($ctx, $pending));

                return;
            }
        }

        // A finished flow's closing message stands on its own — no menu chaser.
        // The menu appears when asked for ('menu' / a tap) and as the fallback
        // when the AI can't handle free text.
    }

    /**
     * Resolve a tap that didn't arrive as one of our option ids back to the
     * option we actually sent, and route it. Handles two malformed-payload
     * shapes: a tap delivered as the option's plain title (no id), and a tap
     * whose id is the title itself. Candidates are tried in order, each matched
     * against the remembered option map by raw value and by title form.
     * Returns the dispatch tag when routed, or null when nothing matched.
     */
    private function routeMappedOption(SessionContext $ctx, WhatsAppAccount $account, ?string ...$candidates): ?array
    {
        $map = (array) $ctx->get('_option_map', []);
        if ($map === []) {
            return null;
        }

        $mapped = null;
        foreach ($candidates as $candidate) {
            if ($candidate === null || $candidate === '') {
                continue;
            }
            $mapped = $map[$candidate] ?? $map[$this->optionKey($candidate)] ?? null;
            if ($mapped !== null) {
                break;
            }
        }

        if ($mapped === null) {
            return null;
        }

        if (str_starts_with($mapped, 'fs:') && $ctx->inFlow()) {
            $this->emit($account, $ctx, $this->engine->advance($ctx, substr($mapped, 3)));

            return ['handled_by' => 'flow', 'intent' => 'title_tap'];
        }

        if (isset(MenuProvider::$actionFlow[$mapped])
            || in_array($mapped, ['menu', 'menu_home', 'guest_learn'], true)
        ) {
            if ($ctx->inFlow()) {
                $this->engine->cancel($ctx);
            }
            $this->handleSelection($mapped, $ctx, $account);

            return ['handled_by' => 'menu', 'intent' => 'title_tap'];
        }

        return null;
    }

    /**
     * Stash the current step's tappable options as title → id, so a tap that
     * arrives as its plain title (no interactive id) can still be routed to the
     * flow. Cleared to nothing when a step has no options.
     */
    private function rememberOptions(SessionContext $ctx, FlowResult $res): void
    {
        $map = [];

        foreach ((array) ($res->buttons ?? []) as $b) {
            if (isset($b['title'], $b['id'])) {
                $map[$this->optionKey((string) $b['title'])] = (string) $b['id'];
            }
        }

        foreach ((array) ($res->list['sections'] ?? []) as $section) {
            foreach ((array) ($section['rows'] ?? []) as $row) {
                if (isset($row['title'], $row['id'])) {
                    $map[$this->optionKey((string) $row['title'])] = (string) $row['id'];
                }
            }
        }

        if ($map !== []) {
            $ctx->set('_option_map', $map);
        } else {
            $ctx->forget('_option_map');
        }
    }

    /**
     * Normalise a button/row title for matching: drop emojis and punctuation,
     * lower-case, collapse spaces. So "✅ Place order" and a typed "place order"
     * both key to "place order".
     */
    private function optionKey(string $title): string
    {
        $stripped = preg_replace('/[^\p{L}\p{N} ]+/u', ' ', $title) ?? $title;

        return trim((string) preg_replace('/\s+/u', ' ', mb_strtolower($stripped)));
    }

    private function sendMenuFor(WhatsAppAccount $account, SessionContext $ctx): void
    {
        $account->refresh();

        if ($account->isLinked()) {
            $user = $account->user;
            $balanceText = $user ? number_format((float) $user->balance, 2).' '.($user->currency ?? 'USD') : null;
            $this->responder->sendMenu($ctx->phone, $this->menus->mainMenu($account->display_name, $balanceText));
        } else {
            $this->responder->sendMenu($ctx->phone, $this->menus->guestMenu());
        }
    }

    private function helpText(): string
    {
        return "🤖 *How to use this assistant*\n\n"
            ."Tap a menu option, or type a command:\n"
            ."*menu* – main menu\n"
            ."*balance* – your wallet\n"
            ."*orders* – your orders\n"
            ."*track* – track an order\n"
            ."*services* – browse services\n"
            ."*history* – transactions\n"
            ."*cancel* – stop the current step\n\n"
            .'Type *menu* at any time.';
    }

    private function learnMoreText(): string
    {
        return "ℹ️ We provide social media marketing services — followers, likes, views and more, "
            ."delivered fast. Register or link your account to browse services, place orders and "
            .'track delivery right here on WhatsApp.';
    }
}

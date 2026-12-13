<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\AuditLog;
use App\Models\User;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppMessage;
use App\Services\NotificationService;
use App\WhatsApp\Messaging\MediaArchive;
use App\WhatsApp\Messaging\Responder;
use App\WhatsApp\Messaging\WhatsAppGateway;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Admin console for paid sponsored-advert bookings. These are fulfilled by a
 * human (the team builds the campaign), so this is where a booking moves from
 * 'pending_setup' to live and finished — and where it gets refunded if we
 * can't run it after all.
 */
class AdminAdvertController extends Controller
{
    /** Filter options. The last two are unpaid checkouts, hidden unless asked for. */
    public const STATUSES = ['pending_setup', 'active', 'completed', 'cancelled', 'awaiting_payment', 'payment_failed'];

    public function index(Request $request): Response
    {
        $query = AdvertBooking::query()->with([
            'user:id,name,email',
            'latestResult',
            // Current video concepts only; superseded drafts are history.
            'creatives' => fn ($q) => $q->where('status', '!=', 'superseded'),
        ]);

        if ($status = $request->query('status')) {
            $query->where('status', $status);
        } else {
            // Abandoned or failed checkouts aren't bookings; filter by status to see them.
            $query->paid();
        }

        if ($search = trim((string) $request->query('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('promoting', 'like', "%{$search}%")
                    ->orWhere('wa_phone', 'like', "%{$search}%")
                    ->orWhere('id', $search)
                    ->orWhereHas('user', fn ($u) => $u->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
            });
        }

        // The setup queue is worked oldest-first, so the next one to breach
        // the 2-day promise is always at the top.
        $status === 'pending_setup' ? $query->oldest() : $query->latest();

        $counts = AdvertBooking::selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');

        return Inertia::render('Admin/Adverts/Index', [
            'bookings' => $query->paginate(20)->withQueryString()
                ->through(fn (AdvertBooking $b) => $b->setAttribute('includes_video', $b->includesVideo())),
            'studioReady' => app(\App\Services\AI\GeminiClient::class)->isConfigured(),
            'filters' => $request->only(['status', 'search']),
            'statuses' => self::STATUSES,
            'slaHours' => AdvertBooking::SETUP_SLA_HOURS,
            'warnHours' => AdvertBooking::SETUP_WARN_HOURS,
            'stats' => [
                'pending_setup' => (int) ($counts['pending_setup'] ?? 0),
                'active' => (int) ($counts['active'] ?? 0),
                'completed' => (int) ($counts['completed'] ?? 0),
                'cancelled' => (int) ($counts['cancelled'] ?? 0),
                'setup_overdue' => AdvertBooking::where('status', 'pending_setup')
                    ->where('created_at', '<=', now()->subHours(AdvertBooking::SETUP_SLA_HOURS))->count(),
                'revenue' => (float) AdvertBooking::whereIn('status', ['pending_setup', 'active', 'completed'])->sum('total'),
            ],
        ]);
    }

    public function updateStatus(Request $request, AdvertBooking $advert): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['required', Rule::in(['pending_setup', 'active', 'completed'])],
            'notes' => ['nullable', 'string', 'max:2000'],
        ]);

        $old = $advert->status;
        $changes = ['status' => $data['status'], 'notes' => $data['notes'] ?? $advert->notes];
        // The campaign clock starts the first time it goes live, so the
        // customer's page can show "ends on …" and reports line up with it.
        if ($data['status'] === 'active' && $advert->started_at === null) {
            $changes['started_at'] = now();
            $changes['ends_at'] = now()->addDays(max(1, (int) $advert->days));
        }
        $advert->update($changes);

        AuditLog::log('advert.status_changed', Auth::id(), AdvertBooking::class, $advert->id,
            ['status' => $old], ['status' => $advert->status]);

        // Tell the customer when their campaign actually goes live / wraps up.
        $message = match ($data['status']) {
            'active' => "🚀 Your *{$advert->packageLabel()}* advert is now LIVE! It runs for {$advert->durationLabel()}. "
                ."We'll keep an eye on it — reply here any time with questions.",
            'completed' => "✅ Your *{$advert->packageLabel()}* advert campaign has finished. Thanks for advertising with us! "
                .'Reply *advertise* to run another one.',
            default => null,
        };

        if ($message !== null) {
            $this->messageCustomer($advert, $message);
        }

        return back()->with('success', "Advert #{$advert->id} marked {$data['status']}.");
    }

    /** Cancel a booking we can't run and put the money back in their wallet. */
    public function refund(AdvertBooking $advert): RedirectResponse
    {
        if ($advert->status === 'cancelled') {
            return back()->with('error', 'That booking is already cancelled.');
        }

        $amount = (float) $advert->total;

        DB::transaction(function () use ($advert, $amount): void {
            $locked = AdvertBooking::lockForUpdate()->find($advert->id);
            if (! $locked || $locked->status === 'cancelled') {
                return;
            }

            $user = User::lockForUpdate()->find($locked->user_id);
            if ($user) {
                $user->creditBalance($amount, 'refund', "Refund: advert booking #{$locked->id}", 'refund');
            }

            $locked->update(['status' => 'cancelled']);
        });

        AuditLog::log('advert.refunded', Auth::id(), AdvertBooking::class, $advert->id, null, ['amount' => $amount]);

        NotificationService::notify(
            (int) $advert->user_id,
            'order_refunded',
            'Advert booking refunded',
            "Your advert booking #{$advert->id} was cancelled and {$amount} was returned to your wallet.",
            ['advert_booking_id' => $advert->id, 'refund_amount' => $amount],
        );

        $this->messageCustomer($advert, "We've cancelled your *{$advert->packageLabel()}* advert booking and returned "
            .'*'.number_format($amount, 2).'* to your wallet. Sorry about that — reply here if you\'d like to try something else. 🙏');

        return back()->with('success', "Advert #{$advert->id} cancelled and refunded.");
    }

    /**
     * Record a results snapshot (mid-campaign update or final report), and
     * optionally send the customer the numbers on WhatsApp and in-app.
     */
    public function recordResults(Request $request, AdvertBooking $advert): RedirectResponse
    {
        if ($advert->status === 'cancelled') {
            return back()->with('error', 'That booking was cancelled.');
        }

        $data = $request->validate([
            'reach' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'impressions' => ['nullable', 'integer', 'min:0', 'max:1000000000'],
            'clicks' => ['nullable', 'integer', 'min:0', 'max:100000000'],
            'messages' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'spend' => ['nullable', 'numeric', 'min:0', 'max:100000'],
            'notes' => ['nullable', 'string', 'max:1000'],
            'notify' => ['boolean'],
        ]);

        $metrics = array_intersect_key($data, array_flip(['reach', 'impressions', 'clicks', 'messages']));
        if (! array_filter($metrics, fn ($v) => $v !== null)) {
            return back()->withErrors(['reach' => 'Enter at least one number (reach, impressions, clicks or messages).']);
        }

        $result = $advert->results()->create($metrics + [
            'spend' => $data['spend'] ?? null,
            'notes' => $data['notes'] ?? null,
            'source' => 'manual',
            'recorded_by' => Auth::id(),
            'captured_at' => now(),
        ]);

        AuditLog::log('advert.results_recorded', Auth::id(), AdvertBooking::class, $advert->id, null, $metrics + ['spend' => $result->spend]);

        if ($request->boolean('notify')) {
            $headline = $advert->status === 'completed' ? 'Your advert results' : 'Your advert so far';
            $body = "📊 *{$headline}* ({$advert->packageLabel()})\n{$result->summaryLine()}"
                .($result->notes ? "\n\n{$result->notes}" : '')
                ."\n\nSee the full report in your dashboard under *Advertise*.";

            $this->messageCustomer($advert, $body);
            NotificationService::notify(
                (int) $advert->user_id,
                'advert_results',
                $headline,
                $result->summaryLine(),
                ['advert_booking_id' => $advert->id],
            );
        }

        return back()->with('success', "Results saved for advert #{$advert->id}.");
    }

    /** Send the customer a WhatsApp note about their booking. */
    public function message(Request $request, AdvertBooking $advert): RedirectResponse
    {
        $data = $request->validate(['message' => ['required', 'string', 'max:2000']]);

        return $this->messageCustomer($advert, $data['message'])
            ? back()->with('success', 'Message sent.')
            : back()->with('error', 'Could not send the message — check the WhatsApp connection.');
    }

    /**
     * Send the customer a picture or their finished advert video.
     *
     * The file goes to Meta first (an uploaded media id, rather than a public
     * link) so this works regardless of whether storage is reachable from the
     * internet. Media is a FREE-FORM message, so it only lands inside the
     * 24-hour service window — we check up front rather than report a success
     * the customer never sees.
     */
    public function media(Request $request, AdvertBooking $advert): RedirectResponse
    {
        $data = $request->validate([
            // Meta caps video at 16 MB and images at 5 MB; max: is in kilobytes.
            'file' => ['required', 'file', 'mimetypes:image/jpeg,image/png,video/mp4,video/3gpp', 'max:16384'],
            'caption' => ['nullable', 'string', 'max:1024'],
        ]);

        $phone = (string) $advert->wa_phone;
        if ($phone === '') {
            return back()->with('error', 'This booking has no WhatsApp number.');
        }

        if (! WhatsAppAccount::serviceWindowOpen($phone)) {
            return back()->with('error', 'The 24-hour reply window has closed — ask the customer to send a message first, then resend.');
        }

        $file = $request->file('file');
        $mime = (string) $file->getMimeType();
        $kind = str_starts_with($mime, 'video/') ? 'video' : 'image';
        $contents = (string) file_get_contents($file->getRealPath());

        // Keep our own copy so the conversation view can replay what we sent.
        $localUrl = app(MediaArchive::class)->keepOutbound($contents, $mime, $phone);

        $upload = app(WhatsAppGateway::class)->uploadMedia(
            $contents,
            $mime,
            $file->getClientOriginalName() ?: 'advert',
            $kind,
        );
        if (empty($upload['ok'])) {
            return back()->with('error', 'WhatsApp upload failed: '.($upload['error'] ?? $upload['reason'] ?? 'unknown'));
        }

        $sent = app(Responder::class)->sendMedia(
            $phone,
            $kind,
            (string) $upload['media_id'],
            $data['caption'] ?? null,
            ['handled_by' => 'agent', 'intent' => 'advert_media', 'media_url' => $localUrl, 'media_mime' => $mime],
        );

        if (! $sent) {
            return back()->with('error', 'Could not send the '.$kind.' — check the WhatsApp connection.');
        }

        AuditLog::log('advert.media_sent', Auth::id(), AdvertBooking::class, $advert->id, [], ['kind' => $kind]);

        return back()->with('success', ucfirst($kind).' sent to the customer.');
    }

    private function messageCustomer(AdvertBooking $advert, string $body): bool
    {
        $phone = (string) $advert->wa_phone;
        if ($phone === '') {
            return false;
        }

        $res = app(WhatsAppGateway::class)->sendText($phone, $body);
        if (empty($res['ok'])) {
            return false;
        }

        WhatsAppMessage::create([
            'wa_phone' => $phone,
            'direction' => 'out',
            'wa_message_id' => $res['message_id'] ?? null,
            'msg_type' => 'text',
            'body' => $body,
            'handled_by' => 'agent',
            'intent' => 'advert_update',
        ]);

        return true;
    }
}

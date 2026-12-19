<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\AdvertCreative;
use App\Services\AdvertStudio;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;

/**
 * Admin side of the AI video studio: ask Gemini for a draft, edit and
 * approve it for Claude, watch what Claude submitted and accept it or send
 * it back. The video never leaves the private disk from here.
 */
class AdminAdvertStudioController extends Controller
{
    public function __construct(private readonly AdvertStudio $studio) {}

    public function draft(Request $request, AdvertBooking $advert): RedirectResponse
    {
        $data = $request->validate(['guidance' => ['nullable', 'string', 'max:2000']]);

        $error = $this->studio->requestDraft($advert, $data['guidance'] ?? null, Auth::id());

        return $error
            ? back()->with('error', $error)
            : back()->with('success', "Gemini is drafting the video for advert #{$advert->id}. Refresh in a minute.");
    }

    public function approve(Request $request, AdvertCreative $creative): RedirectResponse
    {
        $data = $request->validate([
            'script' => ['required', 'array'],
            'script.title' => ['nullable', 'string', 'max:120'],
            'script.hook' => ['nullable', 'string', 'max:300'],
            'script.narration' => ['required', 'string', 'max:2000'],
            'script.voice_direction' => ['nullable', 'string', 'max:400'],
            'script.music_direction' => ['nullable', 'string', 'max:300'],
            'script.call_to_action' => ['nullable', 'string', 'max:200'],
            'script.duration_seconds' => ['nullable', 'integer', 'min:10', 'max:60'],
            'script.shots' => ['required', 'array', 'min:1', 'max:12'],
            'script.shots.*.seconds' => ['nullable', 'integer', 'min:1', 'max:15'],
            'script.shots.*.visual' => ['required', 'string', 'max:800'],
            'script.shots.*.narration' => ['nullable', 'string', 'max:400'],
            'script.shots.*.on_screen_text' => ['nullable', 'string', 'max:120'],
        ]);

        $error = $this->studio->approve($creative, $data['script'], (int) Auth::id());

        return $error
            ? back()->with('error', $error)
            : back()->with('success', $creative->fresh()->status === 'awaiting_pick'
                ? "Concept {$creative->concept} approved. Once every concept is approved, the customer picks one."
                : "Concept {$creative->concept} approved. Ask Claude to check ZimboSocials Studio for work.");
    }

    /**
     * The team chooses for the customer (they asked us to, or never answered).
     * Same rules as the customer's own pick, minus the open-window check.
     */
    public function pick(AdvertCreative $creative): RedirectResponse
    {
        $res = app(\App\Services\AdvertConceptPick::class)->pick($creative->booking, (int) $creative->concept, 'team', (int) Auth::id());

        return $res['ok']
            ? back()->with('success', "Concept {$creative->concept} chosen for advert #{$creative->advert_booking_id}. Ask Claude to check ZimboSocials Studio for work.")
            : back()->with('error', $res['message']);
    }

    public function review(Request $request, AdvertCreative $creative): RedirectResponse
    {
        $data = $request->validate([
            'decision' => ['required', 'in:accept,changes'],
            'notes' => ['nullable', 'string', 'max:4000'],
        ]);

        $error = $this->studio->review($creative, $data['decision'], $data['notes'] ?? null, (int) Auth::id());

        return $error
            ? back()->with('error', $error)
            : back()->with('success', $data['decision'] === 'accept'
                ? 'Video accepted.'
                : 'Sent back to Claude with your notes.');
    }

    public function upload(Request $request, AdvertCreative $creative): RedirectResponse
    {
        $max = max(1, (int) config('adverts.studio.max_video_mb', 200)) * 1024;
        $request->validate([
            // The bytes are checked for an MP4/MOV/WebM signature when stored.
            'file' => ['required', 'file', "max:{$max}"],
        ]);

        $error = $this->studio->submitUpload($creative, $request->file('file'), (int) Auth::id());

        return $error
            ? back()->with('error', $error)
            : back()->with('success', 'Video uploaded. It is now in review.');
    }

    /** Stream the private video to an admin (range requests on the local disk, so it can seek). */
    public function video(AdvertCreative $creative): Response
    {
        $disk = Storage::disk($this->studio->disk());
        abort_unless($creative->hasVideo() && $disk->exists($creative->video_path), 404);

        $headers = [
            'Content-Type' => $creative->video_mime ?: 'video/mp4',
            'Cache-Control' => 'private, no-store',
            'X-Content-Type-Options' => 'nosniff',
        ];

        return config("filesystems.disks.{$this->studio->disk()}.driver") === 'local'
            ? response()->file($disk->path($creative->video_path), $headers)
            : $disk->response($creative->video_path, null, $headers);
    }
}

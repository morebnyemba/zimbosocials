<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One concept of an advert's AI video, at one version.
 *
 * drafting → draft_ready (or draft_failed) → approved → in_production
 *   → in_review → accepted, or → changes_requested → in_production again.
 * 'blocked' is Claude reporting it can't make it; 'superseded' is an older
 * version replaced by a regenerated draft.
 *
 * Plans with several concepts (1 month) add a customer choice: an approved
 * draft waits as 'awaiting_pick' until the customer (or the team) picks one.
 * The pick becomes 'approved' and goes to production; the rest become
 * 'not_chosen', so only one video is ever produced.
 */
class AdvertCreative extends Model
{
    public const STATUSES = [
        'drafting', 'draft_ready', 'draft_failed', 'approved', 'in_production',
        'in_review', 'changes_requested', 'accepted', 'blocked', 'superseded',
        'awaiting_pick', 'not_chosen',
    ];

    /** Waiting for Claude to pick up (or pick up again). */
    public const OPEN_FOR_PRODUCTION = ['approved', 'changes_requested'];

    /** Still in play: a new draft must not silently replace these. */
    public const LOCKED = ['in_production', 'in_review', 'accepted'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return [
            'script' => 'array',
            'approved_at' => 'datetime',
            'claimed_at' => 'datetime',
            'submitted_at' => 'datetime',
            'reviewed_at' => 'datetime',
            'credits_used' => 'integer',
            'video_bytes' => 'integer',
            'concept' => 'integer',
            'version' => 'integer',
        ];
    }

    public function booking(): BelongsTo
    {
        return $this->belongsTo(AdvertBooking::class, 'advert_booking_id');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approved_by');
    }

    public function claimer(): BelongsTo
    {
        return $this->belongsTo(User::class, 'claimed_by');
    }

    /** How many concepts this booking's package promises (month1 = a pick of 2). */
    public static function conceptsFor(AdvertBooking $booking): int
    {
        $def = AdvertBooking::definition((string) $booking->package) ?? [];

        return max(1, min(3, (int) ($def['video_concepts'] ?? 1)));
    }

    /** A claim nobody followed through on reopens after the TTL. */
    public function claimIsStale(): bool
    {
        return $this->status === 'in_production'
            && $this->claimed_at !== null
            && $this->claimed_at->lte(now()->subHours(max(1, (int) config('adverts.studio.claim_ttl_hours', 6))));
    }

    /** This booking's customer chooses between concepts before production. */
    public static function needsPick(AdvertBooking $booking): bool
    {
        return self::conceptsFor($booking) > 1;
    }

    public function hasVideo(): bool
    {
        return filled($this->video_path);
    }
}

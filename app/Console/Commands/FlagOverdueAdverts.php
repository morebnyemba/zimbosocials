<?php

namespace App\Console\Commands;

use App\Models\AdvertBooking;
use App\Services\NotificationService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;

/**
 * Enforces the public promise that an advert goes live within 2 days of
 * payment. The site FAQ makes that promise; nothing else watches it, so a
 * booking could sit in 'pending_setup' unnoticed. This command alerts admins
 * once per booking when it nears the deadline and again when it passes it.
 *
 * The clock starts at booking creation (bookings are pay-first), which is
 * stricter than "content received", deliberately: an internal alarm should
 * fire early, not late.
 *
 * Usage:    php artisan adverts:flag-overdue
 * Schedule: hourly (see routes/console.php)
 */
class FlagOverdueAdverts extends Command
{
    protected $signature = 'adverts:flag-overdue';

    protected $description = 'Alert admins about paid adverts approaching or past the 2-day go-live promise';

    public function handle(): int
    {
        $warn = $this->stage('warning', AdvertBooking::SETUP_WARN_HOURS);
        $late = $this->stage('overdue', AdvertBooking::SETUP_SLA_HOURS);

        $this->info("Adverts flagged: {$warn} due soon, {$late} overdue.");

        return self::SUCCESS;
    }

    /** Alert once per booking per stage; returns how many were newly flagged. */
    private function stage(string $stage, int $hours): int
    {
        $bookings = AdvertBooking::with('user:id,name')
            ->where('status', 'pending_setup')
            ->where('created_at', '<=', now()->subHours($hours))
            ->orderBy('created_at')
            ->get()
            ->filter(fn (AdvertBooking $b) => Cache::add("advert:sla:{$stage}:{$b->id}", true, now()->addDays(30)));

        if ($bookings->isEmpty()) {
            return 0;
        }

        $lines = $bookings->take(10)->map(fn (AdvertBooking $b) => "#{$b->id} ".($b->user?->name ?? $b->wa_phone ?? 'unknown')
            ." (paid {$b->created_at->diffForHumans()})"
        )->implode('; ');

        [$title, $lead] = $stage === 'overdue'
            ? ["{$bookings->count()} advert(s) past the 2-day promise", 'These paid adverts are still not live after 2 days']
            : ["{$bookings->count()} advert(s) due live within 12 hours", 'These paid adverts must go live in the next 12 hours to keep the 2-day promise'];

        NotificationService::notifyAdmins(
            'admin_advert_overdue',
            $title,
            "{$lead}: {$lines}. Set them up and mark them live, or message the customer with a reason. Reply OK to keep these alerts coming.",
            ['advert_booking_ids' => $bookings->pluck('id')->values()->all(), 'stage' => $stage],
        );

        return $bookings->count();
    }
}

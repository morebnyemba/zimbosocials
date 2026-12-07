<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Heartbeat: proves the host's cron is actually invoking `schedule:run`.
// Every scheduled behaviour (order status sync, notifications queue,
// leaderboard close, cleanups) silently dies when that cron entry is missing —
// the admin dashboard watches this timestamp and warns loudly when it goes
// stale. See AGENTS.md "Set up a cron job" for the required crontab line.
Schedule::call(function (): void {
    Cache::put('scheduler:heartbeat_at', now()->toIso8601String(), now()->addWeek());
})->everyMinute()->name('scheduler-heartbeat');

Schedule::command('upstream:sync-orders')->everyFiveMinutes()->withoutOverlapping();
Schedule::command('upstream:sync-services')->dailyAt('02:00')->withoutOverlapping();

// Queued jobs are NOT processed from here any more. On the VPS the `queue`
// and `queue-whatsapp` containers (docker-compose.yml) are long-running
// workers. The old cron-driven `queue:work --stop-when-empty` was the cPanel
// substitute for that; left in place it started a second, short-lived worker
// every minute that competed with the real ones and could tie up the
// scheduler for 50s during a broadcast. Set QUEUE_VIA_SCHEDULER=true only on a
// host with no long-running worker.
if (config('queue.via_scheduler')) {
    Schedule::command('queue:work --queue=whatsapp,notifications,default --stop-when-empty --max-time=50 --tries=3')->everyMinute()->withoutOverlapping();
}

// Actively poll recently-started Paynow deposits so their status
// auto-updates (credit/reject) — WhatsApp express payments have no other
// poller, so without this an EcoCash failure would sit pending for hours.
Schedule::command('transactions:poll-gateway')->everyMinute()->withoutOverlapping();

// Expire stale pending deposits older than 24 hours (final-polls Paynow
// first; skips proof-submitted deposits; never touches withdrawals)
Schedule::command('transactions:cleanup-stale --hours=24')->hourly()->withoutOverlapping();

// Close contracts past their deadline and refund unused-slot escrow
Schedule::command('contracts:close-expired')->dailyAt('01:00')->withoutOverlapping();

// Safety net: verify every wallet balance against the transaction ledger
Schedule::command('wallet:reconcile')->dailyAt('03:00')->withoutOverlapping();

// Queue-independent safety net: re-dispatch stuck PENDING orders, else
// cancel + refund past the deadline — so nothing stays pending forever even
// if the queue worker stops.
Schedule::command('orders:recover-pending')->everyFiveMinutes()->withoutOverlapping();

// Paid adverts must go live within 2 days (public FAQ promise): warn the
// team at 36h, alert again at 48h. Once per booking per stage.
Schedule::command('adverts:flag-overdue')->hourly()->withoutOverlapping();

// Flag active orders with no status movement for 5+ days
Schedule::command('orders:flag-stuck')->dailyAt('08:00')->withoutOverlapping();

// Drop-off recovery: remind people who saved an order but never topped up.
//
// The mid-flow "Still there?" nudge was removed. It fired off a stale
// last_activity, so it interrupted customers who were mid-conversation — an
// unprompted "we were setting something up" while someone is actively typing
// reads as noise, not help. Anyone who genuinely goes quiet is picked up by
// whatsapp:flag-idle-leads, which tells a HUMAN rather than messaging the
// customer again.
Schedule::command('whatsapp:remind-saved-orders')->hourly()->withoutOverlapping();

// A new contact who messaged once off an advert and went quiet is the most
// expensive lead we have — the ad is already paid for. Tell the team while
// following up is still natural.
Schedule::command('whatsapp:flag-idle-leads')->everyTenMinutes()->withoutOverlapping();

// An already-engaged, linked customer who goes quiet gets three AI-composed
// check-ins (2h/12h/23h since their last message) before Meta's 24h free-form
// window closes — distinct from the lead-flagging above, which is for brand
// new contacts and alerts a human instead of messaging them again.
Schedule::command('whatsapp:nudge-idle-customers')->everyFifteenMinutes()->withoutOverlapping();

// One rolled-up admin summary a day, in place of a per-event WhatsApp ping for
// every sign-up and order (that volume of near-identical utility messages to
// our own number reads as spam to WhatsApp).
Schedule::command('whatsapp:admin-digest')->dailyAt('18:00')->withoutOverlapping();

// Nightly database dump to storage/app/backups (keeps the last 14)
Schedule::command('db:backup')->dailyAt('03:30')->withoutOverlapping();

// Prune completed queue jobs older than 48 hours
Schedule::command('queue:prune-batches --hours=48')->daily();

// Close previous month's leaderboard on the 1st at 00:05 and notify winners
Schedule::command('leaderboard:close-month --notify')->monthlyOn(1, '00:05')->withoutOverlapping();

// Warn referrers before their ongoing-commission window lapses
Schedule::command('referral:warn-commission-expiry')->dailyAt('09:00')->withoutOverlapping();

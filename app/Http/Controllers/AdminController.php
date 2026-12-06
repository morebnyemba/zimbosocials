<?php

namespace App\Http\Controllers;

use App\Models\AdvertBooking;
use App\Models\AiUsage;
use App\Models\BusinessContract;
use App\Models\ContractProofSubmission;
use App\Models\CourseEnrollment;
use App\Models\Order;
use App\Models\Service;
use App\Models\Ticket;
use App\Models\Transaction;
use App\Models\User;
use App\Services\AI\AnalyticsSummarizer;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;
use Inertia\Response;

class AdminController extends Controller
{
    public function index(): Response
    {
        // Cache admin dashboard stats for 60 seconds to avoid query storm on refresh
        $stats = Cache::remember('admin:dashboard_stats:v2', 60, function () {
            // User counts — 1 query instead of 4
            $userCounts = User::selectRaw("
                COUNT(*)                                                             AS total,
                SUM(CASE WHEN is_active = 1 THEN 1 ELSE 0 END)                      AS active,
                SUM(CASE WHEN role IN ('marketer','reseller') THEN 1 ELSE 0 END)     AS marketers,
                SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END)                     AS admins,
                SUM(CASE WHEN role IN ('marketer','reseller') AND marketer_status = 'pending' THEN 1 ELSE 0 END) AS pending_marketers
            ")->first();

            // Order counts + revenue — 1 query instead of 5
            // Refunded and cancelled orders are money that went BACK to the
            // customer — counting their charge as revenue overstates the
            // business, and did so on every figure here.
            $earning = Order::earningSql();
            $orderStats = Order::selectRaw("
                COUNT(*)                                                                            AS total,
                SUM(CASE WHEN status IN ('pending','processing','in_progress') THEN 1 ELSE 0 END)   AS active,
                SUM(CASE WHEN {$earning} THEN charge ELSE 0 END)                                    AS revenue,
                SUM(CASE WHEN created_at >= ? AND {$earning} THEN charge ELSE 0 END)                AS today_revenue,
                SUM(CASE WHEN created_at >= ? AND {$earning} THEN charge ELSE 0 END)                AS month_revenue
            ", [now()->startOfDay(), now()->startOfMonth()])->first();

            // Transaction pending counts — 1 query instead of 2
            $txPending = Transaction::where('status', 'pending')
                ->selectRaw("
                    SUM(CASE WHEN type = 'deposit' THEN 1 ELSE 0 END)    AS pending_deposits,
                    SUM(CASE WHEN type = 'withdrawal' THEN 1 ELSE 0 END) AS pending_withdrawals
                ")
                ->first();

            return [
                'users' => (int) ($userCounts->total ?? 0),
                'active_users' => (int) ($userCounts->active ?? 0),
                'marketers' => (int) ($userCounts->marketers ?? 0),
                'admins' => (int) ($userCounts->admins ?? 0),
                'pending_marketers' => (int) ($userCounts->pending_marketers ?? 0),
                'services' => Service::active()->count(),
                'orders' => (int) ($orderStats->total ?? 0),
                'active_orders' => (int) ($orderStats->active ?? 0),
                'open_tickets' => Ticket::whereIn('status', ['open', 'pending'])->count(),
                'revenue' => (float) ($orderStats->revenue ?? 0),
                'today_revenue' => (float) ($orderStats->today_revenue ?? 0),
                'month_revenue' => (float) ($orderStats->month_revenue ?? 0),
                'pending_deposits' => (int) ($txPending->pending_deposits ?? 0),
                'pending_withdrawals' => (int) ($txPending->pending_withdrawals ?? 0),
                'total_contracts' => BusinessContract::count(),
                // Adverts and courses are the lead products; order revenue
                // alone understates the month.
                'pending_adverts' => AdvertBooking::where('status', 'pending_setup')->count(),
                'live_adverts' => AdvertBooking::where('status', 'active')->count(),
                'advert_month_revenue' => (float) AdvertBooking::whereIn('status', ['pending_setup', 'active', 'completed'])
                    ->where('created_at', '>=', now()->startOfMonth())->sum('total'),
                'course_month_revenue' => (float) CourseEnrollment::where('created_at', '>=', now()->startOfMonth())->sum('price_paid'),
                'course_month_enrollments' => CourseEnrollment::where('created_at', '>=', now()->startOfMonth())->count(),
            ];
        });

        // AI spend. Kept out of the cached block above so it stays live while
        // you're watching it — the whole point is noticing a jump on the day it
        // happens rather than on the bill.
        $aiRows = AiUsage::whereDate('day', '>=', now()->startOfMonth())->get();
        // Compared as dates, not strings: `day` is cast to a Carbon instance,
        // so matching it against a 'Y-m-d' string quietly finds nothing.
        $aiToday = $aiRows->filter(fn (AiUsage $r) => $r->day?->isToday());

        $stats['ai'] = [
            'today_cost' => round($aiToday->sum(fn (AiUsage $r) => $r->cost()), 2),
            'month_cost' => round($aiRows->sum(fn (AiUsage $r) => $r->cost()), 2),
            'today_requests' => (int) $aiToday->sum('requests'),
            'month_requests' => (int) $aiRows->sum('requests'),
            // What share of prompt tokens came from cache. A number near zero
            // means the system prompt is being re-billed in full every message.
            'cache_hit_percent' => $aiRows->sum('prompt_tokens') > 0
                ? (int) round($aiRows->sum('cached_tokens') / $aiRows->sum('prompt_tokens') * 100)
                : 0,
        ];

        $recent_orders = Order::with(['user:id,name,email', 'service:id,name,name_sn,category'])
            ->latest()
            ->limit(10)
            ->get();

        $pending_proofs = ContractProofSubmission::with([
            'marketer:id,name,email',
            'contractApplication.contract:id,title,platform',
        ])
            ->where('status', 'pending')
            ->latest()
            ->limit(20)
            ->get();

        // Excludes refunded/cancelled — see Order::scopeEarning.
        $daily_revenue = Order::selectRaw('DATE(created_at) as date, SUM(charge) as total, COUNT(*) as count')
            ->where('created_at', '>=', now()->subDays(14))
            ->earning()
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        $orders_by_status = Order::selectRaw('status, COUNT(*) as count')
            ->groupBy('status')
            ->pluck('count', 'status');

        $new_users_weekly = User::selectRaw('DATE(created_at) as date, COUNT(*) as count')
            ->where('created_at', '>=', now()->subDays(14))
            ->groupBy('date')
            ->orderBy('date')
            ->get();

        $recent_users = User::latest()->limit(5)->get(['id', 'name', 'email', 'role', 'created_at']);

        // Scheduler health: everything time-based (order status sync, queued
        // notifications, cleanups, leaderboard close) rides the host cron
        // calling `schedule:run` every minute. When the heartbeat goes stale
        // the dashboard must say so — the symptom is otherwise subtle
        // ("orders only update on manual sync").
        $heartbeatAt = Cache::get('scheduler:heartbeat_at');
        $scheduler = [
            'heartbeat_at' => $heartbeatAt,
            'orders_last_synced_at' => Cache::get('upstream:orders_last_synced_at'),
            'is_stale' => $heartbeatAt === null
                || Carbon::parse($heartbeatAt)->lt(now()->subMinutes(10)),
        ];

        return Inertia::render('Admin/Dashboard', compact(
            'stats', 'recent_orders', 'pending_proofs',
            'daily_revenue', 'orders_by_status', 'new_users_weekly', 'recent_users',
            'scheduler'
        ));
    }

    public function aiSummary(Request $request, AnalyticsSummarizer $summarizer): JsonResponse
    {
        $days = (int) $request->query('days', 7);
        $days = in_array($days, [7, 14, 30, 90], true) ? $days : 7;

        $cacheKey = "admin:ai_summary:{$days}";

        $summary = Cache::remember($cacheKey, 3600, function () use ($summarizer, $days) {
            $stats = Cache::get('admin:dashboard_stats:v2') ?? [];

            $dailyRevenue = Order::selectRaw('DATE(created_at) as date, SUM(charge) as total, COUNT(*) as count')
                ->where('created_at', '>=', now()->subDays($days))
                ->earning()
                ->groupBy('date')
                ->orderBy('date')
                ->get()
                ->toArray();

            $ordersByStatus = Order::selectRaw('status, COUNT(*) as count')
                ->where('created_at', '>=', now()->subDays($days))
                ->groupBy('status')
                ->pluck('count', 'status')
                ->toArray();

            return $summarizer->summarize($stats, $dailyRevenue, $ordersByStatus, $days);
        });

        if ($summary === null) {
            return response()->json(['summary' => null, 'message' => 'AI summarizer is not available.'], 503);
        }

        return response()->json(['summary' => $summary, 'days' => $days]);
    }
}

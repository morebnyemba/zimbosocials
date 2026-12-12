<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Order;
use App\Models\Service;
use App\Models\Transaction;
use App\Models\User;
use App\Services\DepositService;
use App\Services\NotificationService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;

class AdminTransactionController extends Controller
{
    public function __construct(
        private readonly DepositService $depositService,
    ) {}

    public function index(Request $request): Response
    {
        $query = Transaction::with('user:id,name,email');

        if ($search = $request->query('search')) {
            $search = trim((string) $search);
            // The code customers see and quote is computed, not stored:
            // ZSD-{Ymd}-{His}-{user_id}-{id}. Resolve it to the row it names.
            $code = Transaction::parseReferenceCode($search);
            $query->where(function ($q) use ($search, $code) {
                if ($code !== null) {
                    $q->where(fn ($cq) => $cq->where('id', $code['id'])->where('user_id', $code['user_id']));
                }
                $q->orWhere('id', $search)
                    ->orWhere('reference', 'like', "%{$search}%")
                    ->orWhere('payout_reference', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($uq) => $uq->where('name', 'like', "%{$search}%")->orWhere('email', 'like', "%{$search}%"));
            });
        }

        if ($type = $request->query('type')) {
            $query->where('type', $type);
        }
        if ($status = $request->query('status')) {
            $query->where('status', $status);
        }

        $transactions = $query->latest()->paginate(25)->withQueryString();

        // Cache pending counts for 60 seconds to reduce repetitive aggregate queries
        $pendingDeposits = Cache::remember('admin:pending_deposits', 60, function () {
            return Transaction::where('type', 'deposit')->where('status', 'pending')->count();
        });

        $pendingWithdrawals = Cache::remember('admin:pending_withdrawals', 60, function () {
            return Transaction::where('type', 'withdrawal')->where('status', 'pending')->count();
        });

        // Work queue: what is waiting on a human, oldest first so nobody is
        // left behind. Deposits with proof come first: they can be decided now.
        $reviewQueue = Transaction::with('user:id,name,email,balance')
            ->where('status', 'pending')
            ->whereIn('type', ['deposit', 'withdrawal'])
            ->orderByRaw("CASE WHEN type = 'deposit' AND proof_url IS NOT NULL THEN 0 WHEN type = 'withdrawal' THEN 1 ELSE 2 END")
            ->oldest()
            ->limit(50)
            ->get();

        return Inertia::render('Admin/Transactions/Index', [
            'transactions' => $transactions,
            'review_queue' => $reviewQueue,
            'filters' => $request->only(['search', 'type', 'status']),
            'pending_deposits' => $pendingDeposits,
            'pending_withdrawals' => $pendingWithdrawals,
        ]);
    }

    public function approveDeposit(Request $request, Transaction $transaction): RedirectResponse
    {
        if ($transaction->type !== 'deposit' || $transaction->status !== 'pending') {
            return back()->with('error', 'Cannot approve this transaction.');
        }

        // The deposit amount is user-asserted at creation; the admin can
        // correct it here to what the proof of payment actually shows.
        $data = $request->validate([
            'amount' => ['nullable', 'numeric', 'min:0.01', 'max:100000'],
        ]);

        if (isset($data['amount']) && round((float) $data['amount'], 2) !== round((float) $transaction->amount, 2)) {
            $originalAmount = (float) $transaction->amount;
            $transaction->update(['amount' => round((float) $data['amount'], 2)]);

            AuditLog::dispatchLog(
                action: 'transaction.deposit_amount_corrected',
                userId: (int) Auth::id(),
                modelType: Transaction::class,
                modelId: (int) $transaction->getKey(),
                oldValues: ['amount' => $originalAmount],
                newValues: ['amount' => (float) $transaction->amount],
            );
        }

        $credited = $this->depositService->credit($transaction->fresh(), 'admin_approval');

        if (! $credited) {
            return back()->with('error', 'Transaction was already processed.');
        }

        // Update admin tracking fields
        $transaction->update([
            'processed_by' => Auth::id(),
            'processed_at' => now(),
        ]);

        // Bust admin dashboard caches
        Cache::forget('admin:pending_deposits');

        $amount = (float) $transaction->amount;
        $user = $transaction->user;

        return back()->with('success', "Deposit of \${$amount} approved for {$user->name}.");
    }

    public function rejectDeposit(Request $request, Transaction $transaction): RedirectResponse
    {
        $data = $request->validate([
            'reason' => ['nullable', 'string', 'max:300'],
        ]);
        $reason = isset($data['reason']) ? trim($data['reason']) : '';

        if ($transaction->type !== 'deposit' || $transaction->status !== 'pending') {
            return back()->with('error', 'Cannot reject this transaction.');
        }

        // Route through the shared service so every rejection path (gateway
        // failure, admin manual reject) lands on the same 'rejected' status
        // and notifies the user — this used to write 'failed' here while
        // every other path wrote 'rejected', a silent data inconsistency.
        $rejected = $this->depositService->reject(
            $transaction,
            'admin_rejection',
            customerReason: $reason !== '' ? $reason : null,
        );

        if (! $rejected) {
            return back()->with('error', 'Transaction was already processed.');
        }

        $transaction->update([
            'processed_by' => Auth::id(),
            'processed_at' => now(),
            'admin_notes' => $reason !== '' ? "Rejected by admin: {$reason}" : 'Rejected by admin',
        ]);

        // Bust admin dashboard caches
        Cache::forget('admin:pending_deposits');

        return back()->with('success', 'Deposit rejected.');
    }

    /**
     * Mark a manual withdrawal as paid. The admin must record the reference
     * of the transfer they made (EcoCash/bank/InnBucks), so a disputed payout
     * can be traced to a real payment instead of "I think I sent it".
     */
    public function processWithdrawal(Request $request, Transaction $transaction): RedirectResponse
    {
        $data = $request->validate([
            'payout_reference' => ['required', 'string', 'min:3', 'max:120'],
        ], [
            'payout_reference.required' => 'Enter the reference of the payment you sent.',
        ]);
        $payoutReference = trim($data['payout_reference']);

        try {
            DB::transaction(function () use ($transaction, $payoutReference): void {
                $locked = Transaction::lockForUpdate()->findOrFail($transaction->id);

                if ($locked->type !== 'withdrawal' || $locked->status !== 'pending') {
                    throw new \RuntimeException('Cannot process this withdrawal.');
                }

                $locked->update([
                    'status' => 'completed',
                    'payout_reference' => $payoutReference,
                    'processed_by' => Auth::id(),
                    'processed_at' => now(),
                ]);

                AuditLog::dispatchLog(
                    action: 'transaction.withdrawal_processed',
                    userId: (int) Auth::id(),
                    modelType: Transaction::class,
                    modelId: (int) $locked->id,
                    oldValues: ['status' => 'pending'],
                    newValues: ['status' => 'completed', 'payout_reference' => $payoutReference],
                );

                NotificationService::notify(
                    $locked->user_id,
                    'withdrawal_processed',
                    'Withdrawal Processed',
                    'Your withdrawal of $'.number_format(abs((float) $locked->amount), 2)." has been sent. Payment reference: {$payoutReference}.",
                    ['transaction_id' => $locked->id, 'payout_reference' => $payoutReference]
                );
            });
        } catch (\RuntimeException $e) {
            return back()->with('error', $e->getMessage());
        }

        Cache::forget('admin:pending_withdrawals');

        return back()->with('success', 'Withdrawal marked as paid.');
    }

    /**
     * Reject a pending withdrawal and refund the reserved balance.
     *
     * The withdrawal request flow debits the user's balance immediately
     * ("funds reserved") and only processWithdrawal() existed to resolve it —
     * there was no way to decline an invalid/unfulfillable request, so a
     * rejected withdrawal's funds had no way back to the user's spendable
     * balance.
     */
    public function rejectWithdrawal(Request $request, Transaction $transaction): RedirectResponse
    {
        if ($transaction->type !== 'withdrawal' || $transaction->status !== 'pending') {
            return back()->with('error', 'Cannot reject this withdrawal.');
        }

        $data = $request->validate(['notes' => ['nullable', 'string', 'max:300']]);
        $notes = trim((string) ($data['notes'] ?? '')) ?: 'Rejected by admin';

        try {
            DB::transaction(function () use ($transaction, $notes): void {
                $lockedTransaction = Transaction::lockForUpdate()->findOrFail($transaction->id);

                if ($lockedTransaction->status !== 'pending') {
                    throw new \RuntimeException('Withdrawal was already processed.');
                }

                $refundAmount = abs((float) $lockedTransaction->amount);
                $oldStatus = (string) $lockedTransaction->status;

                $lockedUser = User::lockForUpdate()->findOrFail($lockedTransaction->user_id);
                $lockedUser->increment('balance', $refundAmount);

                $lockedTransaction->update([
                    'status' => 'rejected',
                    'processed_by' => Auth::id(),
                    'processed_at' => now(),
                    'admin_notes' => $notes,
                ]);

                AuditLog::dispatchLog(
                    action: 'transaction.withdrawal_rejected',
                    userId: (int) Auth::id(),
                    modelType: Transaction::class,
                    modelId: (int) $lockedTransaction->id,
                    oldValues: ['status' => $oldStatus],
                    newValues: ['status' => 'rejected', 'refund_amount' => $refundAmount],
                );

                NotificationService::notify(
                    $lockedTransaction->user_id,
                    'withdrawal_rejected',
                    'Withdrawal Rejected',
                    "Your withdrawal request of \${$refundAmount} was rejected and the funds have been returned to your wallet.",
                    ['transaction_id' => $lockedTransaction->id, 'refund_amount' => $refundAmount]
                );
            });
        } catch (\RuntimeException $e) {
            return back()->with('error', $e->getMessage());
        }

        // Bust admin dashboard caches
        Cache::forget('admin:pending_withdrawals');

        return back()->with('success', 'Withdrawal rejected and funds returned to the user.');
    }

    public function revenue(Request $request): Response
    {
        $days = (int) ($request->query('days') ?? 30);

        $daily_revenue = Order::selectRaw('DATE(created_at) as date, SUM(charge) as total, COUNT(*) as count')
            ->where('created_at', '>=', now()->subDays($days))
            ->earning()
            ->groupBy('date')->orderBy('date')->get();

        // Top sellers by what they actually earned, not what was billed then returned.
        $top_services = Service::withCount('orders')
            ->withSum(['orders as orders_sum_charge' => fn ($q) => $q->earning()], 'charge')
            ->orderByDesc('orders_sum_charge')->limit(10)->get();

        $new_users = User::selectRaw('DATE(created_at) as date, COUNT(*) as count')
            ->where('created_at', '>=', now()->subDays($days))
            ->groupBy('date')->orderBy('date')->get();

        $orders_by_status = Order::selectRaw('status, COUNT(*) as count, SUM(charge) as revenue')
            ->groupBy('status')->get();

        // Consolidated summary — 1 query instead of 6
        $summary = Cache::remember("admin:revenue_summary:{$days}", 120, function () {
            return [
                'total_revenue' => Order::earning()->sum('charge'),
                'month_revenue' => Order::earning()->where('created_at', '>=', now()->startOfMonth())->sum('charge'),
                'today_revenue' => Order::earning()->where('created_at', '>=', now()->startOfDay())->sum('charge'),
                'total_users' => User::count(),
                'total_orders' => Order::count(),
                'avg_order_value' => Order::earning()->avg('charge'),
            ];
        });

        return Inertia::render('Admin/Revenue', [
            'daily_revenue' => $daily_revenue,
            'top_services' => $top_services,
            'new_users' => $new_users,
            'orders_by_status' => $orders_by_status,
            'summary' => $summary,
            'days' => $days,
        ]);
    }
}

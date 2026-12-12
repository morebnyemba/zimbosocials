<?php

namespace Tests\Feature;

use App\Models\Notification;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class AdminTransactionReviewTest extends TestCase
{
    use RefreshDatabase;

    private function tx(User $user, array $attrs = []): Transaction
    {
        return Transaction::create(array_merge([
            'user_id' => $user->id,
            'type' => 'deposit',
            'amount' => 10,
            'balance_before' => 0,
            'balance_after' => 0,
            'status' => 'pending',
            'method' => 'ecocash',
        ], $attrs));
    }

    public function test_rejecting_a_deposit_with_a_reason_tells_the_customer_why(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create(['balance' => 0]);
        $deposit = $this->tx($customer, ['proof_url' => '/storage/proofs/a.jpg']);

        $this->actingAs($admin)
            ->post(route('admin.transactions.reject', $deposit), ['reason' => 'Amount on the proof is $5, not $10.'])
            ->assertRedirect();

        $deposit->refresh();
        $this->assertSame('rejected', $deposit->status);
        $this->assertSame('Rejected by admin: Amount on the proof is $5, not $10.', $deposit->admin_notes);
        $this->assertSame(0.0, (float) $customer->fresh()->balance);

        $note = Notification::where('user_id', $customer->id)->latest()->first();
        $this->assertNotNull($note);
        $this->assertStringContainsString('Amount on the proof is $5, not $10.', $note->body);
    }

    public function test_reject_reason_is_optional_and_capped(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create();

        $long = $this->tx($customer);
        $this->actingAs($admin)
            ->post(route('admin.transactions.reject', $long), ['reason' => str_repeat('x', 301)])
            ->assertSessionHasErrors('reason');
        $this->assertSame('pending', $long->fresh()->status);

        $this->actingAs($admin)->post(route('admin.transactions.reject', $long))->assertRedirect();
        $this->assertSame('Rejected by admin', $long->fresh()->admin_notes);
    }

    public function test_search_finds_the_code_customers_quote(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create();
        $match = $this->tx($customer);
        $this->tx($customer);

        foreach ([$match->reference_code, strtolower($match->reference_code), "{$customer->id}-{$match->id}"] as $q) {
            $this->actingAs($admin)
                ->get(route('admin.transactions.index', ['search' => $q]))
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('Admin/Transactions/Index')
                    ->has('transactions.data', 1)
                    ->where('transactions.data.0.id', $match->id));
        }
    }

    public function test_review_queue_puts_decidable_deposits_first_and_skips_settled_rows(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $user = User::factory()->create(['role' => 'marketer']);

        $noProof = $this->tx($user, ['created_at' => now()->subDays(3)]);
        $withdrawal = $this->tx($user, ['type' => 'withdrawal', 'amount' => -5, 'created_at' => now()->subDays(2)]);
        $withProof = $this->tx($user, ['proof_url' => '/storage/p.jpg', 'created_at' => now()->subDay()]);
        $this->tx($user, ['status' => 'completed']);
        $this->tx($user, ['type' => 'order_charge', 'amount' => -2]);

        $this->actingAs($admin)
            ->get(route('admin.transactions.index'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('review_queue', 3)
                ->where('review_queue.0.id', $withProof->id)
                ->where('review_queue.1.id', $withdrawal->id)
                ->where('review_queue.2.id', $noProof->id));
    }

    public function test_marking_a_withdrawal_paid_requires_and_records_the_payout_reference(): void
    {
        $admin = User::factory()->create(['role' => 'admin']);
        $marketer = User::factory()->create(['role' => 'marketer']);
        $w = $this->tx($marketer, ['type' => 'withdrawal', 'amount' => -25, 'method' => 'ecocash', 'reference' => '0771234567']);

        $this->actingAs($admin)
            ->post(route('admin.transactions.process-withdrawal', $w))
            ->assertSessionHasErrors('payout_reference');
        $this->assertSame('pending', $w->fresh()->status);

        $this->actingAs($admin)
            ->post(route('admin.transactions.process-withdrawal', $w), ['payout_reference' => '  MP241207.1530.A12345  '])
            ->assertRedirect();

        $w->refresh();
        $this->assertSame('completed', $w->status);
        $this->assertSame('MP241207.1530.A12345', $w->payout_reference);
        $this->assertSame($admin->id, (int) $w->processed_by);

        $note = Notification::where('user_id', $marketer->id)->where('type', 'withdrawal_processed')->first();
        $this->assertNotNull($note);
        $this->assertStringContainsString('MP241207.1530.A12345', $note->body);

        // Already paid: a second submit must not overwrite the reference.
        $this->actingAs($admin)
            ->post(route('admin.transactions.process-withdrawal', $w), ['payout_reference' => 'OTHER-REF'])
            ->assertSessionHas('error');
        $this->assertSame('MP241207.1530.A12345', $w->fresh()->payout_reference);

        // Disputes: find it by the reference on the marketer's SMS.
        $this->actingAs($admin)
            ->get(route('admin.transactions.index', ['search' => 'A12345']))
            ->assertInertia(fn (Assert $page) => $page->has('transactions.data', 1)->where('transactions.data.0.id', $w->id));
    }
}

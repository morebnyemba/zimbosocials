import AdminLayout from '@/Layouts/AdminLayout';
import { Badge, btn, Empty, inputClass, Field, Modal, PageHeader, Panel, StatusBadge } from '@/Components/app/ui';
import { cn } from '@/lib/utils';
import { Head, Link, router } from '@inertiajs/react';
import { FileImage, Search } from 'lucide-react';
import { useState } from 'react';

interface TxUser { id: number; name: string; email: string; balance?: string }
interface Tx {
    id: number; user?: TxUser; type: string; amount: string; status: string;
    method?: string; reference?: string; reference_code?: string; payout_reference?: string | null; notes?: string;
    proof_url?: string | null; created_at: string;
}
interface Props {
    transactions: { data: Tx[]; links: { url: string | null; label: string; active: boolean }[]; total: number };
    review_queue: Tx[];
    filters: Record<string, string>;
    pending_deposits: number;
    pending_withdrawals: number;
}

const TYPES = ['', 'deposit', 'order_charge', 'withdrawal', 'refund', 'adjustment', 'contract_earning', 'contract_payout'];
const STATUSES = ['', 'pending', 'completed', 'rejected', 'failed', 'expired'];

const money = (v: string | number) => `$${Math.abs(Number(v)).toFixed(2)}`;
const label = (s: string) => s.replace(/_/g, ' ');
const isImage = (url: string) => /\.(png|jpe?g|webp|gif)$/i.test(url);
const age = (iso: string) => {
    const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (mins < 60) return `${mins}m ago`;
    if (mins < 60 * 24) return `${Math.round(mins / 60)}h ago`;
    return `${Math.round(mins / 1440)}d ago`;
};

export default function TransactionsIndex({ transactions, review_queue = [], filters, pending_deposits, pending_withdrawals }: Props) {
    const [search, setSearch] = useState(filters.search || '');
    const [reviewing, setReviewing] = useState<Tx | null>(null);
    const [paying, setPaying] = useState<Tx | null>(null);
    const [refusing, setRefusing] = useState<Tx | null>(null);

    const go = (next: Record<string, string | undefined>) =>
        router.get(route('admin.transactions.index'), { ...filters, ...next }, { preserveState: true, preserveScroll: true });

    const open = (tx: Tx) => (tx.type === 'deposit' ? setReviewing(tx) : setPaying(tx));

    return (
        <AdminLayout>
            <Head title="Transactions" />
            <div className="space-y-6">
                <PageHeader
                    title="Transactions"
                    subtitle="Approve deposits, pay out withdrawals and look up any payment."
                    actions={<Link href={route('admin.revenue')} className={btn.secondary}>Revenue</Link>}
                />

                <Panel
                    title="Review queue"
                    description={review_queue.length
                        ? `${pending_deposits} deposit${pending_deposits === 1 ? '' : 's'} and ${pending_withdrawals} withdrawal${pending_withdrawals === 1 ? '' : 's'} waiting. Oldest first; deposits with proof on top.`
                        : undefined}
                    bodyClassName="p-0"
                >
                    {review_queue.length === 0 ? (
                        <div className="p-5"><Empty text="Nothing waiting. Every deposit and withdrawal has been handled." /></div>
                    ) : (
                        <ul className="divide-y divide-gray-100">
                            {review_queue.map(tx => (
                                <li key={tx.id}>
                                    <button type="button" onClick={() => open(tx)} className="flex w-full items-center gap-4 px-5 py-3 text-left hover:bg-gray-50">
                                        <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                            {tx.proof_url && isImage(tx.proof_url)
                                                ? <img src={tx.proof_url} alt="" className="h-full w-full object-cover" loading="lazy" />
                                                : <FileImage className="h-5 w-5 text-gray-300" />}
                                        </div>
                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-medium text-gray-900">{tx.user?.name ?? 'Unknown user'}</span>
                                                <Badge tone={tx.type === 'deposit' ? 'green' : 'blue'}>{label(tx.type)}</Badge>
                                                {tx.type === 'deposit' && !tx.proof_url && <Badge tone="amber">No proof yet</Badge>}
                                            </div>
                                            <div className="mt-0.5 truncate text-xs text-gray-500">
                                                {tx.method || 'unknown method'}
                                                {tx.reference_code && <> · <span className="font-mono">{tx.reference_code}</span></>}
                                                {tx.type === 'withdrawal' && tx.reference && <> · to {tx.reference}</>}
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <div className="font-mono font-semibold text-gray-900">{money(tx.amount)}</div>
                                            <div className="text-xs text-gray-400">{age(tx.created_at)}</div>
                                        </div>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                </Panel>

                <Panel title="All transactions" description={`${transactions.total} match these filters.`} bodyClassName="p-0">
                    <div className="space-y-3 border-b border-gray-100 p-5">
                        <form onSubmit={e => { e.preventDefault(); go({ search: search || undefined }); }} className="flex gap-2">
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Name, email, #id, ZSD-… or payout reference" className={cn(inputClass, 'pl-9')} />
                            </div>
                            <button type="submit" className={btn.primary}>Search</button>
                        </form>
                        <div className="flex flex-wrap items-center gap-3">
                            <select aria-label="Type" value={filters.type ?? ''} onChange={e => go({ type: e.target.value || undefined })} className={cn(inputClass, 'w-auto capitalize')}>
                                {TYPES.map(t => <option key={t} value={t}>{t ? label(t) : 'All types'}</option>)}
                            </select>
                            <div className="flex flex-wrap gap-1.5">
                                {STATUSES.map(s => {
                                    const active = (filters.status ?? '') === s;
                                    return (
                                        <button key={s} type="button" onClick={() => go({ status: s || undefined })}
                                            className={cn('rounded-full border px-3 py-1 text-xs font-medium capitalize',
                                                active ? 'border-brand-green bg-brand-green text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300')}>
                                            {s || 'Any status'}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    </div>

                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-gray-50 text-xs font-medium uppercase tracking-wide text-gray-500">
                                <tr>
                                    <th className="px-5 py-3">Ref</th><th className="px-5 py-3">User</th><th className="px-5 py-3">Type</th>
                                    <th className="px-5 py-3 text-right">Amount</th><th className="px-5 py-3">Status</th>
                                    <th className="px-5 py-3">Method</th><th className="px-5 py-3 text-right">Date</th><th className="px-5 py-3" />
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {transactions.data.map(tx => (
                                    <tr key={tx.id} className="hover:bg-gray-50">
                                        <td className="px-5 py-3">
                                            <div className="text-gray-500">#{tx.id}</div>
                                            {tx.reference_code && <div className="select-all font-mono text-xs text-gray-400">{tx.reference_code}</div>}
                                        </td>
                                        <td className="px-5 py-3">
                                            {tx.user ? <Link href={route('admin.users.show', tx.user.id)} className="font-medium text-gray-900 hover:text-brand-green">{tx.user.name}</Link> : '—'}
                                        </td>
                                        <td className="px-5 py-3 capitalize text-gray-600">{label(tx.type)}</td>
                                        <td className={cn('px-5 py-3 text-right font-mono font-semibold', Number(tx.amount) >= 0 ? 'text-brand-green' : 'text-red-600')}>
                                            {Number(tx.amount) >= 0 ? '+' : '−'}{money(tx.amount)}
                                        </td>
                                        <td className="px-5 py-3"><StatusBadge status={tx.status} /></td>
                                        <td className="px-5 py-3 text-xs text-gray-500">
                                            {tx.method || '—'}
                                            {tx.payout_reference && <div className="select-all font-mono text-gray-400" title="Payout reference">Paid: {tx.payout_reference}</div>}
                                            {tx.proof_url && <a href={tx.proof_url} target="_blank" rel="noopener noreferrer" className="ml-2 font-medium text-brand-green hover:underline">Proof</a>}
                                        </td>
                                        <td className="whitespace-nowrap px-5 py-3 text-right text-xs text-gray-500">{new Date(tx.created_at).toLocaleDateString()}</td>
                                        <td className="px-5 py-3 text-right">
                                            {tx.status === 'pending' && (tx.type === 'deposit' || tx.type === 'withdrawal') && (
                                                <button type="button" onClick={() => open(tx)} className="text-xs font-medium text-brand-green hover:underline">Review</button>
                                            )}
                                        </td>
                                    </tr>
                                ))}
                                {transactions.data.length === 0 && <tr><td colSpan={8} className="px-5 py-10 text-center text-gray-500">No transactions match.</td></tr>}
                            </tbody>
                        </table>
                    </div>
                    {transactions.links.length > 3 && (
                        <div className="flex flex-wrap justify-center gap-1 border-t border-gray-100 p-4">
                            {transactions.links.map((l, i) => (
                                <Link key={i} href={l.url || '#'} preserveScroll
                                    className={cn('rounded-lg px-3 py-1.5 text-xs font-medium', l.active ? 'bg-brand-green text-white' : 'text-gray-600 hover:bg-gray-100', !l.url && 'pointer-events-none opacity-40')}
                                    dangerouslySetInnerHTML={{ __html: l.label }} />
                            ))}
                        </div>
                    )}
                </Panel>
            </div>

            {reviewing && <DepositReview tx={reviewing} onClose={() => setReviewing(null)} />}
            {paying && <WithdrawalConfirm tx={paying} onClose={() => setPaying(null)} onReject={() => { setRefusing(paying); setPaying(null); }} />}
            {refusing && <WithdrawalReject tx={refusing} onClose={() => setRefusing(null)} />}
        </AdminLayout>
    );
}

function Row({ k, children }: { k: string; children: React.ReactNode }) {
    return (
        <div className="flex justify-between gap-4 py-1.5 text-sm">
            <dt className="text-gray-500">{k}</dt>
            <dd className="text-right font-medium text-gray-900">{children}</dd>
        </div>
    );
}

function DepositReview({ tx, onClose }: { tx: Tx; onClose: () => void }) {
    const [amount, setAmount] = useState(Number(tx.amount).toFixed(2));
    const [mode, setMode] = useState<'approve' | 'reject'>('approve');
    const [reason, setReason] = useState('');
    const [busy, setBusy] = useState(false);
    const parsed = parseFloat(amount);
    const corrected = !isNaN(parsed) && parsed.toFixed(2) !== Number(tx.amount).toFixed(2);
    const opts = { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: onClose };

    return (
        <Modal open onClose={onClose} title={`Deposit from ${tx.user?.name ?? 'user'}`} size="lg">
            <div className="grid gap-5 md:grid-cols-2">
                <div className="flex min-h-[16rem] items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                    {tx.proof_url ? (
                        isImage(tx.proof_url)
                            ? <a href={tx.proof_url} target="_blank" rel="noopener noreferrer"><img src={tx.proof_url} alt="Proof of payment" className="max-h-[28rem] w-full object-contain" /></a>
                            : <a href={tx.proof_url} target="_blank" rel="noopener noreferrer" className={btn.secondary}>Open proof file</a>
                    ) : (
                        <p className="px-6 text-center text-sm text-gray-500">No proof uploaded yet. Only approve if you can see this payment in the account statement.</p>
                    )}
                </div>
                <div className="space-y-4">
                    <dl className="divide-y divide-gray-100">
                        <Row k="Customer">{tx.user?.name}<div className="text-xs font-normal text-gray-500">{tx.user?.email}</div></Row>
                        <Row k="Method"><span className="capitalize">{tx.method || '—'}</span></Row>
                        <Row k="Code"><span className="select-all font-mono">{tx.reference_code || '—'}</span></Row>
                        {tx.reference && <Row k="Their reference"><span className="select-all font-mono">{tx.reference}</span></Row>}
                        <Row k="Claimed">{money(tx.amount)}</Row>
                        <Row k="Submitted">{new Date(tx.created_at).toLocaleString()}</Row>
                    </dl>

                    <div className="flex rounded-lg bg-gray-100 p-1 text-sm">
                        {(['approve', 'reject'] as const).map(m => (
                            <button key={m} type="button" onClick={() => setMode(m)}
                                className={cn('flex-1 rounded-md py-1.5 font-medium capitalize', mode === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500')}>{m}</button>
                        ))}
                    </div>

                    {mode === 'approve' ? (
                        <form onSubmit={e => { e.preventDefault(); if (!(parsed > 0)) return; router.post(route('admin.transactions.approve', tx.id), { amount: parsed }, opts); }} className="space-y-3">
                            <Field label="Amount to credit" hint={corrected ? `Changed from ${money(tx.amount)}. The change is logged.` : 'Match what the proof shows.'} htmlFor="credit-amount">
                                <input id="credit-amount" type="number" step="0.01" min="0.01" value={amount} onChange={e => setAmount(e.target.value)} className={inputClass} />
                            </Field>
                            <button type="submit" disabled={busy || !(parsed > 0)} className={cn(btn.primary, 'w-full')}>
                                Credit {parsed > 0 ? money(parsed) : ''} to wallet
                            </button>
                        </form>
                    ) : (
                        <form onSubmit={e => { e.preventDefault(); router.post(route('admin.transactions.reject', tx.id), { reason }, opts); }} className="space-y-3">
                            <Field label="Reason (sent to the customer)" hint="e.g. Amount on the proof doesn't match, or payment not received." htmlFor="reject-reason">
                                <textarea id="reject-reason" rows={3} maxLength={300} value={reason} onChange={e => setReason(e.target.value)} className={inputClass} />
                            </Field>
                            <button type="submit" disabled={busy} className={cn(btn.danger, 'w-full')}>Reject deposit</button>
                        </form>
                    )}
                </div>
            </div>
        </Modal>
    );
}

function WithdrawalConfirm({ tx, onClose, onReject }: { tx: Tx; onClose: () => void; onReject: () => void }) {
    const [busy, setBusy] = useState(false);
    const [payoutRef, setPayoutRef] = useState('');
    const [error, setError] = useState<string | undefined>();
    const ready = payoutRef.trim().length >= 3;
    const submit = () => router.post(
        route('admin.transactions.process-withdrawal', tx.id),
        { payout_reference: payoutRef.trim() },
        { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: onClose, onError: e => setError(e.payout_reference) },
    );
    return (
        <Modal open onClose={onClose} title="Pay out withdrawal" size="sm">
            <div className="space-y-4">
                <dl className="divide-y divide-gray-100">
                    <Row k="Marketer">{tx.user?.name}</Row>
                    <Row k="Amount"><span className="font-mono text-base">{money(tx.amount)}</span></Row>
                    <Row k="Method"><span className="capitalize">{tx.method || '—'}</span></Row>
                    <Row k="Send to"><span className="select-all font-mono">{tx.reference || '—'}</span></Row>
                    {tx.user?.balance !== undefined && <Row k="Balance after hold">{money(tx.user.balance)}</Row>}
                    <Row k="Requested">{new Date(tx.created_at).toLocaleString()}</Row>
                </dl>
                <p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
                    Send the money first, then record the reference from your EcoCash or bank confirmation. The marketer is sent this reference, and it can't be undone.
                </p>
                <Field label="Payment reference" hint="The transaction ID on your EcoCash, InnBucks or bank confirmation." error={error} htmlFor="payout-ref">
                    <input id="payout-ref" autoFocus value={payoutRef} maxLength={120} onChange={e => { setPayoutRef(e.target.value); setError(undefined); }}
                        onKeyDown={e => { if (e.key === 'Enter' && ready && !busy) submit(); }} className={cn(inputClass, 'font-mono')} />
                </Field>
                <div className="flex gap-2">
                    <button type="button" onClick={onReject} className={cn(btn.secondary, 'flex-1')}>Reject &amp; refund</button>
                    <button type="button" disabled={busy || !ready} className={cn(btn.primary, 'flex-1')} onClick={submit}>
                        Mark as paid
                    </button>
                </div>
            </div>
        </Modal>
    );
}

function WithdrawalReject({ tx, onClose }: { tx: Tx; onClose: () => void }) {
    const [notes, setNotes] = useState('');
    const [busy, setBusy] = useState(false);
    return (
        <Modal open onClose={onClose} title="Reject withdrawal" size="sm">
            <form className="space-y-4" onSubmit={e => {
                e.preventDefault();
                router.post(route('admin.transactions.reject-withdrawal', tx.id), { notes: notes || undefined }, { preserveScroll: true, onStart: () => setBusy(true), onFinish: () => setBusy(false), onSuccess: onClose });
            }}>
                <p className="text-sm text-gray-600">{money(tx.amount)} goes straight back to {tx.user?.name ?? 'the marketer'}'s wallet.</p>
                <Field label="Internal note" htmlFor="w-notes">
                    <textarea id="w-notes" rows={2} maxLength={300} value={notes} onChange={e => setNotes(e.target.value)} className={inputClass} />
                </Field>
                <button type="submit" disabled={busy} className={cn(btn.danger, 'w-full')}>Reject &amp; refund</button>
            </form>
        </Modal>
    );
}

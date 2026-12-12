import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { Badge, Empty, Field, Modal, PageHeader, Panel, btn, inputClass } from '@/Components/app/ui';
import { PageProps } from '@/types';
import { Head, useForm, router } from '@inertiajs/react';
import { useState } from 'react';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { FiArrowDownLeft, FiArrowUpRight, FiClock, FiCopy, FiInfo, FiMinus, FiUpload } from 'react-icons/fi';
import { FaMobileAlt, FaRegCreditCard, FaUniversity, FaPaypal } from 'react-icons/fa';

interface Transaction {
    id: number;
    type: string;
    amount: number;
    description: string;
    created_at: string;
    status?: string;
    method?: string;
    reference_code?: string;
    is_gateway?: boolean;
}

interface ManualPaymentDetail {
    id: number;
    method_key: string;
    label: string;
    instructions?: string | null;
    account_number?: string | null;
    account_name?: string | null;
}

interface Props extends PageProps {
    transactions: { data: Transaction[] };
    totals: { deposited: number; contract_earnings: number; withdrawn: number; spent: number };
    manualPaymentDetails: ManualPaymentDetail[];
    availableMethods: Record<string, string>;
    gatewayMethods: string[];
    manualDepositBonusPercent: number;
}

interface ToastState {
    kind: 'success' | 'error' | 'info';
    message: string;
}

const methodIcons: Record<string, any> = {
    paynow: FaRegCreditCard,
    ecocash: FaMobileAlt,
    onemoney: FaMobileAlt,
    innbucks: FaMobileAlt,
    omari: FaMobileAlt,
    telecash: FaMobileAlt,
    bank: FaUniversity,
    paypal: FaPaypal,
};

const QUICK_AMOUNTS = [5, 10, 25, 50];

// Unresolved/failed states override the money-in/out colouring: a failed
// deposit must never look like money arrived.
const unsettled: Record<string, { tone: 'amber' | 'red'; key: string }> = {
    pending: { tone: 'amber', key: 'wallet_status_pending' },
    rejected: { tone: 'red', key: 'wallet_status_failed' },
    failed: { tone: 'red', key: 'wallet_status_failed' },
    cancelled: { tone: 'red', key: 'wallet_status_cancelled' },
};

export default function WalletIndex({ auth, transactions, totals, manualPaymentDetails, availableMethods, gatewayMethods, manualDepositBonusPercent }: Props) {
    const { t } = useTranslation();
    const { formatUSD } = useCurrency();
    const user = auth.user;
    const isMarketer = user.role === 'marketer' || user.role === 'reseller';
    const methods = Object.entries(availableMethods ?? {});
    const gatewaySet = new Set(gatewayMethods ?? []);
    const onlineMethods = methods.filter(([k]) => gatewaySet.has(k));
    const manualMethods = methods.filter(([k]) => !gatewaySet.has(k));

    const [showWithdraw, setShowWithdraw] = useState(false);
    const [toast, setToast] = useState<ToastState | null>(null);
    const [pollingTxId, setPollingTxId] = useState<number | null>(null);

    const [innbucksData, setInnbucksData] = useState<{
        authorizationCode: string;
        authorizationExpires: string;
        qrUrl: string;
        deepLink: string;
        txId: number;
    } | null>(null);

    const [omariOtp, setOmariOtp] = useState<{ txId: number; reference: string; otp: string; submitting: boolean } | null>(null);

    // ?amount=12.50 pre-fills the top-up (linked from "not enough balance").
    const prefill = typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('amount') : null;
    const depositForm = useForm({
        amount: prefill && Number(prefill) > 0 ? String(Math.ceil(Number(prefill) * 100) / 100) : '',
        method: onlineMethods[0]?.[0] ?? methods[0]?.[0] ?? 'paynow',
        reference: '',
        phone: '',
    });

    const withdrawalForm = useForm({
        amount: '',
        method: 'ecocash',
        reference: '',
    });

    const chosenDetails = manualPaymentDetails.find((m) => m.method_key === depositForm.data.method);
    const isPaynowMethod = gatewaySet.has(depositForm.data.method);
    const bonusPercent = Number(manualDepositBonusPercent ?? 0);
    const depositAmount = parseFloat(depositForm.data.amount);
    const bonusPreview = !isPaynowMethod && bonusPercent > 0 && !isNaN(depositAmount) && depositAmount > 0
        ? Math.round(depositAmount * bonusPercent) / 100
        : null;

    const copy = (text: string) => {
        navigator.clipboard?.writeText(text).then(() => notify('success', t('wallet_copied')));
    };

    const notify = (kind: ToastState['kind'], message: string) => {
        setToast({ kind, message });
        window.setTimeout(() => {
            setToast((current) => (current?.message === message ? null : current));
        }, 3500);
    };

    const submitDeposit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (isPaynowMethod) {
            // Paynow flow
            const isMobileProvider = depositForm.data.method !== 'paynow';
            const endpoint = isMobileProvider
                ? route('paynow.mobile', { provider: depositForm.data.method })
                : route('paynow.init');

            try {
                const response = await fetch(endpoint, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        // Accept JSON so Laravel returns 422 validation errors as JSON
                        // instead of a 302 redirect (which the fetch can't parse).
                        'Accept': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': (document.head.querySelector('meta[name="csrf-token"]') as any)?.content || ''
                    },
                    body: JSON.stringify({
                        amount: depositForm.data.amount,
                        method: depositForm.data.method,
                        ...(isMobileProvider ? { phone: depositForm.data.phone } : {}),
                    })
                });
                if (!response.ok) {
                    // Surface the real server error instead of a generic message.
                    const err = await response.json().catch(() => ({}));
                    const firstError = err?.errors ? Object.values(err.errors)[0] as string[] : null;
                    notify('error', (firstError && firstError[0]) || err?.message || t('wallet_payment_gateway_error'));
                    return;
                }
                const result = await response.json();

                if (result.success && result.redirect_url) {
                    // Web redirect (Paynow website) — navigate away; return URL handles result
                    window.location.href = result.redirect_url;
                } else if (result.success && result.flow === 'innbucks_authcode') {
                    // InnBucks — show authorization code UI
                    depositForm.reset('amount', 'phone');
                    setInnbucksData({
                        authorizationCode: result.authorization_code,
                        authorizationExpires: result.authorization_expires,
                        qrUrl: result.qr_url,
                        deepLink: result.deep_link,
                        txId: result.transaction_id,
                    });
                    startPolling(result.transaction_id);
                } else if (result.success && result.flow === 'omari_otp') {
                    // O'mari — show OTP input
                    depositForm.reset('amount', 'phone');
                    notify('info', result.message || 'Enter the OTP sent to your phone.');
                    setOmariOtp({ txId: result.transaction_id, reference: result.otp_reference, otp: '', submitting: false });
                } else if (result.success && (result.flow === 'ussd_pin' || result.transaction_id)) {
                    // EcoCash / OneMoney / TeleCash — poll for completion
                    notify('info', result.message || 'Check your phone and enter your PIN.');
                    depositForm.reset('amount', 'phone');
                    if (result.transaction_id) {
                        startPolling(result.transaction_id);
                    }
                } else {
                    notify('error', result.message || 'Failed to initiate payment.');
                }
            } catch (err) {
                notify('error', t('wallet_payment_gateway_error'));
            }
        } else {
            // Manual flow - create pending transaction and show POP submission
            depositForm.post(route('wallet.add'), {
                preserveScroll: true,
                onSuccess: () => {
                    depositForm.reset('amount', 'reference');
                    notify('success', t('wallet_deposit_request_created'));
                },
            });
        }
    };

    const startPolling = (txId: number) => {
        setPollingTxId(txId);
        const INTERVAL = 5000;  // 5 seconds
        const MAX_ATTEMPTS = 24; // 2 minutes total
        let attempts = 0;

        const poll = async () => {
            attempts++;
            try {
                const res = await fetch(route('paynow.poll', { transaction: txId }), {
                    headers: {
                        'Accept': 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                        'X-CSRF-TOKEN': (document.head.querySelector('meta[name="csrf-token"]') as any)?.content || '',
                    }
                });
                const data = await res.json();

                if (data.resolved) {
                    setPollingTxId(null);
                    if (data.status === 'completed') {
                        notify('success', 'Deposit confirmed! Your balance has been updated.');
                        // Refresh balance and history without a full page load.
                        router.reload({ only: ['auth', 'transactions', 'totals'] });
                    } else if (data.status === 'rejected') {
                        notify('error', 'Payment was not successful. No funds were deducted.');
                    } else {
                        notify('info', 'Payment status: ' + data.status);
                    }
                    return;
                }
            } catch {
                // Network error — keep trying
            }

            if (attempts < MAX_ATTEMPTS) {
                window.setTimeout(poll, INTERVAL);
            } else {
                setPollingTxId(null);
                notify('info', 'Payment is taking longer than expected. Your balance will update once confirmed.');
            }
        };

        window.setTimeout(poll, INTERVAL);
    };

    const submitOmariOtpHandler = async () => {
        if (!omariOtp || !omariOtp.otp.trim()) return;
        setOmariOtp(prev => prev ? { ...prev, submitting: true } : null);
        try {
            const res = await fetch(route('paynow.omari.otp', { transaction: omariOtp.txId }), {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': (document.head.querySelector('meta[name="csrf-token"]') as any)?.content || '',
                },
                body: JSON.stringify({ otp: omariOtp.otp }),
            });
            const data = await res.json().catch(() => null);
            if (data?.success) {
                notify('info', data.message || 'OTP accepted. Waiting for payment…');
                const txId = omariOtp.txId;
                setOmariOtp(null);
                startPolling(txId);
            } else {
                const firstError = data?.errors ? Object.values(data.errors)[0] as string[] : null;
                notify('error', (firstError && firstError[0]) || data?.message || 'Invalid OTP. Please try again.');
                setOmariOtp(prev => prev ? { ...prev, submitting: false } : null);
            }
        } catch {
            notify('error', 'Could not submit OTP. Please try again.');
            setOmariOtp(prev => prev ? { ...prev, submitting: false } : null);
        }
    };

    // Per-row file + explicit id. The old version shared one file input
    // across every pending deposit and read transaction_id from form state
    // right after setData (async), so the first submit sent an empty id.
    const [proofFiles, setProofFiles] = useState<Record<number, File | null>>({});
    const [proofSubmitting, setProofSubmitting] = useState<number | null>(null);

    const submitProof = (txId: number) => {
        const file = proofFiles[txId];
        if (!file) {
            notify('error', t('wallet_failed_submit_proof'));
            return;
        }
        setProofSubmitting(txId);
        router.post(route('wallet.submit-proof'), { transaction_id: txId, proof_file: file }, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                notify('success', t('wallet_proof_submitted'));
                setProofFiles((f) => ({ ...f, [txId]: null }));
            },
            onError: () => notify('error', t('wallet_failed_submit_proof')),
            onFinish: () => setProofSubmitting(null),
        });
    };

    const submitWithdrawal = (e: React.FormEvent) => {
        e.preventDefault();
        withdrawalForm.post(route('wallet.withdraw'), {
            preserveScroll: true,
            onSuccess: () => { withdrawalForm.reset(); setShowWithdraw(false); },
        });
    };

    const pendingManualDeposits = (transactions.data ?? []).filter(
        (tx) => tx.type === 'deposit' && tx.status === 'pending' && !tx.is_gateway && !gatewaySet.has(tx.method ?? ''),
    );

    const MethodButton = ({ k, label }: { k: string; label: string }) => {
        const Icon = methodIcons[k] || FaRegCreditCard;
        const selected = depositForm.data.method === k;
        return (
            <button
                type="button"
                onClick={() => depositForm.setData('method', k)}
                aria-pressed={selected}
                className={cn(
                    'flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-sm font-medium transition',
                    selected ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300',
                )}
            >
                <Icon className={cn('h-4 w-4 shrink-0', selected ? 'text-emerald-700' : 'text-zinc-400')} />
                <span className="truncate">{label}</span>
            </button>
        );
    };

    return (
        <AuthenticatedLayout>
            <Head title={t('nav_wallet')} />

            {toast && (
                <div className="fixed right-4 top-20 z-[120] max-w-sm" role="status">
                    <div className={cn('rounded-xl border px-4 py-3 text-sm font-medium shadow-lg',
                        toast.kind === 'success' ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : toast.kind === 'error' ? 'border-red-200 bg-red-50 text-red-700'
                                : 'border-sky-200 bg-sky-50 text-sky-800')}>
                        {toast.message}
                    </div>
                </div>
            )}

            {pollingTxId && (
                <div className="fixed bottom-24 left-1/2 z-[120] -translate-x-1/2 lg:bottom-6" role="status">
                    <div className="flex items-center gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-sm font-medium text-sky-800 shadow-lg">
                        <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none"><circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" /><path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8z" /></svg>
                        {t('wallet_waiting_confirmation')}
                    </div>
                </div>
            )}

            <Modal open={!!innbucksData} onClose={() => setInnbucksData(null)} title={t('wallet_innbucks_title')} size="sm">
                {innbucksData && (
                    <div className="space-y-4">
                        <p className="text-sm text-zinc-600">{t('wallet_innbucks_body')}</p>
                        <button type="button" onClick={() => copy(innbucksData.authorizationCode)} className="w-full rounded-xl bg-zinc-900 p-5 text-center">
                            <span className="block select-all font-mono text-3xl font-bold tracking-[0.2em] text-emerald-400">{innbucksData.authorizationCode}</span>
                            {innbucksData.authorizationExpires && <span className="mt-1 block text-xs text-zinc-400">{t('wallet_expires', { time: innbucksData.authorizationExpires })}</span>}
                        </button>
                        {innbucksData.qrUrl && <img src={innbucksData.qrUrl} alt="InnBucks QR" className="mx-auto h-40 w-40 rounded-xl border border-zinc-100" />}
                        <a href={innbucksData.deepLink} className={cn(btn.primary, 'w-full')}>{t('wallet_open_innbucks')}</a>
                        <button type="button" onClick={() => setInnbucksData(null)} className={cn(btn.secondary, 'w-full')}>{t('wallet_close_tracking')}</button>
                    </div>
                )}
            </Modal>

            <Modal open={!!omariOtp} onClose={() => !omariOtp?.submitting && setOmariOtp(null)} title={t('wallet_omari_title')} size="sm">
                {omariOtp && (
                    <div className="space-y-4">
                        <p className="text-sm text-zinc-600">{t('wallet_omari_body')}</p>
                        {omariOtp.reference && (
                            <p className="rounded-xl bg-zinc-50 px-4 py-2 text-center text-sm text-zinc-600">{t('wallet_otp_reference')}: <strong className="text-zinc-900">{omariOtp.reference}</strong></p>
                        )}
                        <input
                            type="text" inputMode="numeric" pattern="[0-9]*" maxLength={8} autoFocus
                            aria-label={t('wallet_otp')}
                            value={omariOtp.otp}
                            onChange={(e) => setOmariOtp((prev) => prev ? { ...prev, otp: e.target.value } : null)}
                            className={cn(inputClass, 'text-center font-mono text-xl tracking-[0.3em]')}
                        />
                        <button type="button" onClick={submitOmariOtpHandler} disabled={omariOtp.submitting || !omariOtp.otp.trim()} className={cn(btn.primary, 'w-full')}>
                            {omariOtp.submitting ? t('wallet_submitting') : t('wallet_confirm_payment')}
                        </button>
                    </div>
                )}
            </Modal>

            <PageHeader
                title={t('nav_wallet')}
                subtitle={t('wallet_subtitle')}
                actions={isMarketer && (
                    <button type="button" onClick={() => setShowWithdraw(true)} className={btn.secondary}>
                        <FiMinus className="h-4 w-4" /> {t('wallet_cash_out')}
                    </button>
                )}
            />

            <div className="rounded-2xl bg-zinc-900 p-6 text-white">
                <p className="text-sm text-zinc-400">{t('dash_balance')}</p>
                <p className="mt-1 text-4xl font-bold tracking-tight">{formatUSD(Number(user.balance || 0))}</p>
                <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-white/10 pt-4 text-sm sm:grid-cols-4">
                    <div><dt className="text-zinc-400">{t('wallet_total_deposited')}</dt><dd className="font-semibold">{formatUSD(Number(totals.deposited))}</dd></div>
                    <div><dt className="text-zinc-400">{t('wallet_total_spent')}</dt><dd className="font-semibold">{formatUSD(Number(totals.spent))}</dd></div>
                    {(isMarketer || Number(totals.contract_earnings) > 0) && <div><dt className="text-zinc-400">{t('wallet_earnings')}</dt><dd className="font-semibold">{formatUSD(Number(totals.contract_earnings))}</dd></div>}
                    {(isMarketer || Number(totals.withdrawn) > 0) && <div><dt className="text-zinc-400">{t('wallet_withdrawn')}</dt><dd className="font-semibold">{formatUSD(Number(totals.withdrawn))}</dd></div>}
                </dl>
            </div>

            <div className="mt-6 grid gap-6 lg:grid-cols-5">
                {/* DOM order is the mobile order (proofs, add money, history);
                    on desktop add money is pinned to the right column. */}
                {pendingManualDeposits.length > 0 && (
                    <div className="min-w-0 lg:col-span-3 lg:col-start-1">
                        <Panel title={t('wallet_proof_title')} description={t('wallet_proof_subtitle')} className="border-amber-300 bg-amber-50/40">
                            <ul className="space-y-4">
                                {pendingManualDeposits.map((tx) => (
                                    <li key={tx.id} className="rounded-xl border border-amber-200 bg-white p-4">
                                        <div className="flex items-start justify-between gap-3">
                                            <div>
                                                <p className="font-medium text-zinc-900">{t('wallet_proof_row', { amount: formatUSD(Number(tx.amount)), method: tx.method ?? '' })}</p>
                                                <p className="text-xs text-zinc-500">{new Date(tx.created_at).toLocaleString()}{tx.reference_code ? ` · ${tx.reference_code}` : ''}</p>
                                            </div>
                                            <Badge tone="amber">{t('wallet_awaiting_proof')}</Badge>
                                        </div>
                                        <form onSubmit={(e) => { e.preventDefault(); submitProof(tx.id); }} className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
                                            <label className="flex flex-1 cursor-pointer items-center gap-2 rounded-xl border border-dashed border-amber-300 px-3 py-2.5 text-sm text-zinc-600 hover:border-amber-400">
                                                <FiUpload className="h-4 w-4 shrink-0 text-amber-700" />
                                                <span className="truncate">{proofFiles[tx.id]?.name ?? t('wallet_choose_screenshot')}</span>
                                                <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only"
                                                    onChange={(e) => setProofFiles((f) => ({ ...f, [tx.id]: e.target.files?.[0] ?? null }))} />
                                            </label>
                                            <button type="submit" disabled={!proofFiles[tx.id] || proofSubmitting === tx.id} className={btn.primary}>
                                                {proofSubmitting === tx.id ? t('wallet_submitting') : t('wallet_send_proof')}
                                            </button>
                                        </form>
                                        <p className="mt-1.5 text-xs text-zinc-500">{t('wallet_proof_hint')}</p>
                                    </li>
                                ))}
                            </ul>
                        </Panel>
                    </div>
                )}
                <div className="min-w-0 lg:col-span-2 lg:col-start-4 lg:row-span-2 lg:row-start-1">
                    <Panel title={t('wallet_add_money')} className="lg:sticky lg:top-24">
                        <form onSubmit={submitDeposit} className="space-y-5">
                            {onlineMethods.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-medium text-zinc-800">{t('wallet_pay_online')} <span className="font-normal text-zinc-500">· {t('wallet_instant')}</span></p>
                                    <div className="grid grid-cols-2 gap-2">{onlineMethods.map(([k, l]) => <MethodButton key={k} k={k} label={l} />)}</div>
                                </div>
                            )}
                            {manualMethods.length > 0 && (
                                <div>
                                    <p className="mb-2 text-sm font-medium text-zinc-800">
                                        {t('wallet_pay_manually')} <span className="font-normal text-zinc-500">· {t('wallet_manual_hint')}</span>
                                        {bonusPercent > 0 && <span className="ml-1"><Badge tone="green">+{bonusPercent}%</Badge></span>}
                                    </p>
                                    <div className="grid grid-cols-2 gap-2">{manualMethods.map(([k, l]) => <MethodButton key={k} k={k} label={l} />)}</div>
                                </div>
                            )}

                            <Field label={t('wallet_amount_usd')} htmlFor="deposit-amount" error={depositForm.errors.amount}>
                                <input id="deposit-amount" type="number" step="0.01" min="1" required inputMode="decimal"
                                    value={depositForm.data.amount} onChange={(e) => depositForm.setData('amount', e.target.value)} className={inputClass} />
                                <div className="mt-2 flex flex-wrap gap-2">
                                    {QUICK_AMOUNTS.map((a) => (
                                        <button key={a} type="button" onClick={() => depositForm.setData('amount', String(a))}
                                            className={cn('rounded-lg border px-3 py-1 text-sm font-medium', depositForm.data.amount === String(a) ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300')}>
                                            ${a}
                                        </button>
                                    ))}
                                </div>
                            </Field>

                            {isPaynowMethod ? (
                                depositForm.data.method !== 'paynow' ? (
                                    <Field label={t('wallet_mobile_number')} htmlFor="deposit-phone"
                                        hint={depositForm.data.method === 'innbucks' ? t('wallet_innbucks_hint') : depositForm.data.method === 'omari' ? t('wallet_omari_hint') : t('wallet_ussd_hint')}>
                                        <input id="deposit-phone" type="tel" required inputMode="tel" placeholder="0771234567"
                                            value={depositForm.data.phone} onChange={(e) => depositForm.setData('phone', e.target.value)} className={inputClass} />
                                    </Field>
                                ) : (
                                    <p className="flex gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900"><FiInfo className="mt-0.5 h-4 w-4 shrink-0" /> {t('wallet_paynow_redirect')}</p>
                                )
                            ) : (
                                <>
                                    {bonusPreview !== null && (
                                        <p className="rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                                            {t('wallet_bonus_preview', { amount: formatUSD(depositAmount), bonus: formatUSD(bonusPreview) })}
                                        </p>
                                    )}
                                    {chosenDetails ? (
                                        <div className="space-y-2 rounded-xl border border-zinc-200 bg-zinc-50 p-4 text-sm">
                                            <p className="font-medium text-zinc-900">{t('wallet_send_to', { method: chosenDetails.label })}</p>
                                            {chosenDetails.account_name && <p className="text-zinc-600">{t('wallet_account_name')}: <strong className="text-zinc-900">{chosenDetails.account_name}</strong></p>}
                                            {chosenDetails.account_number && (
                                                <button type="button" onClick={() => copy(chosenDetails.account_number!)} className="flex w-full items-center justify-between gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-left">
                                                    <span className="break-all font-mono font-semibold text-zinc-900">{chosenDetails.account_number}</span>
                                                    <FiCopy className="h-4 w-4 shrink-0 text-zinc-400" />
                                                </button>
                                            )}
                                            {chosenDetails.instructions && <p className="whitespace-pre-line text-zinc-600">{chosenDetails.instructions}</p>}
                                        </div>
                                    ) : (
                                        <p className="text-sm text-zinc-500">{t('wallet_no_details')}</p>
                                    )}
                                    <ol className="list-decimal space-y-1 pl-5 text-sm text-zinc-600">
                                        <li>{t('wallet_manual_step1')}</li>
                                        <li>{t('wallet_manual_step2')}</li>
                                        <li>{t('wallet_manual_step3')}</li>
                                    </ol>
                                </>
                            )}

                            <button type="submit" disabled={depositForm.processing} className={cn(btn.primary, 'w-full py-3')}>
                                {isPaynowMethod ? t('wallet_pay_now_cta') : t('wallet_manual_cta')}
                            </button>
                        </form>
                    </Panel>
                </div>
                <div className="min-w-0 lg:col-span-3 lg:col-start-1">
                    <Panel title={t('wallet_history')} bodyClassName="p-0">
                        {(transactions.data ?? []).length === 0 ? (
                            <div className="p-5"><Empty text={t('dash_tx_empty')} /></div>
                        ) : (
                            <ul className="divide-y divide-zinc-100">
                                {transactions.data.map((tx) => {
                                    const u = tx.status ? unsettled[tx.status] : undefined;
                                    const amount = Number(tx.amount);
                                    const incoming = amount >= 0;
                                    return (
                                        <li key={tx.id} className="flex items-center gap-3 px-5 py-3">
                                            <span className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
                                                u ? (u.tone === 'red' ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-700') : incoming ? 'bg-emerald-50 text-emerald-700' : 'bg-zinc-100 text-zinc-600')}>
                                                {u ? <FiClock className="h-4 w-4" /> : incoming ? <FiArrowDownLeft className="h-4 w-4" /> : <FiArrowUpRight className="h-4 w-4" />}
                                            </span>
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2">
                                                    <p className="truncate text-sm font-medium text-zinc-900">{tx.description || tx.type.replace(/_/g, ' ')}</p>
                                                    {u && <Badge tone={u.tone}>{t(u.key)}</Badge>}
                                                </div>
                                                <p className="truncate text-xs text-zinc-500">
                                                    {new Date(tx.created_at).toLocaleDateString()} · {tx.type.replace(/_/g, ' ')}
                                                    {tx.reference_code && <span className="font-mono"> · {tx.reference_code}</span>}
                                                </p>
                                            </div>
                                            <span className={cn('shrink-0 text-sm font-semibold', u ? 'text-zinc-400 line-through' : incoming ? 'text-emerald-700' : 'text-zinc-900')}>
                                                {incoming ? '+' : '−'}{formatUSD(Math.abs(amount))}
                                            </span>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </Panel>
                </div>
            </div>

            <Modal open={showWithdraw} onClose={() => setShowWithdraw(false)} title={t('wallet_cash_out')}>
                <form onSubmit={submitWithdrawal} className="space-y-4">
                    <p className="text-sm text-zinc-600">{t('wallet_withdraw_body', { balance: formatUSD(Number(user.balance || 0)) })}</p>
                    <Field label={t('wallet_withdraw_method')} htmlFor="wd-method" error={withdrawalForm.errors.method}>
                        <select id="wd-method" value={withdrawalForm.data.method} onChange={(e) => withdrawalForm.setData('method', e.target.value)} className={inputClass}>
                            <option value="ecocash">EcoCash</option>
                            <option value="innbucks">InnBucks</option>
                            <option value="bank">{t('wallet_bank_transfer')}</option>
                            <option value="paypal">PayPal</option>
                        </select>
                    </Field>
                    <Field label={t('wallet_amount_usd')} htmlFor="wd-amount" error={withdrawalForm.errors.amount}>
                        <input id="wd-amount" type="number" step="0.01" min="1" required inputMode="decimal" value={withdrawalForm.data.amount} onChange={(e) => withdrawalForm.setData('amount', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label={t('wallet_destination')} htmlFor="wd-ref" hint={t('wallet_destination_hint')} error={withdrawalForm.errors.reference}>
                        <input id="wd-ref" type="text" required value={withdrawalForm.data.reference} onChange={(e) => withdrawalForm.setData('reference', e.target.value)} className={inputClass} />
                    </Field>
                    <button type="submit" disabled={withdrawalForm.processing} className={cn(btn.primary, 'w-full')}>{t('wallet_request_withdrawal')}</button>
                </form>
            </Modal>
        </AuthenticatedLayout>
    );
}

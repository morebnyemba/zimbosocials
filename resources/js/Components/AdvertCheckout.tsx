import { Field, btn, inputClass } from '@/Components/app/ui';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiCheckCircle, FiCopy, FiLock, FiPhoneCall, FiSmartphone } from 'react-icons/fi';

/**
 * Pay for an advert straight away, signed in or not.
 *
 * Manual methods (the admin's payment details): the booking is created, the
 * customer sends the money, uploads proof, and our team approves it.
 * Gateway methods (only when enabled): Paynow express or Paynow's own page,
 * confirmed automatically.
 *
 * A guest also gives name, email and WhatsApp number; the server creates
 * their account and signs them in once the payment is confirmed.
 */

export interface CheckoutMethod {
    key: string;
    label: string;
    kind: 'manual' | 'gateway';
}

export interface CheckoutBrief {
    package: string;
    extra_budget_per_day: number;
    promoting: string;
    target_link: string;
    target_audience: string;
}

interface ManualPayment {
    method: string;
    label: string;
    account_name: string | null;
    account_number: string | null;
    instructions: string | null;
    ussd: string | null;
    amount: number;
    reference: string;
    proof_submitted: boolean;
}

type Stage =
    | { kind: 'form' }
    | { kind: 'waiting'; statusUrl: string; phone: string }
    | { kind: 'innbucks'; statusUrl: string; code: string; deepLink: string; qrUrl: string }
    | { kind: 'manual'; statusUrl: string; proofUrl: string; manual: ManualPayment }
    | { kind: 'review'; statusUrl: string }
    | { kind: 'failed'; message: string };

const csrf = () => (document.head.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content ?? '';
const POLL_MS = 4000;
const POLL_MAX = 60; // ~4 minutes for a phone approval
const REVIEW_POLL_MS = 15000;
const REVIEW_POLL_MAX = 240; // ~1 hour while a person checks the payment

const proofUrlFor = (statusUrl: string) => statusUrl.replace(/\/status$/, '/proof');

function CopyValue({ value }: { value: string }) {
    const { t } = useTranslation();
    const [done, setDone] = useState(false);
    return (
        <button type="button" onClick={() => navigator.clipboard?.writeText(value).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })}
            className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:underline">
            <FiCopy className="h-3 w-3" /> {done ? t('adco_copied') : t('adco_copy')}
        </button>
    );
}

export function AdvertCheckout({ guest, brief, total, money, methods, resume, onErrors }: {
    guest: boolean;
    brief: CheckoutBrief;
    total: number;
    money: (n: number) => string;
    methods: CheckoutMethod[];
    resume?: { booking_id: number; status_url: string } | null;
    onErrors?: (errors: Record<string, string>) => void;
}) {
    const { t } = useTranslation();
    const [form, setForm] = useState({ name: '', email: '', whatsapp: '', method: methods[0]?.key ?? '', pay_phone: '' });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [stage, setStage] = useState<Stage>(resume ? { kind: 'waiting', statusUrl: resume.status_url, phone: '' } : { kind: 'form' });
    const [slow, setSlow] = useState(false);
    const [proof, setProof] = useState<{ file: File | null; reference: string }>({ file: null, reference: '' });
    const timer = useRef<number | null>(null);

    const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
    const chosen = methods.find((m) => m.key === form.method);
    const isManual = chosen?.kind === 'manual';
    const pushToPhone = chosen?.kind === 'gateway' && (form.method === 'ecocash' || form.method === 'onemoney');

    /** Apply a status response: move to the matching stage, or leave. Returns true when polling should stop. */
    function apply(data: any, statusUrl: string): boolean {
        if (data.status === 'paid') {
            router.visit(data.redirect);
            return true;
        }
        if (data.status === 'failed') {
            setStage({ kind: 'failed', message: data.message || t('adco_failed') });
            return true;
        }
        if (data.status === 'awaiting_proof' && data.manual) {
            setStage((s) => (s.kind === 'manual' ? s : { kind: 'manual', statusUrl, proofUrl: proofUrlFor(statusUrl), manual: data.manual }));
        } else if (data.status === 'review') {
            setStage((s) => (s.kind === 'review' ? s : { kind: 'review', statusUrl }));
        }
        return false;
    }

    // Poll the booking until the payment is confirmed or fails.
    const statusUrl = stage.kind === 'form' || stage.kind === 'failed' ? null : stage.statusUrl;
    const manualStage = stage.kind === 'manual' || stage.kind === 'review';
    useEffect(() => {
        if (!statusUrl) return;
        const every = manualStage ? REVIEW_POLL_MS : POLL_MS;
        const max = manualStage ? REVIEW_POLL_MAX : POLL_MAX;
        let attempts = 0;
        let cancelled = false;
        const tick = async () => {
            attempts++;
            try {
                const res = await fetch(statusUrl, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
                const data = await res.json();
                if (cancelled || apply(data, statusUrl)) return;
            } catch {
                // network blip: keep polling
            }
            if (attempts === 20 && !manualStage) setSlow(true);
            if (attempts < max && !cancelled) timer.current = window.setTimeout(tick, every);
        };
        // A resumed checkout learns its state right away; others give the phone a moment.
        timer.current = window.setTimeout(tick, stage.kind === 'waiting' && !stage.phone ? 0 : every);
        return () => {
            cancelled = true;
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [statusUrl, manualStage]);

    function showErrors(data: any, fallbackField: string) {
        const errs: Record<string, string> = {};
        Object.entries((data.errors ?? {}) as Record<string, string[]>).forEach(([k, v]) => (errs[k] = v[0]));
        if (!Object.keys(errs).length) errs[fallbackField] = data.message || t('adco_failed');
        setErrors(errs);
        onErrors?.(errs);
    }

    async function pay(e: React.FormEvent) {
        e.preventDefault();
        setBusy(true);
        setErrors({});
        onErrors?.({});
        try {
            const res = await fetch(route('advertise.checkout'), {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrf() },
                body: JSON.stringify({
                    ...brief,
                    method: form.method,
                    pay_phone: pushToPhone ? form.pay_phone || form.whatsapp : null,
                    ...(guest ? { name: form.name, email: form.email, whatsapp: form.whatsapp } : {}),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                showErrors(data, 'method');
                return;
            }
            if (data.flow === 'manual' && data.manual) {
                setStage({ kind: 'manual', statusUrl: data.status_url, proofUrl: proofUrlFor(data.status_url), manual: data.manual });
                return;
            }
            if (data.flow === 'redirect' && data.redirect_url) {
                window.location.href = data.redirect_url;
                return;
            }
            if (data.flow === 'innbucks_authcode') {
                setStage({ kind: 'innbucks', statusUrl: data.status_url, code: data.authorization_code, deepLink: data.deep_link, qrUrl: data.qr_url });
                return;
            }
            setStage({ kind: 'waiting', statusUrl: data.status_url, phone: form.pay_phone || form.whatsapp });
        } catch {
            setErrors({ method: t('adco_failed') });
        } finally {
            setBusy(false);
        }
    }

    async function sendProof(e: React.FormEvent) {
        e.preventDefault();
        if (stage.kind !== 'manual' || !proof.file) return;
        setBusy(true);
        setErrors({});
        try {
            const body = new FormData();
            body.append('proof_file', proof.file);
            if (proof.reference) body.append('reference', proof.reference);
            const res = await fetch(stage.proofUrl, {
                method: 'POST',
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-TOKEN': csrf() },
                body,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                showErrors(data, 'proof_file');
                return;
            }
            apply(data, stage.statusUrl);
        } catch {
            setErrors({ proof_file: t('adco_failed') });
        } finally {
            setBusy(false);
        }
    }

    if (stage.kind === 'manual') {
        const m = stage.manual;
        return (
            <div className="mt-4 space-y-3">
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950">
                    <p className="font-semibold">{t('adco_manual_title', { amount: money(m.amount), method: m.label })}</p>
                    <dl className="mt-3 space-y-2">
                        {m.account_name && (
                            <div><dt className="text-xs text-emerald-800">{t('adco_manual_account')}</dt><dd className="font-semibold">{m.account_name}</dd></div>
                        )}
                        {m.account_number && (
                            <div>
                                <dt className="text-xs text-emerald-800">{t('adco_manual_number')}</dt>
                                <dd className="flex items-center justify-between gap-2"><span className="font-mono text-base font-bold">{m.account_number}</span><CopyValue value={m.account_number} /></dd>
                            </div>
                        )}
                        <div>
                            <dt className="text-xs text-emerald-800">{t('adco_manual_amount')}</dt>
                            <dd className="font-mono text-base font-bold">{money(m.amount)}</dd>
                        </div>
                        <div>
                            <dt className="text-xs text-emerald-800">{t('adco_manual_ref')}</dt>
                            <dd className="flex items-center justify-between gap-2"><span className="font-mono text-base font-bold">{m.reference}</span><CopyValue value={m.reference} /></dd>
                            <dd className="text-xs text-emerald-800">{t('adco_manual_ref_hint')}</dd>
                        </div>
                    </dl>
                    {m.ussd && (
                        <a href={`tel:${m.ussd.replace(/#/g, '%23')}`} className={cn(btn.primary, 'mt-3 w-full gap-2')}>
                            <FiPhoneCall className="h-4 w-4" /> {t('adco_manual_dial', { code: m.ussd })}
                        </a>
                    )}
                    {m.instructions && <p className="mt-3 whitespace-pre-line text-emerald-900">{m.instructions}</p>}
                </div>

                <form onSubmit={sendProof} className="space-y-3">
                    <Field label={t('adco_proof_label')} htmlFor="co-proof" error={errors.proof_file}>
                        <input id="co-proof" type="file" accept="image/jpeg,image/png,image/webp" required
                            onChange={(e) => setProof((p) => ({ ...p, file: e.target.files?.[0] ?? null }))}
                            className="block w-full text-sm text-zinc-700 file:mr-3 file:rounded-lg file:border-0 file:bg-zinc-100 file:px-3 file:py-2 file:text-sm file:font-medium" />
                    </Field>
                    <Field label={t('adco_proof_ref')} htmlFor="co-proof-ref" error={errors.reference} hint={t('adco_proof_ref_hint')}>
                        <input id="co-proof-ref" maxLength={60} value={proof.reference} onChange={(e) => setProof((p) => ({ ...p, reference: e.target.value }))} className={inputClass} />
                    </Field>
                    <button type="submit" disabled={busy || !proof.file} className={cn(btn.primary, 'w-full py-3')}>
                        {busy ? t('processing_btn') : t('adco_proof_btn')}
                    </button>
                    <p className="text-xs text-zinc-500">{t('adco_manual_later')}</p>
                </form>
            </div>
        );
    }

    if (stage.kind === 'review') {
        return (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status" aria-live="polite">
                <p className="flex items-center gap-2 font-semibold"><FiCheckCircle className="h-4 w-4" /> {t('adco_review_title')}</p>
                <p className="mt-1.5 leading-relaxed">{t('adco_review_body')}</p>
            </div>
        );
    }

    if (stage.kind === 'waiting') {
        return (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-950" role="status" aria-live="polite">
                <p className="flex items-center gap-2 font-semibold"><FiSmartphone className="h-4 w-4 animate-pulse" /> {t('adco_waiting_title')}</p>
                <p className="mt-1.5 leading-relaxed">{stage.phone ? t('adco_waiting_body', { phone: stage.phone }) : t('adco_waiting_resume')}</p>
                {slow && <p className="mt-2 text-emerald-800">{t('adco_still_waiting')}</p>}
            </div>
        );
    }

    if (stage.kind === 'innbucks') {
        return (
            <div className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-center text-sm text-emerald-950" role="status" aria-live="polite">
                <p className="font-semibold">{t('adco_innbucks_title')}</p>
                <p className="mt-1">{t('adco_innbucks_body')}</p>
                <p className="mt-3 font-mono text-2xl font-bold tracking-widest">{stage.code}</p>
                {stage.qrUrl && <img src={stage.qrUrl} alt="" className="mx-auto mt-3 h-36 w-36 rounded-lg bg-white p-2" />}
                <a href={stage.deepLink} className={cn(btn.primary, 'mt-3 w-full')}>{t('adco_innbucks_open')}</a>
                {slow && <p className="mt-2 text-emerald-800">{t('adco_still_waiting')}</p>}
            </div>
        );
    }

    if (methods.length === 0) {
        return <p className="mt-4 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900">{t('adco_no_methods')}</p>;
    }

    return (
        <form onSubmit={pay} className="mt-4 space-y-3">
            {stage.kind === 'failed' && (
                <p className="flex gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-800"><FiAlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{stage.message}</p>
            )}

            {guest && (
                <>
                    <p className="text-sm text-zinc-600">{t('adco_guest_intro')}</p>
                    <Field label={t('adco_name')} htmlFor="co-name" error={errors.name}>
                        <input id="co-name" required autoComplete="name" maxLength={100} value={form.name} onChange={(e) => set('name', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label={t('adco_email')} htmlFor="co-email" error={errors.email}>
                        <input id="co-email" type="email" required autoComplete="email" value={form.email} onChange={(e) => set('email', e.target.value)} className={inputClass} />
                    </Field>
                    <Field label={t('adco_whatsapp')} htmlFor="co-wa" error={errors.whatsapp} hint={t('adco_whatsapp_hint')}>
                        <input id="co-wa" type="tel" required inputMode="tel" autoComplete="tel" placeholder="0771234567" value={form.whatsapp} onChange={(e) => set('whatsapp', e.target.value)} className={inputClass} />
                    </Field>
                </>
            )}

            <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-zinc-800">{t('adco_method')}</legend>
                <div className="grid grid-cols-2 gap-2">
                    {methods.map((m) => (
                        <button key={m.key} type="button" aria-pressed={form.method === m.key} onClick={() => set('method', m.key)}
                            className={cn('rounded-xl border px-3 py-2.5 text-sm font-medium transition', form.method === m.key ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300')}>
                            {m.label}
                        </button>
                    ))}
                </div>
                {errors.method && <p className="mt-2 text-sm text-red-600">{errors.method}</p>}
            </fieldset>

            {pushToPhone && (
                <Field label={t('adco_pay_phone')} htmlFor="co-pay" error={errors.pay_phone} hint={guest ? t('adco_pay_phone_hint') : undefined}>
                    <input id="co-pay" type="tel" inputMode="tel" required={!guest} placeholder={guest && form.whatsapp ? form.whatsapp : '0771234567'}
                        value={form.pay_phone} onChange={(e) => set('pay_phone', e.target.value)} className={inputClass} />
                </Field>
            )}
            {!pushToPhone && errors.pay_phone && <p className="text-sm text-red-600">{errors.pay_phone}</p>}
            {errors.package && <p className="text-sm text-red-600">{errors.package}</p>}
            {errors.extra_budget_per_day && <p className="text-sm text-red-600">{errors.extra_budget_per_day}</p>}

            <button type="submit" disabled={busy || total <= 0 || !chosen} className={cn(btn.primary, 'w-full py-3')}>
                {busy ? t('processing_btn') : isManual ? t('adco_manual_btn', { amount: money(total) }) : t('adco_pay_btn', { amount: money(total) })}
            </button>
            <p className="flex items-center gap-1.5 text-xs text-zinc-500">
                <FiLock className="h-3 w-3" /> {isManual ? t('adco_manual_note') : t('adco_secure_note')}
            </p>
            {guest && (
                <p className="text-xs text-zinc-500">
                    <Link href={route('login')} className="font-medium text-emerald-700 hover:underline">{t('adco_have_account')}</Link>
                </p>
            )}
        </form>
    );
}

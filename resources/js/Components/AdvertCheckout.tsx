import { Field, btn, inputClass } from '@/Components/app/ui';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { FiAlertCircle, FiLock, FiSmartphone } from 'react-icons/fi';

/**
 * Pay for an advert straight away (EcoCash, OneMoney, InnBucks or Paynow's own
 * page), signed in or not. A guest also gives name, email and WhatsApp number;
 * the server creates their account and signs them in once the payment clears.
 */

type Method = 'ecocash' | 'onemoney' | 'innbucks' | 'paynow';

const METHOD_LABEL: Record<Method, string> = {
    ecocash: 'EcoCash',
    onemoney: 'OneMoney',
    innbucks: 'InnBucks',
    paynow: '',
};

export interface CheckoutBrief {
    package: string;
    extra_budget_per_day: number;
    promoting: string;
    target_link: string;
    target_audience: string;
}

type Stage =
    | { kind: 'form' }
    | { kind: 'waiting'; statusUrl: string; phone: string }
    | { kind: 'innbucks'; statusUrl: string; code: string; deepLink: string; qrUrl: string }
    | { kind: 'failed'; message: string };

const csrf = () => (document.head.querySelector('meta[name="csrf-token"]') as HTMLMetaElement | null)?.content ?? '';
const POLL_MS = 4000;
const POLL_MAX = 60; // ~4 minutes

export function AdvertCheckout({ guest, brief, total, money, methods, resume, onErrors }: {
    guest: boolean;
    brief: CheckoutBrief;
    total: number;
    money: (n: number) => string;
    methods: string[];
    resume?: { booking_id: number; status_url: string } | null;
    onErrors?: (errors: Record<string, string>) => void;
}) {
    const { t } = useTranslation();
    const available = (['ecocash', 'onemoney', 'innbucks', 'paynow'] as Method[]).filter((m) => methods.includes(m));
    const [form, setForm] = useState({ name: '', email: '', whatsapp: '', method: (available[0] ?? 'ecocash') as Method, pay_phone: '' });
    const [errors, setErrors] = useState<Record<string, string>>({});
    const [busy, setBusy] = useState(false);
    const [stage, setStage] = useState<Stage>(resume ? { kind: 'waiting', statusUrl: resume.status_url, phone: '' } : { kind: 'form' });
    const [slow, setSlow] = useState(false);
    const timer = useRef<number | null>(null);

    const set = (k: keyof typeof form, v: string) => setForm((f) => ({ ...f, [k]: v }));
    const mobile = form.method !== 'paynow';

    // Poll the booking until the payment clears or fails.
    const statusUrl = stage.kind === 'waiting' || stage.kind === 'innbucks' ? stage.statusUrl : null;
    useEffect(() => {
        if (!statusUrl) return;
        let attempts = 0;
        let cancelled = false;
        const tick = async () => {
            attempts++;
            try {
                const res = await fetch(statusUrl, { headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' } });
                const data = await res.json();
                if (cancelled) return;
                if (data.status === 'paid') {
                    router.visit(data.redirect);
                    return;
                }
                if (data.status === 'failed') {
                    setStage({ kind: 'failed', message: data.message || t('adco_failed') });
                    return;
                }
            } catch {
                // network blip: keep polling
            }
            if (attempts === 20) setSlow(true);
            if (attempts < POLL_MAX && !cancelled) timer.current = window.setTimeout(tick, POLL_MS);
        };
        timer.current = window.setTimeout(tick, POLL_MS);
        return () => {
            cancelled = true;
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [statusUrl]);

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
                    pay_phone: mobile ? form.pay_phone || form.whatsapp : null,
                    ...(guest ? { name: form.name, email: form.email, whatsapp: form.whatsapp } : {}),
                }),
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data.success) {
                const errs: Record<string, string> = {};
                Object.entries((data.errors ?? {}) as Record<string, string[]>).forEach(([k, v]) => (errs[k] = v[0]));
                if (!Object.keys(errs).length) errs.pay_phone = data.message || t('adco_failed');
                setErrors(errs);
                onErrors?.(errs);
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
            setErrors({ pay_phone: t('adco_failed') });
        } finally {
            setBusy(false);
        }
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
                    {available.map((m) => (
                        <button key={m} type="button" aria-pressed={form.method === m} onClick={() => set('method', m)}
                            className={cn('rounded-xl border px-3 py-2.5 text-sm font-medium transition', form.method === m ? 'border-emerald-600 bg-emerald-50 text-emerald-900 ring-1 ring-emerald-600' : 'border-zinc-200 text-zinc-700 hover:border-zinc-300')}>
                            {m === 'paynow' ? t('adco_method_paynow') : METHOD_LABEL[m]}
                        </button>
                    ))}
                </div>
            </fieldset>

            {mobile && form.method !== 'innbucks' && (
                <Field label={t('adco_pay_phone')} htmlFor="co-pay" error={errors.pay_phone} hint={guest ? t('adco_pay_phone_hint') : undefined}>
                    <input id="co-pay" type="tel" inputMode="tel" required={!guest} placeholder={guest && form.whatsapp ? form.whatsapp : '0771234567'}
                        value={form.pay_phone} onChange={(e) => set('pay_phone', e.target.value)} className={inputClass} />
                </Field>
            )}
            {(!mobile || form.method === 'innbucks') && errors.pay_phone && <p className="text-sm text-red-600">{errors.pay_phone}</p>}
            {errors.package && <p className="text-sm text-red-600">{errors.package}</p>}
            {errors.extra_budget_per_day && <p className="text-sm text-red-600">{errors.extra_budget_per_day}</p>}

            <button type="submit" disabled={busy || total <= 0} className={cn(btn.primary, 'w-full py-3')}>
                {busy ? t('processing_btn') : t('adco_pay_btn', { amount: money(total) })}
            </button>
            <p className="flex items-center gap-1.5 text-xs text-zinc-500"><FiLock className="h-3 w-3" /> {t('adco_secure_note')}</p>
            {guest && (
                <p className="text-xs text-zinc-500">
                    <Link href={route('login')} className="font-medium text-emerald-700 hover:underline">{t('adco_have_account')}</Link>
                </p>
            )}
        </form>
    );
}

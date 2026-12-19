import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import MarketingLayout from '@/Layouts/MarketingLayout';
import { Container } from '@/Components/Marketing/Kit';
import { AdvertCheckout, CheckoutMethod } from '@/Components/AdvertCheckout';
import { Badge, Field, PageHeader, Panel, btn, inputClass } from '@/Components/app/ui';
import { PageProps } from '@/types';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { ReactNode, useState } from 'react';
import { FiAlertCircle, FiFilm, FiStar, FiTrendingUp } from 'react-icons/fi';
import { BudgetBreakdown, ExtraBudgetPicker } from '@/Components/AdvertBudget';
import { AdvertQuote, pickQuote } from '@/lib/advertQuote';

interface Package {
    key: string;
    label: string;
    days: number;
    price: number;
    includes_video: boolean;
    blurb: string;
    recommended?: boolean;
    quote: AdvertQuote;
    quotes: AdvertQuote[];
}

interface Campaign {
    id: number;
    label: string;
    status: 'pending_setup' | 'active' | 'completed' | 'cancelled' | string;
    promoting: string | null;
    total: number;
    ad_budget: number | null;
    booked_at: string | null;
    started_at: string | null;
    ends_at: string | null;
    results: { reach: number | null; impressions: number | null; clicks: number | null; messages: number | null; notes: string | null; captured_at: string | null } | null;
    video_pick: VideoPick | null;
}

interface VideoConcept { concept: number; title: string | null; hook: string | null; narration: string | null; call_to_action: string | null }
type VideoPick = { open: true; options: VideoConcept[] } | { open: false; chosen: VideoConcept };

/** 1-month plans: choose which of the two approved video scripts we produce. */
function VideoPickPanel({ bookingId, pick }: { bookingId: number; pick: VideoPick }) {
    const { t } = useTranslation();
    const [busy, setBusy] = useState<number | null>(null);
    if (!pick.open) {
        return (
            <p className="mt-4 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">
                <FiFilm className="mt-0.5 shrink-0" />
                {t('advertise_video_chosen', { title: pick.chosen.title ?? t('advertise_video_concept', { n: pick.chosen.concept }) })}
            </p>
        );
    }
    const choose = (concept: number) => {
        setBusy(concept);
        router.post(route('advertise.video-pick', bookingId), { concept }, { preserveScroll: true, onFinish: () => setBusy(null) });
    };
    return (
        <div className="mt-4 space-y-3 rounded-xl border border-violet-200 bg-violet-50/50 p-4">
            <div>
                <p className="flex items-center gap-2 font-semibold text-zinc-900"><FiFilm /> {t('advertise_video_pick_title')}</p>
                <p className="mt-1 text-sm text-zinc-600">{t('advertise_video_pick_body')}</p>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
                {pick.options.map((o) => (
                    <div key={o.concept} className="flex flex-col rounded-xl border border-zinc-200 bg-white p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">{t('advertise_video_concept', { n: o.concept })}</p>
                        {o.title && <p className="mt-1 font-semibold text-zinc-900">{o.title}</p>}
                        {o.hook && <p className="mt-1 text-sm italic text-zinc-600">“{o.hook}”</p>}
                        {o.narration && <p className="mt-2 whitespace-pre-line text-sm text-zinc-700">{o.narration}</p>}
                        {o.call_to_action && <p className="mt-2 text-sm font-medium text-zinc-800">{o.call_to_action}</p>}
                        <button type="button" disabled={busy !== null} onClick={() => choose(o.concept)}
                            className={cn(btn.primary, 'mt-3 w-full justify-center py-2 text-sm')}>
                            {busy === o.concept ? '…' : t('advertise_video_choose')}
                        </button>
                    </div>
                ))}
            </div>
        </div>
    );
}

interface Props extends PageProps {
    packages: Package[];
    recommended: string | null;
    campaigns: Campaign[];
    extraBudget: { options: number[]; fee_rate: number };
    checkout: { methods: CheckoutMethod[]; resume: { booking_id: number; status_url: string } | null };
    /** Plan (and extra daily budget) picked on a public plan card. */
    preselect?: { package: string; extra: number } | null;
}

const CAMPAIGN_STATUS: Record<string, { key: string; tone: 'amber' | 'green' | 'gray' | 'red' }> = {
    pending_setup: { key: 'advertise_status_setup', tone: 'amber' },
    active: { key: 'advertise_status_live', tone: 'green' },
    completed: { key: 'advertise_status_done', tone: 'gray' },
    cancelled: { key: 'advertise_status_cancelled', tone: 'red' },
};

const fmtDate = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '');

function CampaignCard({ c }: { c: Campaign }) {
    const { t } = useTranslation();
    const st = CAMPAIGN_STATUS[c.status] ?? { key: c.status, tone: 'gray' as const };
    const r = c.results;
    return (
        <div className="rounded-2xl border border-zinc-200 bg-white p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <p className="font-semibold text-zinc-900">{t('advertise_campaign_label', { label: c.label })}</p>
                    {c.promoting && <p className="mt-0.5 truncate text-sm text-zinc-500">{c.promoting}</p>}
                </div>
                <Badge tone={st.tone}>{t(st.key)}</Badge>
            </div>
            <p className="mt-1 text-xs text-zinc-500">
                {c.started_at ? t('advertise_runs', { start: fmtDate(c.started_at), end: fmtDate(c.ends_at) }) : t('advertise_booked_on', { date: fmtDate(c.booked_at) })}
            </p>
            {c.video_pick && c.status !== 'cancelled' && <VideoPickPanel bookingId={c.id} pick={c.video_pick} />}
            {r ? (
                <div className="mt-4">
                    <dl className="grid grid-cols-3 gap-2 text-center">
                        {([['reach', r.reach], ['clicks', r.clicks], ['messages', r.messages]] as const).map(([k, v]) => (
                            <div key={k} className="rounded-xl bg-zinc-50 py-3">
                                <dd className="text-lg font-bold text-zinc-900">{v === null ? '—' : v.toLocaleString()}</dd>
                                <dt className="text-xs text-zinc-500">{t(`advertise_metric_${k}`)}</dt>
                            </div>
                        ))}
                    </dl>
                    {r.notes && <p className="mt-3 whitespace-pre-line text-sm text-zinc-600">{r.notes}</p>}
                    <p className="mt-2 text-xs text-zinc-400">{t('advertise_results_updated', { date: fmtDate(r.captured_at) })}</p>
                </div>
            ) : (
                c.status !== 'cancelled' && (
                    <p className="mt-4 rounded-xl bg-zinc-50 p-3 text-sm text-zinc-500">
                        {c.status === 'pending_setup' ? t('advertise_results_setup') : t('advertise_results_pending')}
                    </p>
                )
            )}
        </div>
    );
}

/** Signed in: the dashboard shell. Guest: the public site, so booking needs no account. */
function Shell({ guest, children }: { guest: boolean; children: ReactNode }) {
    const { t } = useTranslation();
    if (!guest) return <AuthenticatedLayout>{children}</AuthenticatedLayout>;
    return (
        <MarketingLayout title={t('advertise_title')} description={t('advertise_subtitle')} seoPath="/advertise" seoImage="/images/og/advertising.jpg">
            <Container className="py-10 sm:py-14">{children}</Container>
        </MarketingLayout>
    );
}

export default function AdvertiseIndex({ auth, packages, recommended, campaigns = [], extraBudget, checkout, preselect }: Props) {
    const guest = !auth.user;
    const { t } = useTranslation();
    const { formatUSD } = useCurrency();
    const { data, setData, post, processing, errors } = useForm({
        package: preselect?.package ?? recommended ?? packages[0]?.key ?? '',
        promoting: '',
        target_link: '',
        target_audience: '',
        extra_budget_per_day: preselect?.extra ?? 0,
    });

    const chosen = packages.find((p) => p.key === data.package);
    const balance = Number(auth.user?.balance ?? 0);
    const feeRate = extraBudget?.fee_rate ?? 0;
    // Server-made quote for the chosen option; it re-quotes on submit anyway.
    const q = chosen ? pickQuote(chosen.quotes, chosen.quote, data.extra_budget_per_day) : null;
    const total = q ? q.total : 0;
    const shortfall = Math.max(0, Math.round((total - balance) * 100) / 100);
    const isInsufficient = shortfall > 0;
    // Signed in with enough balance: wallet first, pay-now on request.
    // Short of funds or a guest: pay now (a top-up stays one tap away).
    const [payNow, setPayNow] = useState(guest || isInsufficient || !!checkout?.resume);
    const showCheckout = guest || payNow || isInsufficient;
    const [checkoutErrors, setCheckoutErrors] = useState<Record<string, string>>({});

    function submit(e: React.SyntheticEvent) {
        e.preventDefault();
        if (!chosen || isInsufficient || showCheckout) return;
        post(route('advertise.store'), { preserveScroll: true });
    }

    const errs = { ...checkoutErrors, ...(errors as Record<string, string | undefined>) };

    return (
        <Shell guest={guest}>
            {!guest && <Head title={t('nav_advertise')} />}
            <PageHeader title={t('advertise_title')} subtitle={t('advertise_subtitle')} />

            {campaigns.length > 0 && (
                <section className="mb-8">
                    <h2 className="mb-3 font-semibold text-zinc-900">{t('advertise_my_campaigns')}</h2>
                    <div className="grid gap-4 md:grid-cols-2">
                        {campaigns.map((c) => <CampaignCard key={c.id} c={c} />)}
                    </div>
                </section>
            )}

            {/* A div, not a form: the checkout panel holds its own forms, and a
                nested form is dropped by the browser (its button would submit this one). */}
            <div className="grid gap-6 lg:grid-cols-5">
                <div className="min-w-0 space-y-6 lg:col-span-3">
                    <Panel title={t('advertise_step_package')}>
                        <div role="radiogroup" aria-label={t('advertise_step_package')} className="grid gap-3 sm:grid-cols-2">
                            {packages.map((pkg) => {
                                const selected = data.package === pkg.key;
                                return (
                                    <button
                                        key={pkg.key}
                                        type="button"
                                        role="radio"
                                        aria-checked={selected}
                                        onClick={() => setData('package', pkg.key)}
                                        className={cn('flex flex-col justify-start rounded-xl border p-4 text-left transition', selected ? 'border-emerald-600 bg-emerald-50/60 ring-1 ring-emerald-600' : 'border-zinc-200 hover:border-zinc-300')}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-semibold text-zinc-900">{pkg.label}</span>
                                            <span className="text-lg font-bold text-zinc-900">{formatUSD(Number(pkg.price))}</span>
                                        </div>
                                        <div className="mt-1 flex flex-wrap gap-1.5">
                                            {pkg.key === recommended && <Badge tone="green"><FiStar className="mr-1 h-3 w-3" />{t('advertise_most_popular')}</Badge>}
                                            {pkg.includes_video && <Badge tone="blue"><FiFilm className="mr-1 h-3 w-3" />{t('advertise_ai_video_tag')}</Badge>}
                                        </div>
                                        <p className="mt-2 text-sm leading-relaxed text-zinc-600">{pkg.blurb}</p>
                                        <p className="mt-2 text-xs font-medium text-zinc-500">
                                            {t('adb_card_line', { budget: formatUSD(pkg.quote.ad_budget), per_day: formatUSD(pkg.quote.budget_per_day) })}
                                        </p>
                                    </button>
                                );
                            })}
                        </div>
                        {errs.package && <p className="mt-3 flex items-center gap-1 text-sm text-red-600"><FiAlertCircle /> {errs.package}</p>}
                    </Panel>

                    {chosen && (extraBudget?.options.length ?? 0) > 0 && (
                        <Panel title={t('adb_boost_title')} description={t('adb_boost_sub', { per_day: formatUSD(chosen.quote.budget_per_day) })}>
                            <ExtraBudgetPicker quotes={chosen.quotes} base={chosen.quote} feeRate={feeRate} value={data.extra_budget_per_day}
                                onChange={(v) => setData('extra_budget_per_day', v)} money={formatUSD} />
                            {data.extra_budget_per_day > 0 && q && (
                                <p className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2.5 text-sm text-emerald-900">
                                    <FiTrendingUp className="h-4 w-4 shrink-0" />
                                    {t('adb_boost_result', { per_day: formatUSD(q.budget_per_day), budget: formatUSD(q.total_budget) })}
                                </p>
                            )}
                            {errs.extra_budget_per_day && <p className="mt-3 text-sm text-red-600">{errs.extra_budget_per_day}</p>}
                        </Panel>
                    )}

                    <Panel title={t('advertise_step_brief')} description={t('advertise_brief_optional')}>
                        <div className="space-y-4">
                            <Field label={t('advertise_promoting')} htmlFor="ad-promoting" error={errs.promoting} hint={t('advertise_promoting_hint')}>
                                <input id="ad-promoting" maxLength={160} value={data.promoting} onChange={(e) => setData('promoting', e.target.value)} className={inputClass} />
                            </Field>
                            <Field label={t('advertise_link')} htmlFor="ad-link" error={errs.target_link} hint={t('advertise_link_hint')}>
                                <input id="ad-link" type="url" inputMode="url" placeholder="https://facebook.com/yourpage" value={data.target_link} onChange={(e) => setData('target_link', e.target.value)} className={inputClass} />
                            </Field>
                            <Field label={t('advertise_audience')} htmlFor="ad-audience" error={errs.target_audience} hint={t('advertise_audience_hint')}>
                                <textarea id="ad-audience" rows={2} maxLength={300} value={data.target_audience} onChange={(e) => setData('target_audience', e.target.value)} className={inputClass} />
                            </Field>
                        </div>
                    </Panel>
                </div>

                <div className="min-w-0 lg:col-span-2">
                    <Panel title={t('advertise_booking_summary')} className="lg:sticky lg:top-24">
                        {chosen && (
                            <dl className="space-y-2 text-sm">
                                <div className="flex justify-between"><dt className="text-zinc-500">{t('advertise_package_label')}</dt><dd className="font-medium text-zinc-900">{chosen.label}</dd></div>
                                {chosen.includes_video && <div className="flex justify-between"><dt className="text-zinc-500">{t('advertise_includes')}</dt><dd className="font-medium text-zinc-900">{t('advertise_includes_video')}</dd></div>}
                                {!guest && <div className="flex justify-between"><dt className="text-zinc-500">{t('current_balance')}</dt><dd className="font-medium text-zinc-900">{formatUSD(balance)}</dd></div>}
                            </dl>
                        )}
                        {q && <BudgetBreakdown q={q} money={formatUSD} className="mt-4 text-zinc-900" />}

                        {showCheckout ? (
                            <>
                                <AdvertCheckout
                                    guest={guest}
                                    brief={data}
                                    total={total}
                                    money={formatUSD}
                                    methods={checkout?.methods ?? []}
                                    resume={checkout?.resume}
                                    onErrors={setCheckoutErrors}
                                />
                                {!guest && (isInsufficient ? (
                                    <Link href={route('wallet.index', { amount: shortfall.toFixed(2) })} className="mt-3 block text-center text-sm font-medium text-emerald-700 hover:underline">
                                        {t('advertise_top_up_amount', { amount: formatUSD(shortfall) })}
                                    </Link>
                                ) : (
                                    <button type="button" onClick={() => setPayNow(false)} className="mt-3 block w-full text-center text-sm font-medium text-emerald-700 hover:underline">
                                        {t('adco_wallet_alt')}
                                    </button>
                                ))}
                            </>
                        ) : (
                            <>
                                <button type="button" onClick={submit} disabled={processing || !chosen} className={cn(btn.primary, 'mt-4 w-full py-3')}>
                                    {processing ? t('processing_btn') : t('advertise_pay_book')}
                                </button>
                                <button type="button" onClick={() => setPayNow(true)} className="mt-3 block w-full text-center text-sm font-medium text-emerald-700 hover:underline">
                                    {t('adco_or_pay_now')}
                                </button>
                            </>
                        )}
                        {errs.balance && <p className="mt-3 text-sm text-red-600">{errs.balance}</p>}
                        <p className="mt-3 text-xs text-zinc-500">{showCheckout ? t('adco_note') : t('advertise_pay_note')}</p>
                    </Panel>
                </div>
            </div>
        </Shell>
    );
}

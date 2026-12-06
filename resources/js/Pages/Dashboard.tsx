import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import CreateContractSlideOver from '@/Components/CreateContractSlideOver';
import { useTranslation } from '@/lib/i18n';
import { useCurrency } from '@/lib/currency';
import { cn } from '@/lib/utils';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { ReactNode, useState } from 'react';
import { FaWhatsapp } from 'react-icons/fa6';
import { FiArrowRight, FiCheck, FiCircle, FiHelpCircle, FiPlus } from 'react-icons/fi';
import { LuGraduationCap, LuMegaphone, LuWallet } from 'react-icons/lu';

type Order = { id: number; charge: number; status: string; created_at: string; service?: { name: string; category: string } };
type Transaction = { id: number; type: string; amount: number; description: string; created_at: string };
type Campaign = {
    id: number; label: string; status: string; promoting: string | null; ends_at: string | null;
    results: { reach: number | null; clicks: number | null; messages: number | null; captured_at: string | null } | null;
};
type Learning = { slug: string; title: string; done: number; total: number; completed: boolean };
type Contract = { id: number; title: string; status: string; pending_applications_count?: number };
type Application = { id: number; pitch?: string | null; contract?: { id: number; title: string }; marketer?: { name: string } };
type RecommendedService = { id: number; name: string; category: string; reason?: string | null };

type Props = {
    auth: any;
    stats: { total_orders: number; active_orders: number; completed_orders: number; total_spent: number };
    recent_orders: Order[];
    recent_transactions: Transaction[];
    campaigns?: Campaign[];
    learning?: Learning[];
    business_contracts: Contract[];
    incoming_contract_applications: Application[];
    contract_stats: { open_contracts: number; total_contracts: number; pending_applications: number };
    recommended_services?: RecommendedService[];
};

const CAMPAIGN_STATUS: Record<string, { key: string; className: string }> = {
    pending_setup: { key: 'advertise_status_setup', className: 'bg-amber-50 text-amber-700' },
    active: { key: 'advertise_status_live', className: 'bg-emerald-50 text-emerald-700' },
    completed: { key: 'advertise_status_done', className: 'bg-zinc-100 text-zinc-600' },
    cancelled: { key: 'advertise_status_cancelled', className: 'bg-red-50 text-red-600' },
};

const ORDER_STATUS: Record<string, string> = {
    pending: 'bg-amber-50 text-amber-700',
    processing: 'bg-sky-50 text-sky-700',
    in_progress: 'bg-sky-50 text-sky-700',
    completed: 'bg-emerald-50 text-emerald-700',
    partial: 'bg-orange-50 text-orange-700',
    cancelled: 'bg-red-50 text-red-600',
    refunded: 'bg-zinc-100 text-zinc-600',
};

function Panel({ title, action, children, className }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
    return (
        <section className={cn('rounded-2xl border border-zinc-200 bg-white', className)}>
            <header className="flex items-center justify-between gap-4 border-b border-zinc-100 px-5 py-4">
                <h2 className="font-semibold text-zinc-900">{title}</h2>
                {action}
            </header>
            <div className="p-5">{children}</div>
        </section>
    );
}

function PanelLink({ href, children }: { href: string; children: ReactNode }) {
    return (
        <Link href={href} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
            {children} <FiArrowRight className="h-4 w-4" />
        </Link>
    );
}

function Empty({ text, cta }: { text: string; cta?: ReactNode }) {
    return (
        <div className="rounded-xl border border-dashed border-zinc-200 px-4 py-6 text-center">
            <p className="text-sm text-zinc-500">{text}</p>
            {cta && <div className="mt-3">{cta}</div>}
        </div>
    );
}

export default function Dashboard({
    auth, stats, recent_orders, recent_transactions, campaigns = [], learning = [],
    business_contracts, incoming_contract_applications, contract_stats, recommended_services = [],
}: Props) {
    const { t } = useTranslation();
    const { formatUSD } = useCurrency();
    const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined;
    const user = auth.user;
    const isBusiness = user.account_type === 'business';
    const firstName = (user?.name ?? '').trim().split(' ')[0] || '';
    const balance = Number(user.balance || 0);
    const [contractOpen, setContractOpen] = useState(false);

    const liveCampaigns = campaigns.filter((c) => c.status === 'active').length;
    const inProgress = learning.find((l) => !l.completed);

    // First-run checklist: disappears once all three are done.
    const steps = [
        { done: balance > 0 || stats.total_orders > 0 || campaigns.length > 0, label: t('dash_step_fund'), href: route('wallet.index') },
        { done: campaigns.length > 0, label: t('dash_step_advert'), href: route('advertise.index') },
        { done: learning.length > 0, label: t('dash_step_course'), href: route('courses.index') },
    ];
    const showChecklist = steps.some((s) => !s.done);

    return (
        <AuthenticatedLayout>
            <Head title={t('dashboard')} />

            <div className="space-y-6">
                {/* Greeting + primary actions */}
                <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t('dash_hello', { name: firstName })}</h1>
                        <p className="mt-1 text-zinc-500">{t('dash_subtitle')}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                        <Link href={route('advertise.index')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
                            <LuMegaphone className="h-4 w-4" /> {t('dash_book_advert')}
                        </Link>
                        <Link href={route('wallet.index')} className="inline-flex items-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 hover:border-zinc-400">
                            <FiPlus className="h-4 w-4" /> {t('dash_top_up')}
                        </Link>
                    </div>
                </div>

                {/* At a glance */}
                <div className="grid gap-4 sm:grid-cols-3">
                    <Link href={route('wallet.index')} className="group rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300">
                        <p className="flex items-center gap-2 text-sm text-zinc-500"><LuWallet className="h-4 w-4" /> {t('dash_balance')}</p>
                        <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-900">{formatUSD(balance)}</p>
                        <p className="mt-1 text-sm text-emerald-700 group-hover:underline">{t('dash_top_up')}</p>
                    </Link>
                    <Link href={route('advertise.index')} className="group rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300">
                        <p className="flex items-center gap-2 text-sm text-zinc-500"><LuMegaphone className="h-4 w-4" /> {t('dash_adverts')}</p>
                        <p className="mt-2 text-3xl font-bold tracking-tight text-zinc-900">{liveCampaigns}</p>
                        <p className="mt-1 text-sm text-zinc-500">{liveCampaigns === 1 ? t('dash_live_one') : t('dash_live_many')}</p>
                    </Link>
                    <Link href={inProgress ? route('courses.show', inProgress.slug) : route('courses.index')} className="group rounded-2xl border border-zinc-200 bg-white p-5 transition hover:border-zinc-300">
                        <p className="flex items-center gap-2 text-sm text-zinc-500"><LuGraduationCap className="h-4 w-4" /> {t('dash_learning')}</p>
                        {inProgress ? (
                            <>
                                <p className="mt-2 truncate text-lg font-semibold text-zinc-900">{inProgress.title}</p>
                                <div className="mt-3 h-2 overflow-hidden rounded-full bg-zinc-100">
                                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${inProgress.total ? Math.round((inProgress.done / inProgress.total) * 100) : 0}%` }} />
                                </div>
                                <p className="mt-1 text-sm text-zinc-500">{t('dash_lessons_done', { done: inProgress.done, total: inProgress.total })}</p>
                            </>
                        ) : (
                            <>
                                <p className="mt-2 text-lg font-semibold text-zinc-900">{t('dash_learning_none')}</p>
                                <p className="mt-1 text-sm text-emerald-700 group-hover:underline">{t('home_offer_learn_cta')}</p>
                            </>
                        )}
                    </Link>
                </div>

                {showChecklist && (
                    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
                        <h2 className="font-semibold text-zinc-900">{t('dash_checklist_title')}</h2>
                        <ol className="mt-3 grid gap-2 sm:grid-cols-3">
                            {steps.map((s, i) => (
                                <li key={i}>
                                    <Link href={s.href} className={cn('flex items-center gap-3 rounded-xl border bg-white px-4 py-3 text-sm', s.done ? 'border-emerald-200 text-zinc-400 line-through' : 'border-zinc-200 font-medium text-zinc-800 hover:border-emerald-400')}>
                                        {s.done ? <FiCheck className="h-4 w-4 shrink-0 text-emerald-600" /> : <FiCircle className="h-4 w-4 shrink-0 text-zinc-300" />}
                                        {s.label}
                                    </Link>
                                </li>
                            ))}
                        </ol>
                    </section>
                )}

                <div className="grid gap-6 lg:grid-cols-3">
                    <div className="space-y-6 lg:col-span-2">
                        {isBusiness && (
                            <Panel
                                title={t('dash_contracts')}
                                action={
                                    <button type="button" onClick={() => setContractOpen(true)} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
                                        <FiPlus className="h-4 w-4" /> {t('dash_new_contract')}
                                    </button>
                                }
                            >
                                <div className="mb-4 flex gap-6 text-sm text-zinc-600">
                                    <span><strong className="text-zinc-900">{contract_stats.open_contracts}</strong> {t('dash_contracts_open')}</span>
                                    <span><strong className="text-zinc-900">{contract_stats.pending_applications}</strong> {t('dash_contracts_pending')}</span>
                                </div>
                                {incoming_contract_applications.length === 0 ? (
                                    <Empty text={business_contracts.length ? t('no_pending_talent') : t('no_contracts_active')} />
                                ) : (
                                    <ul className="divide-y divide-zinc-100">
                                        {incoming_contract_applications.map((app) => (
                                            <li key={app.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                                                <div className="min-w-0">
                                                    <p className="font-medium text-zinc-900">{app.marketer?.name ?? '—'}</p>
                                                    <p className="truncate text-sm text-zinc-500">{t('applying_for', { title: app.contract?.title ?? '' })}{app.pitch ? ` · “${app.pitch}”` : ''}</p>
                                                </div>
                                                {app.contract && (
                                                    <div className="flex shrink-0 gap-2">
                                                        <button type="button" onClick={() => router.post(route('contracts.applications.decision', [app.contract!.id, app.id]), { decision: 'approved' }, { preserveScroll: true })} className="rounded-lg bg-emerald-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-800">{t('approve')}</button>
                                                        <button type="button" onClick={() => router.post(route('contracts.applications.decision', [app.contract!.id, app.id]), { decision: 'denied' }, { preserveScroll: true })} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-700 hover:border-red-300 hover:text-red-600">{t('decline')}</button>
                                                    </div>
                                                )}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                                <div className="mt-4"><PanelLink href={route('contracts.index')}>{t('dash_all_contracts')}</PanelLink></div>
                            </Panel>
                        )}

                        <Panel title={t('dash_your_adverts')} action={campaigns.length > 0 && <PanelLink href={route('advertise.index')}>{t('view_all')}</PanelLink>}>
                            {campaigns.length === 0 ? (
                                <Empty
                                    text={t('dash_adverts_empty')}
                                    cta={<Link href={route('advertise.index')} className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">{t('dash_book_advert')}</Link>}
                                />
                            ) : (
                                <ul className="divide-y divide-zinc-100">
                                    {campaigns.map((c) => {
                                        const st = CAMPAIGN_STATUS[c.status] ?? { key: c.status, className: 'bg-zinc-100 text-zinc-600' };
                                        const r = c.results;
                                        return (
                                            <li key={c.id} className="py-3 first:pt-0 last:pb-0">
                                                <div className="flex items-center justify-between gap-3">
                                                    <p className="min-w-0 truncate font-medium text-zinc-900">{c.label}{c.promoting ? <span className="font-normal text-zinc-500"> · {c.promoting}</span> : null}</p>
                                                    <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium', st.className)}>{t(st.key)}</span>
                                                </div>
                                                {r ? (
                                                    <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
                                                        {([['advertise_metric_reach', r.reach], ['advertise_metric_clicks', r.clicks], ['advertise_metric_messages', r.messages]] as const).map(([k, v]) => (
                                                            <div key={k} className="rounded-lg bg-zinc-50 px-2 py-2">
                                                                <dt className="text-xs text-zinc-500">{t(k)}</dt>
                                                                <dd className="font-semibold text-zinc-900">{v === null ? '—' : v.toLocaleString()}</dd>
                                                            </div>
                                                        ))}
                                                    </dl>
                                                ) : (
                                                    c.status !== 'cancelled' && <p className="mt-1 text-sm text-zinc-500">{c.status === 'pending_setup' ? t('advertise_results_setup') : t('advertise_results_pending')}</p>
                                                )}
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Panel>

                        <Panel title={t('dash_recent_orders')} action={recent_orders.length > 0 && <PanelLink href={route('orders.index')}>{t('view_all')}</PanelLink>}>
                            {recent_orders.length === 0 ? (
                                <Empty text={t('dash_orders_empty')} />
                            ) : (
                                <ul className="divide-y divide-zinc-100">
                                    {recent_orders.map((o) => (
                                        <li key={o.id}>
                                            <Link href={route('orders.show', o.id)} className="flex items-center justify-between gap-3 py-2.5 hover:bg-zinc-50">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm font-medium text-zinc-900">{o.service?.name ?? `#${o.id}`}</p>
                                                    <p className="text-xs text-zinc-500">#{o.id} · {new Date(o.created_at).toLocaleDateString()}</p>
                                                </div>
                                                <div className="flex shrink-0 items-center gap-3">
                                                    <span className="text-sm font-medium text-zinc-900">{formatUSD(Number(o.charge))}</span>
                                                    <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium capitalize', ORDER_STATUS[o.status] ?? 'bg-zinc-100 text-zinc-600')}>{o.status.replace('_', ' ')}</span>
                                                </div>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>
                    </div>

                    <div className="space-y-6">
                        <Panel title={t('dash_learning')} action={<PanelLink href={route('courses.index')}>{t('home_courses_all')}</PanelLink>}>
                            {learning.length === 0 ? (
                                <Empty text={t('dash_learning_empty')} />
                            ) : (
                                <ul className="space-y-3">
                                    {learning.map((l) => (
                                        <li key={l.slug}>
                                            <Link href={route('courses.show', l.slug)} className="block rounded-xl border border-zinc-100 p-3 hover:border-zinc-300">
                                                <p className="truncate text-sm font-medium text-zinc-900">{l.title}</p>
                                                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-zinc-100">
                                                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${l.total ? Math.round((l.done / l.total) * 100) : 0}%` }} />
                                                </div>
                                                <p className="mt-1 text-xs text-zinc-500">{l.completed ? t('dash_course_done') : t('dash_lessons_done', { done: l.done, total: l.total })}</p>
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Panel>

                        <Panel title={t('dash_wallet_activity')} action={recent_transactions.length > 0 && <PanelLink href={route('wallet.index')}>{t('view_all')}</PanelLink>}>
                            {recent_transactions.length === 0 ? (
                                <Empty text={t('dash_tx_empty')} />
                            ) : (
                                <ul className="divide-y divide-zinc-100">
                                    {recent_transactions.map((tx) => {
                                        const amount = Number(tx.amount);
                                        return (
                                            <li key={tx.id} className="flex items-center justify-between gap-3 py-2.5">
                                                <div className="min-w-0">
                                                    <p className="truncate text-sm text-zinc-800">{tx.description || tx.type}</p>
                                                    <p className="text-xs text-zinc-500">{new Date(tx.created_at).toLocaleDateString()}</p>
                                                </div>
                                                <span className={cn('shrink-0 text-sm font-semibold', amount >= 0 ? 'text-emerald-700' : 'text-zinc-900')}>
                                                    {amount >= 0 ? '+' : '−'}{formatUSD(Math.abs(amount))}
                                                </span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </Panel>

                        {recommended_services.length > 0 && (
                            <Panel title={t('dash_suggested')}>
                                <ul className="space-y-2">
                                    {recommended_services.slice(0, 3).map((s) => (
                                        <li key={s.id}>
                                            <Link href={route('orders.create', { service_id: s.id })} className="block rounded-xl border border-zinc-100 p-3 hover:border-zinc-300">
                                                <p className="truncate text-sm font-medium text-zinc-900">{s.name}</p>
                                                {s.reason && <p className="mt-0.5 text-xs text-zinc-500">{s.reason}</p>}
                                            </Link>
                                        </li>
                                    ))}
                                </ul>
                            </Panel>
                        )}

                        <section className="rounded-2xl border border-zinc-200 bg-white p-5">
                            <h2 className="flex items-center gap-2 font-semibold text-zinc-900"><FiHelpCircle className="h-4 w-4" /> {t('dash_help_title')}</h2>
                            <p className="mt-1 text-sm text-zinc-500">{t('dash_help_body')}</p>
                            <div className="mt-3 flex flex-wrap gap-2">
                                <Link href={route('tickets.index')} className="rounded-lg border border-zinc-300 px-3 py-1.5 text-sm font-semibold text-zinc-800 hover:border-zinc-400">{t('dash_open_ticket')}</Link>
                                {whatsapp && (
                                    <a href={`https://wa.me/${whatsapp}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1.5 rounded-lg bg-[#25D366] px-3 py-1.5 text-sm font-semibold text-white hover:brightness-95">
                                        <FaWhatsapp className="h-4 w-4" /> WhatsApp
                                    </a>
                                )}
                            </div>
                        </section>
                    </div>
                </div>
            </div>

            {isBusiness && <CreateContractSlideOver isOpen={contractOpen} onClose={() => setContractOpen(false)} t={t} />}
        </AuthenticatedLayout>
    );
}

import AdminLayout from '@/Layouts/AdminLayout';
import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Search, Loader2, Send, RotateCcw, CheckCircle2, PlayCircle, Paperclip, BarChart3 } from 'lucide-react';
import { Badge, btn, Empty, inputClass, Modal, PageHeader, StatusBadge } from '@/Components/app/ui';
import { cn } from '@/lib/utils';
import AdvertStudioPanel, { type Creative } from '@/Components/AdvertStudioPanel';

interface Booking {
    id: number;
    user: { id: number; name: string; email: string } | null;
    wa_phone: string | null;
    package: string;
    days: number | null;
    weeks: number | null;
    weekly_price: string | null;
    total: string;
    ad_budget: string | null;
    extra_budget_per_day: string | null;
    fee: string | null;
    promoting: string;
    target_link: string | null;
    target_audience: string | null;
    status: string;
    notes: string | null;
    created_at: string;
    started_at: string | null;
    ends_at: string | null;
    latest_result: { reach: number | null; clicks: number | null; messages: number | null; spend: string | null; captured_at: string } | null;
    includes_video: boolean;
    creatives: Creative[];
    video_pick_requested_at: string | null;
    video_pick_sent_at: string | null;
    video_picked_at: string | null;
    video_picked_via: string | null;
}

interface Props {
    bookings: { data: Booking[]; links: { url: string | null; label: string; active: boolean }[]; total: number; from: number | null; to: number | null; last_page: number };
    filters: { status?: string; search?: string };
    statuses: string[];
    stats: { pending_setup: number; active: number; completed: number; cancelled: number; revenue: number; setup_overdue: number };
    slaHours: number;
    warnHours: number;
    studioReady: boolean;
}

const label = (s: string) => s.replace(/_/g, ' ');
/** Hours since payment for a booking still awaiting setup (the 2-day go-live clock). */
const setupAge = (b: Booking) => (Date.now() - new Date(b.created_at).getTime()) / 3_600_000;

const isOverdue = (b: Booking) => b.status === 'active' && !!b.ends_at && new Date(b.ends_at).getTime() < Date.now();
const duration = (b: Booking) => {
    if (!b.days) return b.package;
    if (b.days % 30 === 0) return `${b.days / 30} month${b.days > 30 ? 's' : ''}`;
    if (b.days % 7 === 0) return `${b.days / 7} week${b.days > 7 ? 's' : ''}`;
    return `${b.days} day${b.days > 1 ? 's' : ''}`;
};

/** Results snapshot entry for one booking. Spend stays admin-only. */
function ResultsForm({ booking, onDone }: { booking: Booking; onDone: () => void }) {
    const form = useForm({ reach: '', clicks: '', messages: '', impressions: '', spend: '', notes: '', notify: true });
    const field = inputClass;

    return (
        <form
            onSubmit={(e) => {
                e.preventDefault();
                form.transform((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v === '' ? null : v])));
                form.post(route('admin.adverts.results', booking.id), { preserveScroll: true, onSuccess: onDone });
            }}
            className="grid grid-cols-2 gap-2 rounded-xl border border-gray-200 bg-gray-50 p-3 sm:grid-cols-5"
        >
            {(['reach', 'clicks', 'messages', 'impressions'] as const).map((k) => (
                <input key={k} type="number" min="0" placeholder={k} value={form.data[k]} onChange={(e) => form.setData(k, e.target.value)} className={field} />
            ))}
            <input type="number" min="0" step="0.01" placeholder="ad spend $ (private)" value={form.data.spend} onChange={(e) => form.setData('spend', e.target.value)} className={field} />
            <textarea rows={2} placeholder="Note for the customer (optional)" value={form.data.notes} onChange={(e) => form.setData('notes', e.target.value)} className={`${field} col-span-2 sm:col-span-4`} />
            <div className="col-span-2 flex flex-col justify-between gap-2 sm:col-span-1">
                <label className="flex items-center gap-1.5 text-xs font-medium text-gray-600">
                    <input type="checkbox" checked={form.data.notify} onChange={(e) => form.setData('notify', e.target.checked)} className="rounded border-gray-300" />
                    Send to customer
                </label>
                <button disabled={form.processing} className={btn.primary}>Save</button>
            </div>
            {Object.values(form.errors)[0] && <p className="col-span-full text-xs text-red-600">{Object.values(form.errors)[0]}</p>}
        </form>
    );
}

export default function AdvertsIndex({ bookings, filters, statuses, stats, slaHours, warnHours, studioReady }: Props) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [busy, setBusy] = useState<number | null>(null);
    const [messaging, setMessaging] = useState<number | null>(null);
    const [draft, setDraft] = useState('');
    const [recording, setRecording] = useState<number | null>(null);

    const go = (params: Record<string, string>) =>
        router.get(route('admin.adverts.index'), { ...filters, ...params }, { preserveState: true, replace: true });

    const setStatus = (b: Booking, status: string) => {
        setBusy(b.id);
        router.post(route('admin.adverts.status', b.id), { status }, {
            preserveScroll: true,
            onFinish: () => setBusy(null),
        });
    };

    const [refunding, setRefunding] = useState<Booking | null>(null);
    const refund = (b: Booking) => {
        setRefunding(null);
        setBusy(b.id);
        router.post(route('admin.adverts.refund', b.id), {}, {
            preserveScroll: true,
            onFinish: () => setBusy(null),
        });
    };

    const sendMessage = (b: Booking) => {
        if (!draft.trim()) return;
        setBusy(b.id);
        router.post(route('admin.adverts.message', b.id), { message: draft }, {
            preserveScroll: true,
            onFinish: () => { setBusy(null); setMessaging(null); setDraft(''); },
        });
    };

    // Upload goes as multipart; any text in the composer becomes the caption.
    const sendMedia = (b: Booking, file: File) => {
        setBusy(b.id);
        router.post(route('admin.adverts.media', b.id), { file, caption: draft }, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => { setBusy(null); setMessaging(null); setDraft(''); },
        });
    };

    const tiles = [
        { key: 'pending_setup', label: stats.setup_overdue > 0 ? `Awaiting setup · ${stats.setup_overdue} late` : 'Awaiting setup', value: stats.pending_setup, hot: stats.pending_setup > 0 },
        { key: 'active', label: 'Live', value: stats.active },
        { key: 'completed', label: 'Completed', value: stats.completed },
        { key: 'cancelled', label: 'Cancelled', value: stats.cancelled },
    ];

    return (
        <AdminLayout>
            <Head title="Advert bookings" />
            <div className="space-y-6">
                <PageHeader
                    title="Advert bookings"
                    subtitle={`Set up paid campaigns, mark them live, then send results. $${Number(stats.revenue).toFixed(2)} booked so far.`}
                />

                <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                    {tiles.map(t => {
                        const active = filters.status === t.key;
                        return (
                            <button key={t.key} type="button" onClick={() => go({ status: active ? '' : t.key })}
                                className={cn('rounded-xl border bg-white p-4 text-left transition-colors',
                                    active ? 'border-brand-green ring-1 ring-brand-green' : 'border-gray-200 hover:border-gray-300')}>
                                <div className="text-xs font-medium text-gray-500">{t.label}</div>
                                <div className={cn('mt-1 text-2xl font-semibold', t.hot ? 'text-amber-600' : 'text-gray-900')}>{t.value}</div>
                            </button>
                        );
                    })}
                </div>

                <form onSubmit={e => { e.preventDefault(); go({ search }); }} className="flex flex-col gap-2 sm:flex-row">
                    <div className="relative flex-1">
                        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
                        <input value={search} onChange={e => setSearch(e.target.value)}
                            placeholder="Customer, phone, what's promoted, or #id"
                            className={cn(inputClass, 'pl-9')} />
                    </div>
                    <select aria-label="Status" value={filters.status ?? ''} onChange={e => go({ status: e.target.value })} className={cn(inputClass, 'capitalize sm:w-48')}>
                        <option value="">All statuses</option>
                        {statuses.map(s => <option key={s} value={s}>{label(s)}</option>)}
                    </select>
                    <button type="submit" className={btn.primary}>Search</button>
                </form>

                {/* List */}
                <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
                    {bookings.data.length === 0 && (
                        <div className="p-5"><Empty text={filters.status || filters.search ? 'No bookings match.' : 'No advert bookings yet.'} /></div>
                    )}

                    <div className="divide-y divide-gray-100">
                        {bookings.data.map(b => (
                            <div key={b.id} className="p-5 space-y-3">
                                <div className="flex flex-wrap items-start gap-3">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="font-semibold text-gray-900">#{b.id}</span>
                                            <StatusBadge status={b.status} label={b.status === 'active' ? 'Live' : undefined} />
                                            {isOverdue(b) && <Badge tone="red">Past end date</Badge>}
                                            {b.status === 'pending_setup' && (() => {
                                                const age = setupAge(b);
                                                if (age >= slaHours) return <Badge tone="red">Late: {Math.floor(age - slaHours)}h past 2-day promise</Badge>;
                                                if (age >= warnHours) return <Badge tone="amber">Go live in {Math.ceil(slaHours - age)}h</Badge>;
                                                return <Badge tone="gray">{Math.ceil(slaHours - age)}h to go live</Badge>;
                                            })()}
                                            {b.status === 'active' && !b.latest_result && <Badge tone="amber">No results sent</Badge>}
                                            <span className="text-xs text-gray-500">{duration(b)}</span>
                                            <span className="text-xs font-semibold text-gray-700">${Number(b.total).toFixed(2)}</span>
                                            {b.ad_budget !== null && (
                                                <Badge tone="gray">
                                                    Meta budget ${Number(b.ad_budget).toFixed(2)} (${(Number(b.ad_budget) / Math.max(1, b.days ?? 1)).toFixed(2)}/day)
                                                    {Number(b.extra_budget_per_day) > 0 && ` · incl. +$${Number(b.extra_budget_per_day).toFixed(0)}/day extra`}
                                                </Badge>
                                            )}
                                        </div>
                                        <p className="mt-1 text-sm font-medium text-gray-800">{b.promoting}</p>
                                        {b.target_audience && (
                                            <p className="text-xs text-gray-600">Audience: {b.target_audience}</p>
                                        )}
                                        <p className="text-xs text-gray-500">
                                            {b.user?.name ?? 'Unknown'} · <span className="font-mono">{b.wa_phone ?? '—'}</span>
                                            {b.target_link
                                                ? <> · <a href={b.target_link} target="_blank" rel="noreferrer" className="break-all text-brand-green hover:underline">{b.target_link}</a></>
                                                : <> · <em className="text-amber-600">no link yet — ask them</em></>}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap gap-2">
                                        {b.status === 'pending_setup' && (
                                            <button onClick={() => setStatus(b, 'active')} disabled={busy === b.id}
                                                className={cn(btn.primary, 'gap-1.5 px-3 py-2 text-xs')}>
                                                {busy === b.id ? <Loader2 size={14} className="animate-spin" /> : <PlayCircle size={14} />} Mark live
                                            </button>
                                        )}
                                        {b.status === 'active' && (
                                            <button onClick={() => setStatus(b, 'completed')} disabled={busy === b.id}
                                                className={cn(btn.primary, 'gap-1.5 px-3 py-2 text-xs')}>
                                                {busy === b.id ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />} Complete
                                            </button>
                                        )}
                                        {(b.status === 'active' || b.status === 'completed') && (
                                            <button onClick={() => setRecording(recording === b.id ? null : b.id)}
                                                className={cn(btn.secondary, 'gap-1.5 px-3 py-2 text-xs')}>
                                                <BarChart3 size={14} /> Results
                                            </button>
                                        )}
                                        <button onClick={() => setMessaging(messaging === b.id ? null : b.id)}
                                            className={cn(btn.secondary, 'gap-1.5 px-3 py-2 text-xs')}>
                                            <Send size={14} /> Message
                                        </button>
                                        {b.status !== 'cancelled' && b.status !== 'completed' && (
                                            <button onClick={() => setRefunding(b)} disabled={busy === b.id}
                                                className={cn(btn.secondary, 'gap-1.5 px-3 py-2 text-xs text-red-600')}>
                                                <RotateCcw size={14} /> Refund
                                            </button>
                                        )}
                                    </div>
                                </div>

                                {messaging === b.id && (
                                    <div className="flex gap-2 items-end pt-1">
                                        <textarea
                                            value={draft}
                                            onChange={e => setDraft(e.target.value)}
                                            rows={2}
                                            placeholder="Message the customer on WhatsApp…"
                                            className={cn(inputClass, 'flex-1 resize-none')}
                                        />
                                        <button onClick={() => sendMessage(b)} disabled={busy === b.id || !draft.trim()}
                                            className={btn.primary}>
                                            Send
                                        </button>
                                        {/* Deliver the finished advert video (or a picture) into the
                                            same chat; any text above rides along as the caption. */}
                                        <label className={cn(btn.secondary, 'cursor-pointer gap-1.5', busy === b.id && 'pointer-events-none opacity-40')}>
                                            <Paperclip size={14} className="inline" /> Video / photo
                                            <input
                                                type="file"
                                                className="hidden"
                                                accept="image/jpeg,image/png,video/mp4,video/3gpp"
                                                onChange={e => {
                                                    const file = e.target.files?.[0];
                                                    if (file) sendMedia(b, file);
                                                    e.target.value = '';
                                                }}
                                            />
                                        </label>
                                    </div>
                                )}

                                {b.latest_result && (
                                    <p className="text-xs text-gray-600">
                                        {[
                                            b.latest_result.reach !== null && `${b.latest_result.reach.toLocaleString()} reach`,
                                            b.latest_result.clicks !== null && `${b.latest_result.clicks.toLocaleString()} clicks`,
                                            b.latest_result.messages !== null && `${b.latest_result.messages.toLocaleString()} messages`,
                                        ].filter(Boolean).join(' · ')}
                                        {b.latest_result.spend !== null && (
                                            <span className="ml-2 font-semibold text-gray-800">
                                                spend ${Number(b.latest_result.spend).toFixed(2)}{b.ad_budget !== null && ` of $${Number(b.ad_budget).toFixed(2)} budget`} · margin ${(Number(b.total) - Number(b.latest_result.spend)).toFixed(2)}
                                            </span>
                                        )}
                                        <span className="ml-2 text-gray-400">{new Date(b.latest_result.captured_at).toLocaleDateString()}</span>
                                    </p>
                                )}
                                {b.ends_at && b.status === 'active' && (
                                    <p className="text-xs text-gray-500">Live until {new Date(b.ends_at).toLocaleDateString()}</p>
                                )}
                                {recording === b.id && <ResultsForm booking={b} onDone={() => setRecording(null)} />}

                                {b.includes_video && b.status !== 'cancelled' && (
                                    <AdvertStudioPanel bookingId={b.id} creatives={b.creatives} studioReady={studioReady}
                                        pick={{ requested_at: b.video_pick_requested_at, sent_at: b.video_pick_sent_at, picked_at: b.video_picked_at, picked_via: b.video_picked_via }} />
                                )}

                                {b.notes && <p className="text-xs text-gray-500 italic">Note: {b.notes}</p>}
                            </div>
                        ))}
                    </div>

                    {bookings.last_page > 1 && (
                        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 border-t border-gray-100">
                            <span className="text-xs font-semibold text-gray-400">{bookings.from}–{bookings.to} of {bookings.total}</span>
                            <div className="flex flex-wrap gap-1">
                                {bookings.links.map((l, i) => (
                                    <button key={i} disabled={!l.url}
                                        onClick={() => l.url && router.visit(l.url, { preserveScroll: true, preserveState: true })}
                                        className={`px-3 py-1.5 rounded-lg text-xs font-medium ${l.active ? 'bg-brand-green text-white' : l.url ? 'bg-gray-100 text-gray-600 hover:bg-gray-200' : 'bg-transparent text-gray-300'}`}
                                        dangerouslySetInnerHTML={{ __html: l.label }} />
                                ))}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <Modal open={!!refunding} onClose={() => setRefunding(null)} title="Cancel and refund" size="sm">
                {refunding && (
                    <div className="space-y-4">
                        <p className="text-sm text-gray-600">
                            Advert #{refunding.id} is cancelled and <strong className="text-gray-900">${Number(refunding.total).toFixed(2)}</strong> goes back to {refunding.user?.name ?? 'the customer'}'s wallet. Pause the ad in Meta first if it is already running.
                        </p>
                        <div className="flex gap-2">
                            <button type="button" onClick={() => setRefunding(null)} className={cn(btn.secondary, 'flex-1')}>Keep it</button>
                            <button type="button" onClick={() => refund(refunding)} className={cn(btn.danger, 'flex-1')}>Refund ${Number(refunding.total).toFixed(2)}</button>
                        </div>
                    </div>
                )}
            </Modal>
        </AdminLayout>
    );
}

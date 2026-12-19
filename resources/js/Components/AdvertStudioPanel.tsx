import { router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { Clapperboard, Loader2, Sparkles, Upload, Check, Undo2, Plus, Trash2 } from 'lucide-react';
import { Badge, btn, inputClass, type Tone } from '@/Components/app/ui';
import { cn } from '@/lib/utils';

export interface Shot { seconds: number; visual: string; narration: string; on_screen_text: string }
export interface Script {
    title: string; hook: string; narration: string; voice_direction: string; music_direction: string;
    call_to_action: string; duration_seconds: number; aspect_ratio?: string; shots: Shot[];
}
export interface Creative {
    id: number; concept: number; version: number; status: string;
    script: Script | null; guidance: string | null; draft_error: string | null;
    claimed_at: string | null; flow_url: string | null; credits_used: number | null;
    producer_notes: string | null; problem: string | null; review_notes: string | null;
    video_path: string | null; video_bytes: number | null; submitted_at: string | null;
}

const statusText: Record<string, [string, Tone]> = {
    drafting: ['Gemini drafting…', 'blue'],
    draft_ready: ['Draft ready: approve it', 'amber'],
    draft_failed: ['Draft failed', 'red'],
    approved: ['Approved: waiting for Claude', 'blue'],
    in_production: ['Claude is producing', 'blue'],
    in_review: ['Video in: review it', 'amber'],
    changes_requested: ['Sent back to Claude', 'orange'],
    accepted: ['Accepted', 'green'],
    blocked: ['Claude got stuck', 'red'],
    awaiting_pick: ["Approved: customer's choice", 'amber'],
    not_chosen: ['Not chosen', 'gray'],
};

/** Where the customer's choice between concepts stands (1-month plans). */
export interface VideoPickState {
    requested_at: string | null; sent_at: string | null; picked_at: string | null; picked_via: string | null;
}

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString() : '');

const field = cn(inputClass, 'py-2 text-xs');

/** Edit-and-approve form for one draft concept. */
function ScriptEditor({ creative }: { creative: Creative }) {
    const form = useForm<{ script: Script }>({ script: structuredClone(creative.script as Script) });
    const s = form.data.script;
    const set = (patch: Partial<Script>) => form.setData('script', { ...s, ...patch });
    const setShot = (i: number, patch: Partial<Shot>) => set({ shots: s.shots.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
    const firstError = Object.values(form.errors)[0];

    return (
        <form
            onSubmit={(e) => { e.preventDefault(); form.post(route('admin.adverts.studio.approve', creative.id), { preserveScroll: true }); }}
            className="space-y-2"
        >
            <div className="grid gap-2 sm:grid-cols-2">
                <input className={field} value={s.title} onChange={(e) => set({ title: e.target.value })} placeholder="Title" />
                <input className={field} value={s.hook} onChange={(e) => set({ hook: e.target.value })} placeholder="Hook (first 2 seconds)" />
            </div>
            <textarea className={field} rows={3} value={s.narration} onChange={(e) => set({ narration: e.target.value })} placeholder="Full narration (one voice)" />
            <div className="grid gap-2 sm:grid-cols-3">
                <input className={field} value={s.voice_direction} onChange={(e) => set({ voice_direction: e.target.value })} placeholder="Voice direction" />
                <input className={field} value={s.music_direction} onChange={(e) => set({ music_direction: e.target.value })} placeholder="Music" />
                <input className={field} value={s.call_to_action} onChange={(e) => set({ call_to_action: e.target.value })} placeholder="Call to action" />
            </div>

            <div className="space-y-2">
                {s.shots.map((shot, i) => (
                    <div key={i} className="grid gap-2 rounded-lg border border-gray-200 bg-white p-2 sm:grid-cols-[3.5rem_1fr_1fr_auto]">
                        <input type="number" min={1} max={15} className={field} value={shot.seconds} aria-label={`Shot ${i + 1} seconds`}
                            onChange={(e) => setShot(i, { seconds: Number(e.target.value) })} />
                        <textarea rows={2} className={field} value={shot.visual} placeholder={`Shot ${i + 1}: what we see`}
                            onChange={(e) => setShot(i, { visual: e.target.value })} />
                        <div className="space-y-1">
                            <input className={field} value={shot.narration} placeholder="Narration over it" onChange={(e) => setShot(i, { narration: e.target.value })} />
                            <input className={field} value={shot.on_screen_text} placeholder="On-screen text" onChange={(e) => setShot(i, { on_screen_text: e.target.value })} />
                        </div>
                        <button type="button" aria-label="Remove shot" disabled={s.shots.length <= 1}
                            onClick={() => set({ shots: s.shots.filter((_, j) => j !== i) })}
                            className="self-start rounded-lg p-2 text-gray-400 hover:text-red-600 disabled:opacity-30">
                            <Trash2 size={14} />
                        </button>
                    </div>
                ))}
                {s.shots.length < 12 && (
                    <button type="button" className={cn(btn.secondary, 'px-3 py-1.5 text-xs')}
                        onClick={() => set({ shots: [...s.shots, { seconds: 3, visual: '', narration: '', on_screen_text: '' }] })}>
                        <Plus size={13} /> Shot
                    </button>
                )}
            </div>

            <div className="flex items-center gap-2">
                <button disabled={form.processing} className={cn(btn.primary, 'px-3 py-2 text-xs')}>
                    {form.processing ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Approve for Claude
                </button>
                <span className="text-xs text-gray-500">~{s.shots.reduce((t, x) => t + (Number(x.seconds) || 0), 0)}s</span>
            </div>
            {firstError && <p className="text-xs text-red-600">{firstError}</p>}
        </form>
    );
}

function ReviewForm({ creative }: { creative: Creative }) {
    const [notes, setNotes] = useState('');
    const [busy, setBusy] = useState(false);
    const send = (decision: 'accept' | 'changes') => {
        setBusy(true);
        router.post(route('admin.adverts.studio.review', creative.id), { decision, notes }, { preserveScroll: true, onFinish: () => setBusy(false) });
    };

    return (
        <div className="space-y-2">
            <video controls preload="metadata" className="max-h-96 rounded-lg bg-black" src={route('admin.adverts.studio.video', creative.id)} />
            <textarea rows={2} className={field} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="What to change (needed to send it back)" />
            <div className="flex gap-2">
                <button type="button" disabled={busy} onClick={() => send('accept')} className={cn(btn.primary, 'px-3 py-2 text-xs')}>
                    <Check size={13} /> Accept
                </button>
                <button type="button" disabled={busy || !notes.trim()} onClick={() => send('changes')} className={cn(btn.secondary, 'px-3 py-2 text-xs')}>
                    <Undo2 size={13} /> Send back to Claude
                </button>
            </div>
        </div>
    );
}

function UploadButton({ creative }: { creative: Creative }) {
    const [busy, setBusy] = useState(false);
    return (
        <label className={cn(btn.secondary, 'cursor-pointer px-3 py-1.5 text-xs', busy && 'pointer-events-none opacity-40')}>
            {busy ? <Loader2 size={13} className="animate-spin" /> : <Upload size={13} />} Upload video by hand
            <input type="file" className="hidden" accept="video/mp4,video/quicktime,video/webm"
                onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = '';
                    if (!file) return;
                    setBusy(true);
                    router.post(route('admin.adverts.studio.upload', creative.id), { file }, {
                        forceFormData: true, preserveScroll: true, onFinish: () => setBusy(false),
                    });
                }} />
        </label>
    );
}

/**
 * The AI video pipeline for one booking. The video stays private: nothing
 * here sends it to the customer.
 */
export default function AdvertStudioPanel({ bookingId, creatives, studioReady, pick }: { bookingId: number; creatives: Creative[]; studioReady: boolean; pick?: VideoPickState }) {
    const [guidance, setGuidance] = useState('');
    const [busy, setBusy] = useState(false);
    const [open, setOpen] = useState<number | null>(null);
    const locked = creatives.some((c) => ['in_production', 'in_review', 'accepted'].includes(c.status));
    const awaiting = creatives.some((c) => c.status === 'awaiting_pick');

    const pickFor = (c: Creative) => {
        if (!confirm(`Choose concept ${c.concept} for the customer? The other concept will not be made.`)) return;
        setBusy(true);
        router.post(route('admin.adverts.studio.pick', c.id), {}, { preserveScroll: true, onFinish: () => setBusy(false) });
    };

    const redraft = () => {
        setBusy(true);
        router.post(route('admin.adverts.studio.draft', bookingId), { guidance }, {
            preserveScroll: true, onFinish: () => { setBusy(false); setGuidance(''); },
        });
    };

    return (
        <div className="space-y-3 rounded-xl border border-violet-200 bg-violet-50/40 p-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-violet-800">
                <Clapperboard size={14} /> AI video
                {creatives.length === 0 && <span className="font-normal text-gray-500">no draft yet</span>}
            </div>

            {pick?.picked_at ? (
                <p className="text-xs text-gray-600">Concept chosen by {pick.picked_via === 'team' ? 'the team' : `the customer (${pick.picked_via})`} on {when(pick.picked_at)}.</p>
            ) : awaiting && (
                <p className="text-xs text-amber-700">
                    {!pick?.requested_at
                        ? 'Approve every concept, then the customer chooses one.'
                        : pick.sent_at
                            ? `Sent to the customer on WhatsApp ${when(pick.sent_at)}; they can also choose on the website. Waiting for their pick.`
                            : "Waiting for the customer's pick on the website. The WhatsApp message goes out when they next message us (their 24h window is closed)."}
                </p>
            )}

            {creatives.map((c) => {
                const [text, tone] = statusText[c.status] ?? [c.status, 'gray' as Tone];
                const expanded = open === c.id || c.status === 'in_review';
                return (
                    <div key={c.id} className="space-y-2 rounded-lg border border-gray-200 bg-white p-3">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-gray-800">Concept {c.concept}{c.script?.title ? `: ${c.script.title}` : ''}</span>
                            <Badge tone={tone}>{text}</Badge>
                            <span className="text-xs text-gray-400">v{c.version}</span>
                            {c.credits_used !== null && <span className="text-xs text-gray-500">{c.credits_used.toLocaleString()} ElevenLabs credits</span>}
                            {c.flow_url && <a href={c.flow_url} target="_blank" rel="noreferrer" className="text-xs text-violet-700 hover:underline">ElevenLabs flow</a>}
                            {c.script && c.status !== 'in_review' && (
                                <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)} className="ml-auto text-xs font-medium text-violet-700 hover:underline">
                                    {expanded ? 'Hide' : c.status === 'draft_ready' || c.status === 'blocked' ? 'Edit & approve' : 'Script'}
                                </button>
                            )}
                        </div>

                        {c.draft_error && c.status === 'draft_failed' && <p className="text-xs text-red-600">{c.draft_error}</p>}
                        {c.problem && <p className="text-xs text-red-600">Claude: {c.problem}</p>}
                        {c.review_notes && c.status === 'changes_requested' && <p className="text-xs text-orange-700">Your notes: {c.review_notes}</p>}
                        {c.producer_notes && <p className="text-xs text-gray-600">Claude's notes: {c.producer_notes}</p>}

                        {expanded && c.script && (c.status === 'draft_ready' || c.status === 'blocked'
                            ? <ScriptEditor creative={c} />
                            : c.status !== 'in_review' && (
                                <div className="space-y-1 text-xs text-gray-700">
                                    <p><strong>Narration:</strong> {c.script.narration}</p>
                                    <ol className="list-decimal space-y-0.5 pl-5">
                                        {c.script.shots.map((s, i) => <li key={i}>{s.seconds}s · {s.visual}{s.on_screen_text ? ` [${s.on_screen_text}]` : ''}</li>)}
                                    </ol>
                                </div>
                            ))}

                        {c.status === 'in_review' && c.video_path && <ReviewForm creative={c} />}
                        {c.status === 'accepted' && c.video_path && (
                            <video controls preload="none" className="max-h-72 rounded-lg bg-black" src={route('admin.adverts.studio.video', c.id)} />
                        )}
                        {['approved', 'changes_requested', 'in_production', 'blocked'].includes(c.status) && <UploadButton creative={c} />}
                        {c.status === 'awaiting_pick' && (
                            <button type="button" onClick={() => pickFor(c)} disabled={busy} className={cn(btn.secondary, 'px-3 py-1.5 text-xs')}>
                                <Check size={13} /> Pick for customer
                            </button>
                        )}
                    </div>
                );
            })}

            {!locked && (
                <div className="flex flex-col gap-2 sm:flex-row">
                    <input className={cn(field, 'flex-1')} value={guidance} onChange={(e) => setGuidance(e.target.value)}
                        placeholder={creatives.length ? 'Guidance for a new draft (optional)' : 'Brief or guidance for Gemini (needed if the booking has no brief)'} />
                    <button type="button" onClick={redraft} disabled={busy || !studioReady} title={studioReady ? undefined : 'Set GEMINI_API_KEY first'}
                        className={cn(btn.secondary, 'px-3 py-2 text-xs')}>
                        {busy ? <Loader2 size={13} className="animate-spin" /> : <Sparkles size={13} />} {creatives.length ? 'Redraft' : 'Draft with Gemini'}
                    </button>
                </div>
            )}
        </div>
    );
}

import AdminLayout from '@/Layouts/AdminLayout';
import { Head, Link, router, useForm } from '@inertiajs/react';
import { ArrowLeft, ExternalLink, Trash2 } from 'lucide-react';
import { useState } from 'react';

interface Course {
    id: number;
    slug: string;
    title: string;
    summary: string | null;
    description: string | null;
    cover_image: string | null;
    price: string | number;
    is_published: boolean;
    sort_order: number;
}

interface Lesson {
    id: number;
    module_title: string | null;
    title: string;
    body: string | null;
    video_url: string | null;
    audio_url: string | null;
    duration_minutes: number | null;
    position: number;
    is_preview: boolean;
}

const input = 'w-full rounded-lg border-zinc-300 text-sm';

function Field({ label, error, children }: { label: string; error?: string; children: React.ReactNode }) {
    return (
        <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-700">{label}</span>
            {children}
            {error && <span className="mt-1 block text-xs text-red-600">{error}</span>}
        </label>
    );
}

function LessonForm({ courseId, lesson, onDone }: { courseId: number; lesson?: Lesson; onDone?: () => void }) {
    const form = useForm({
        module_title: lesson?.module_title ?? '',
        title: lesson?.title ?? '',
        body: lesson?.body ?? '',
        video_url: lesson?.video_url ?? '',
        audio_url: lesson?.audio_url ?? '',
        duration_minutes: lesson?.duration_minutes?.toString() ?? '',
        position: lesson?.position?.toString() ?? '',
        is_preview: lesson?.is_preview ?? false,
    });

    function submit(e: React.FormEvent) {
        e.preventDefault();
        const opts = { preserveScroll: true, onSuccess: () => { if (!lesson) form.reset(); onDone?.(); } };
        form.transform((d) => ({
            ...d,
            module_title: d.module_title || null,
            video_url: d.video_url || null,
            audio_url: d.audio_url || null,
            duration_minutes: d.duration_minutes || null,
            position: d.position || null,
        }));
        lesson
            ? form.put(route('admin.courses.lessons.update', [courseId, lesson.id]), opts)
            : form.post(route('admin.courses.lessons.store', courseId), opts);
    }

    return (
        <form onSubmit={submit} className="grid gap-3 sm:grid-cols-2">
            <Field label="Module (optional)" error={form.errors.module_title}>
                <input className={input} value={form.data.module_title} onChange={(e) => form.setData('module_title', e.target.value)} placeholder="e.g. Week 1: Foundations" />
            </Field>
            <Field label="Lesson title" error={form.errors.title}>
                <input className={input} required value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
            </Field>
            <div className="sm:col-span-2">
                <Field label="Lesson text" error={form.errors.body}>
                    <textarea className={input} rows={6} value={form.data.body} onChange={(e) => form.setData('body', e.target.value)} />
                </Field>
            </div>
            <Field label="Video link (YouTube, Vimeo or an https .mp4)" error={form.errors.video_url}>
                <input className={input} value={form.data.video_url} onChange={(e) => form.setData('video_url', e.target.value)} placeholder="https://youtu.be/…" />
            </Field>
            <Field label="Audio / voice note link (https)" error={form.errors.audio_url}>
                <input className={input} value={form.data.audio_url} onChange={(e) => form.setData('audio_url', e.target.value)} />
            </Field>
            <Field label="Length (minutes)" error={form.errors.duration_minutes}>
                <input type="number" min="1" className={input} value={form.data.duration_minutes} onChange={(e) => form.setData('duration_minutes', e.target.value)} />
            </Field>
            <Field label="Order (lower comes first)" error={form.errors.position}>
                <input type="number" min="0" className={input} value={form.data.position} onChange={(e) => form.setData('position', e.target.value)} />
            </Field>
            <label className="flex items-center gap-2 text-sm text-zinc-700">
                <input type="checkbox" checked={form.data.is_preview} onChange={(e) => form.setData('is_preview', e.target.checked)} className="rounded border-zinc-300" />
                Free preview (signed-in visitors can watch before paying)
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
                {onDone && lesson && <button type="button" onClick={onDone} className="rounded-lg px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-100">Cancel</button>}
                <button disabled={form.processing} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                    {lesson ? 'Save lesson' : 'Add lesson'}
                </button>
            </div>
        </form>
    );
}

export default function AdminCourseEdit({ course, lessons }: { course: Course; lessons: Lesson[] }) {
    const [editing, setEditing] = useState<number | null>(null);
    const form = useForm({
        title: course.title,
        slug: course.slug,
        summary: course.summary ?? '',
        description: course.description ?? '',
        cover_image: course.cover_image ?? '',
        price: String(course.price),
        is_published: course.is_published,
        sort_order: String(course.sort_order ?? 0),
    });

    function save(e: React.FormEvent) {
        e.preventDefault();
        form.transform((d) => ({ ...d, cover_image: d.cover_image || null }));
        form.put(route('admin.courses.update', course.id), { preserveScroll: true });
    }

    return (
        <AdminLayout>
            <Head title={`Edit: ${course.title}`} />
            <div className="mx-auto max-w-5xl space-y-8 p-6 md:p-8">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <Link href={route('admin.courses.index')} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
                        <ArrowLeft size={16} /> All courses
                    </Link>
                    {course.is_published && (
                        <a href={route('courses.show', course.slug)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-zinc-600 hover:text-zinc-900">
                            View live page <ExternalLink size={14} />
                        </a>
                    )}
                </div>

                <form onSubmit={save} className="space-y-4 rounded-2xl border border-zinc-200 bg-white p-6">
                    <h2 className="text-lg font-semibold text-zinc-900">Course details</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <Field label="Title" error={form.errors.title}>
                            <input className={input} required value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} />
                        </Field>
                        <Field label="Web address" error={form.errors.slug}>
                            <input className={input} value={form.data.slug} onChange={(e) => form.setData('slug', e.target.value)} />
                        </Field>
                        <div className="sm:col-span-2">
                            <Field label="One-line summary (shown on cards)" error={form.errors.summary}>
                                <input className={input} maxLength={500} value={form.data.summary} onChange={(e) => form.setData('summary', e.target.value)} />
                            </Field>
                        </div>
                        <div className="sm:col-span-2">
                            <Field label="Full description" error={form.errors.description}>
                                <textarea className={input} rows={5} value={form.data.description} onChange={(e) => form.setData('description', e.target.value)} />
                            </Field>
                        </div>
                        <Field label="Cover image link (https)" error={form.errors.cover_image}>
                            <input className={input} value={form.data.cover_image} onChange={(e) => form.setData('cover_image', e.target.value)} />
                        </Field>
                        <Field label="Price in USD (0 = free)" error={form.errors.price}>
                            <input type="number" min="0" step="0.01" className={input} value={form.data.price} onChange={(e) => form.setData('price', e.target.value)} />
                        </Field>
                        <Field label="Order in catalogue" error={form.errors.sort_order}>
                            <input type="number" min="0" className={input} value={form.data.sort_order} onChange={(e) => form.setData('sort_order', e.target.value)} />
                        </Field>
                        <label className="flex items-center gap-2 self-end pb-2 text-sm text-zinc-700">
                            <input type="checkbox" checked={form.data.is_published} onChange={(e) => form.setData('is_published', e.target.checked)} className="rounded border-zinc-300" />
                            Published (visible to customers)
                        </label>
                    </div>
                    <div className="flex items-center justify-between">
                        <button
                            type="button"
                            onClick={() => { if (confirm('Delete this course? Only possible while nobody is enrolled.')) router.delete(route('admin.courses.destroy', course.id)); }}
                            className="inline-flex items-center gap-1 text-sm text-red-600 hover:underline"
                        >
                            <Trash2 size={14} /> Delete course
                        </button>
                        <button disabled={form.processing} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">Save course</button>
                    </div>
                </form>

                <section className="space-y-3">
                    <h2 className="text-lg font-semibold text-zinc-900">Lessons ({lessons.length})</h2>
                    {lessons.map((l) => (
                        <div key={l.id} className="rounded-2xl border border-zinc-200 bg-white p-4">
                            {editing === l.id ? (
                                <LessonForm courseId={course.id} lesson={l} onDone={() => setEditing(null)} />
                            ) : (
                                <div className="flex items-center gap-3">
                                    <span className="w-8 text-right text-xs text-zinc-400">{l.position}</span>
                                    <div className="min-w-0 flex-1">
                                        {l.module_title && <p className="text-xs uppercase tracking-wide text-zinc-400">{l.module_title}</p>}
                                        <p className="font-medium text-zinc-900">{l.title}</p>
                                        <p className="text-xs text-zinc-500">
                                            {[l.video_url && 'video', l.audio_url && 'audio', l.body && 'text', l.is_preview && 'free preview'].filter(Boolean).join(' · ') || 'empty'}
                                        </p>
                                    </div>
                                    <button onClick={() => setEditing(l.id)} className="rounded-lg px-3 py-1.5 text-sm text-zinc-700 hover:bg-zinc-100">Edit</button>
                                    <button
                                        onClick={() => { if (confirm('Remove this lesson?')) router.delete(route('admin.courses.lessons.destroy', [course.id, l.id]), { preserveScroll: true }); }}
                                        className="rounded-lg p-1.5 text-red-600 hover:bg-red-50" aria-label="Remove lesson"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                            )}
                        </div>
                    ))}

                    <div className="rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 p-5">
                        <h3 className="mb-3 font-semibold text-zinc-900">Add a lesson</h3>
                        <LessonForm courseId={course.id} />
                    </div>
                </section>
            </div>
        </AdminLayout>
    );
}

import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import LessonBody from '@/Components/LessonBody';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Head, Link, useForm } from '@inertiajs/react';
import { ArrowLeft, ArrowRight, CheckCircle2, Circle } from 'lucide-react';

interface Props {
    course: { slug: string; title: string };
    lesson: {
        id: number;
        title: string;
        module_title: string | null;
        body: string | null;
        video_embed_url: string | null;
        video_url: string | null;
        audio_url: string | null;
        duration_minutes: number | null;
        completed: boolean;
    };
    outline: { id: number; title: string; module_title: string | null; completed: boolean }[];
    prevId: number | null;
    nextId: number | null;
    enrolled: boolean;
    progress: { done: number; total: number; percent: number } | null;
}

export default function CourseLesson({ course, lesson, outline, prevId, nextId, enrolled, progress }: Props) {
    const { t } = useTranslation();
    const complete = useForm({});

    return (
        <AuthenticatedLayout>
            <Head title={`${lesson.title} · ${course.title}`} />

            <div className="mx-auto max-w-6xl px-4 py-8 pb-28 sm:px-6 lg:px-8 lg:pb-12">
                <Link href={route('courses.show', course.slug)} className="inline-flex items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
                    <ArrowLeft className="h-4 w-4" /> {course.title}
                </Link>

                <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_280px]">
                    <article className="min-w-0">
                        {lesson.module_title && <p className="text-sm font-semibold uppercase tracking-wide text-zinc-500">{lesson.module_title}</p>}
                        <h1 className="mt-1 text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{lesson.title}</h1>

                        {lesson.video_embed_url && (
                            <div className="mt-6 aspect-video overflow-hidden rounded-xl bg-black">
                                <iframe
                                    src={lesson.video_embed_url}
                                    title={lesson.title}
                                    className="h-full w-full"
                                    allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                                    referrerPolicy="strict-origin-when-cross-origin"
                                    loading="lazy"
                                />
                            </div>
                        )}
                        {lesson.video_url && (
                            <video src={lesson.video_url} controls preload="metadata" className="mt-6 w-full rounded-xl bg-black" />
                        )}
                        {lesson.audio_url && (
                            <audio src={lesson.audio_url} controls preload="none" className="mt-6 w-full" />
                        )}

                        {lesson.body && (
                            <div className="mt-6"><LessonBody text={lesson.body} /></div>
                        )}

                        <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-zinc-200 pt-6">
                            {prevId && (
                                <Link href={route('courses.lesson', [course.slug, prevId])} className="inline-flex items-center gap-1 rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-700 hover:bg-zinc-50">
                                    <ArrowLeft className="h-4 w-4" /> {t('courses_previous')}
                                </Link>
                            )}
                            {enrolled ? (
                                <button
                                    type="button"
                                    disabled={complete.processing}
                                    onClick={() => complete.post(route('courses.lesson.complete', [course.slug, lesson.id]))}
                                    className="ml-auto inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                                >
                                    {lesson.completed ? t('courses_next_lesson') : t('courses_mark_complete')}
                                    <ArrowRight className="h-4 w-4" />
                                </button>
                            ) : (
                                <Link href={route('courses.show', course.slug)} className="ml-auto inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800">
                                    {t('courses_enroll_to_continue')} <ArrowRight className="h-4 w-4" />
                                </Link>
                            )}
                        </div>
                    </article>

                    <aside className="lg:sticky lg:top-24 lg:self-start">
                        {progress && (
                            <div className="mb-4">
                                <div className="mb-1 flex justify-between text-xs text-zinc-500">
                                    <span>{t('courses_lessons_done', { done: progress.done, total: progress.total })}</span>
                                    <span>{progress.percent}%</span>
                                </div>
                                <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                                    <div className="h-full rounded-full bg-emerald-600" style={{ width: `${progress.percent}%` }} />
                                </div>
                            </div>
                        )}
                        <nav className="overflow-hidden rounded-xl border border-zinc-200 bg-white">
                            {outline.map((l) => (
                                <Link
                                    key={l.id}
                                    href={route('courses.lesson', [course.slug, l.id])}
                                    className={cn(
                                        'flex items-start gap-2 border-b border-zinc-100 px-3 py-2.5 text-sm last:border-0 hover:bg-zinc-50',
                                        l.id === lesson.id && 'bg-emerald-50 font-semibold text-emerald-900',
                                    )}
                                >
                                    {l.completed ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> : <Circle className="mt-0.5 h-4 w-4 shrink-0 text-zinc-300" />}
                                    <span>{l.title}</span>
                                </Link>
                            ))}
                        </nav>
                    </aside>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}

import { useTranslation } from '@/lib/i18n';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { CheckCircle2, Clock, Eye, GraduationCap, Headphones, Lock, PlayCircle, Video, Wallet } from 'lucide-react';
import CourseShell from './CourseShell';

interface Lesson {
    id: number;
    module_title: string | null;
    title: string;
    duration_minutes: number | null;
    is_preview: boolean;
    completed: boolean;
    has_video: boolean;
    has_audio: boolean;
}

interface Props {
    course: {
        slug: string;
        title: string;
        summary: string | null;
        description: string | null;
        cover_image: string | null;
        price: number;
        is_free: boolean;
        lessons_count: number;
    };
    lessons: Lesson[];
    enrollment: { progress: { done: number; total: number; percent: number }; completed_at: string | null } | null;
    balance: number | null;
}

/** Lessons grouped under their module heading, keeping lesson order. */
function groupByModule(lessons: Lesson[]): { module: string | null; lessons: Lesson[] }[] {
    const groups: { module: string | null; lessons: Lesson[] }[] = [];
    for (const l of lessons) {
        const last = groups[groups.length - 1];
        if (last && last.module === l.module_title) last.lessons.push(l);
        else groups.push({ module: l.module_title, lessons: [l] });
    }
    return groups;
}

export default function CourseShow({ course, lessons, enrollment, balance }: Props) {
    const { t } = useTranslation();
    const { errors } = usePage().props as any;
    const isGuest = balance === null;
    const enroll = useForm({});
    const short = !course.is_free && balance !== null && balance < course.price;
    const nextLesson = lessons.find((l) => !l.completed) ?? lessons[0];
    const totalMinutes = lessons.reduce((m, l) => m + (l.duration_minutes ?? 0), 0);

    return (
        <CourseShell title={course.title} description={course.summary ?? undefined}>
            <Head title={course.title} />

            <div className="mx-auto max-w-6xl px-4 py-10 pb-28 sm:px-6 lg:px-8 lg:pb-12">
                <Link href={route('courses.index')} className="text-sm font-medium text-emerald-700 hover:underline">
                    ← {t('courses_title')}
                </Link>

                <div className="mt-4 grid gap-8 lg:grid-cols-[1fr_340px]">
                    <div>
                        <h1 className="text-3xl font-bold tracking-tight text-zinc-900">{course.title}</h1>
                        {course.summary && <p className="mt-2 text-lg text-zinc-600">{course.summary}</p>}

                        <div className="mt-4 flex flex-wrap gap-4 text-sm text-zinc-500">
                            <span className="inline-flex items-center gap-1"><GraduationCap className="h-4 w-4" /> {t('courses_lessons_count', { count: lessons.length })}</span>
                            {totalMinutes > 0 && <span className="inline-flex items-center gap-1"><Clock className="h-4 w-4" /> {t('courses_minutes', { count: totalMinutes })}</span>}
                        </div>

                        {course.description && (
                            <div className="mt-6 whitespace-pre-line leading-relaxed text-zinc-700">{course.description}</div>
                        )}

                        <h2 className="mb-3 mt-10 text-lg font-semibold text-zinc-900">{t('courses_curriculum')}</h2>
                        <div className="space-y-6">
                            {groupByModule(lessons).map((g, gi) => (
                                <div key={gi}>
                                    {g.module && <h3 className="mb-2 text-sm font-semibold uppercase tracking-wide text-zinc-500">{g.module}</h3>}
                                    <ol className="divide-y divide-zinc-100 overflow-hidden rounded-xl border border-zinc-200 bg-white">
                                        {g.lessons.map((l) => {
                                            const open = enrollment !== null || l.is_preview;
                                            const row = (
                                                <div className="flex items-center gap-3 px-4 py-3">
                                                    {l.completed ? (
                                                        <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
                                                    ) : open ? (
                                                        <PlayCircle className="h-5 w-5 shrink-0 text-zinc-400" />
                                                    ) : (
                                                        <Lock className="h-5 w-5 shrink-0 text-zinc-300" />
                                                    )}
                                                    <span className={open ? 'text-zinc-900' : 'text-zinc-500'}>{l.title}</span>
                                                    <span className="ml-auto flex items-center gap-2 text-xs text-zinc-400">
                                                        {l.has_video && <Video className="h-4 w-4" aria-label="video" />}
                                                        {l.has_audio && <Headphones className="h-4 w-4" aria-label="audio" />}
                                                        {l.is_preview && !enrollment && (
                                                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                                                                <Eye className="h-3 w-3" /> {t('courses_preview')}
                                                            </span>
                                                        )}
                                                        {l.duration_minutes ? `${l.duration_minutes} min` : null}
                                                    </span>
                                                </div>
                                            );
                                            return (
                                                <li key={l.id}>
                                                    {open && !isGuest ? (
                                                        <Link href={route('courses.lesson', [course.slug, l.id])} className="block hover:bg-zinc-50">{row}</Link>
                                                    ) : row}
                                                </li>
                                            );
                                        })}
                                    </ol>
                                </div>
                            ))}
                        </div>
                    </div>

                    <aside className="lg:sticky lg:top-24 lg:self-start">
                        <div className="rounded-2xl border border-zinc-200 bg-white p-6 shadow-sm">
                            {enrollment ? (
                                <>
                                    <p className="text-sm font-medium text-zinc-500">{t('courses_your_progress')}</p>
                                    <p className="mt-1 text-2xl font-bold text-zinc-900">{enrollment.progress.percent}%</p>
                                    <div className="mt-2 h-2 overflow-hidden rounded-full bg-zinc-100">
                                        <div className="h-full rounded-full bg-emerald-600" style={{ width: `${enrollment.progress.percent}%` }} />
                                    </div>
                                    {nextLesson && (
                                        <Link
                                            href={route('courses.lesson', [course.slug, nextLesson.id])}
                                            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800"
                                        >
                                            <PlayCircle className="h-5 w-5" />
                                            {enrollment.progress.done === 0 ? t('courses_start') : t('courses_continue')}
                                        </Link>
                                    )}
                                    {enrollment.completed_at && (
                                        <Link href={route('advertise.index')} className="mt-3 block text-center text-sm font-medium text-emerald-700 hover:underline">
                                            {t('courses_next_step_advert')}
                                        </Link>
                                    )}
                                </>
                            ) : (
                                <>
                                    <p className="text-3xl font-bold text-zinc-900">{course.is_free ? t('courses_free') : `$${course.price.toFixed(2)}`}</p>
                                    <p className="mt-1 text-sm text-zinc-500">{t('courses_one_time')}</p>

                                    {isGuest ? (
                                        <Link
                                            href={route('register')}
                                            className="mt-5 flex w-full items-center justify-center rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800"
                                        >
                                            {t('courses_signup_to_enroll')}
                                        </Link>
                                    ) : short ? (
                                        <>
                                            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                                                {t('courses_need_topup', { balance: (balance ?? 0).toFixed(2) })}
                                            </p>
                                            <Link
                                                href={route('wallet.index')}
                                                className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-zinc-900 px-4 py-3 font-semibold text-white hover:bg-zinc-800"
                                            >
                                                <Wallet className="h-5 w-5" /> {t('courses_topup')}
                                            </Link>
                                        </>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={enroll.processing}
                                            onClick={() => enroll.post(route('courses.enroll', course.slug))}
                                            className="mt-5 flex w-full items-center justify-center rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
                                        >
                                            {course.is_free ? t('courses_enroll_free') : t('courses_enroll_pay', { price: course.price.toFixed(2) })}
                                        </button>
                                    )}

                                    {(errors?.balance || errors?.enroll) && (
                                        <p className="mt-3 text-sm text-red-600">{errors.balance ?? errors.enroll}</p>
                                    )}
                                    {!course.is_free && !isGuest && (
                                        <p className="mt-3 text-xs text-zinc-500">{t('courses_paid_from_wallet')}</p>
                                    )}
                                </>
                            )}
                        </div>
                    </aside>
                </div>
            </div>
        </CourseShell>
    );
}

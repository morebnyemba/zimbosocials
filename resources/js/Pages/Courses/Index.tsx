import { useTranslation } from '@/lib/i18n';
import { Head, Link, usePage } from '@inertiajs/react';
import { PageHero } from '@/Components/Marketing/Kit';
import { BookOpen, CheckCircle2, GraduationCap, PlayCircle } from 'lucide-react';
import CourseShell from './CourseShell';

interface CourseCard {
    id: number;
    slug: string;
    title: string;
    summary: string | null;
    cover_image: string | null;
    price: number;
    is_free: boolean;
    lessons_count: number;
    enrolled: boolean;
    progress: { done: number; total: number; percent: number } | null;
}

export default function CoursesIndex({ courses }: { courses: CourseCard[] }) {
    const { t } = useTranslation();
    const mine = courses.filter((c) => c.enrolled);
    const others = courses.filter((c) => !c.enrolled);
    // Visitors get the public-site hero; signed-in customers stay in dashboard style.
    const guest = !(usePage().props as any).auth?.user;

    return (
        <CourseShell title={t('courses_title')} description={t('courses_subtitle')}>
            <Head title={t('courses_title')} />

            {guest && <PageHero eyebrow={t('courses_eyebrow')} title={t('courses_title')} subtitle={t('courses_subtitle')} />}

            <div className={guest ? 'mx-auto max-w-7xl px-5 py-16 sm:px-6 lg:px-8' : 'mx-auto max-w-6xl px-4 py-10 pb-28 sm:px-6 lg:px-8 lg:pb-12'}>
                {!guest && <header className="mb-10 max-w-2xl">
                    <p className="mb-2 inline-flex items-center gap-2 text-sm font-semibold text-emerald-700">
                        <GraduationCap className="h-4 w-4" /> {t('courses_eyebrow')}
                    </p>
                    <h1 className="text-3xl font-bold tracking-tight text-zinc-900 sm:text-4xl">{t('courses_title')}</h1>
                    <p className="mt-3 text-zinc-600">{t('courses_subtitle')}</p>
                </header>}

                {mine.length > 0 && (
                    <section className="mb-12">
                        <h2 className="mb-4 text-lg font-semibold text-zinc-900">{t('courses_my_courses')}</h2>
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {mine.map((c) => <Card key={c.id} course={c} />)}
                        </div>
                    </section>
                )}

                <section>
                    {mine.length > 0 && others.length > 0 && (
                        <h2 className="mb-4 text-lg font-semibold text-zinc-900">{t('courses_more')}</h2>
                    )}
                    {others.length === 0 && mine.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-zinc-300 p-10 text-center text-zinc-500">
                            <BookOpen className="mx-auto mb-3 h-8 w-8 text-zinc-400" />
                            {t('courses_empty')}
                        </div>
                    ) : (
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            {others.map((c) => <Card key={c.id} course={c} />)}
                        </div>
                    )}
                </section>
            </div>
        </CourseShell>
    );
}

function Card({ course }: { course: CourseCard }) {
    const { t } = useTranslation();

    return (
        <Link
            href={route('courses.show', course.slug)}
            className="group flex flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-sm transition hover:border-emerald-300 hover:shadow-md"
        >
            <div className="aspect-[16/9] bg-gradient-to-br from-emerald-50 to-amber-50">
                {course.cover_image ? (
                    <img src={course.cover_image} alt="" loading="lazy" className="h-full w-full object-cover" />
                ) : (
                    <div className="flex h-full items-center justify-center">
                        <GraduationCap className="h-10 w-10 text-emerald-600/60" />
                    </div>
                )}
            </div>
            <div className="flex flex-1 flex-col p-5">
                <h3 className="font-semibold text-zinc-900 group-hover:text-emerald-700">{course.title}</h3>
                {course.summary && <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{course.summary}</p>}

                <div className="mt-auto pt-4">
                    {course.progress ? (
                        <div>
                            <div className="mb-1 flex justify-between text-xs text-zinc-500">
                                <span>{t('courses_lessons_done', { done: course.progress.done, total: course.progress.total })}</span>
                                <span>{course.progress.percent}%</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-zinc-100">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${course.progress.percent}%` }} />
                            </div>
                            <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700">
                                {course.progress.percent === 100 ? <CheckCircle2 className="h-4 w-4" /> : <PlayCircle className="h-4 w-4" />}
                                {course.progress.percent === 100 ? t('courses_completed') : t('courses_continue')}
                            </p>
                        </div>
                    ) : (
                        <div className="flex items-center justify-between text-sm">
                            <span className="text-zinc-500">{t('courses_lessons_count', { count: course.lessons_count })}</span>
                            <span className="font-semibold text-zinc-900">{course.is_free ? t('courses_free') : `$${course.price.toFixed(2)}`}</span>
                        </div>
                    )}
                </div>
            </div>
        </Link>
    );
}

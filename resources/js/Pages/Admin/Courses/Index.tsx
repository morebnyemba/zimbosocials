import AdminLayout from '@/Layouts/AdminLayout';
import { Head, Link, useForm } from '@inertiajs/react';
import { GraduationCap, Plus } from 'lucide-react';

interface Row {
    id: number;
    slug: string;
    title: string;
    price: number;
    is_published: boolean;
    lessons_count: number;
    enrollments_count: number;
    completed_count: number;
    revenue: number;
}

export default function AdminCoursesIndex({ courses }: { courses: Row[] }) {
    const form = useForm({ title: '', price: '0', is_published: false });

    return (
        <AdminLayout>
            <Head title="Courses" />
            <div className="mx-auto max-w-6xl space-y-8 p-6 md:p-8">
                <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-500/10 text-emerald-700">
                        <GraduationCap size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold tracking-tight text-zinc-900">Courses</h1>
                        <p className="text-sm text-zinc-500">Write lessons, set a price, publish. Paid from the customer's wallet.</p>
                    </div>
                </div>

                <form
                    onSubmit={(e) => { e.preventDefault(); form.post(route('admin.courses.store')); }}
                    className="flex flex-wrap items-end gap-3 rounded-2xl border border-zinc-200 bg-white p-5"
                >
                    <label className="min-w-[240px] flex-1 text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">New course title</span>
                        <input value={form.data.title} onChange={(e) => form.setData('title', e.target.value)} required
                            className="w-full rounded-lg border-zinc-300 text-sm" placeholder="e.g. Monetise your Facebook page" />
                    </label>
                    <label className="w-32 text-sm">
                        <span className="mb-1 block font-medium text-zinc-700">Price (USD)</span>
                        <input type="number" min="0" step="0.01" value={form.data.price} onChange={(e) => form.setData('price', e.target.value)}
                            className="w-full rounded-lg border-zinc-300 text-sm" />
                    </label>
                    <button disabled={form.processing} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">
                        <Plus size={16} /> Create
                    </button>
                    {form.errors.title && <p className="w-full text-sm text-red-600">{form.errors.title}</p>}
                </form>

                <div className="overflow-x-auto rounded-2xl border border-zinc-200 bg-white">
                    <table className="w-full text-sm">
                        <thead className="bg-zinc-50 text-left text-xs uppercase tracking-wide text-zinc-500">
                            <tr>
                                <th className="px-4 py-3">Course</th>
                                <th className="px-4 py-3">Status</th>
                                <th className="px-4 py-3 text-right">Price</th>
                                <th className="px-4 py-3 text-right">Lessons</th>
                                <th className="px-4 py-3 text-right">Students</th>
                                <th className="px-4 py-3 text-right">Completed</th>
                                <th className="px-4 py-3 text-right">Revenue</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-zinc-100">
                            {courses.length === 0 && (
                                <tr><td colSpan={7} className="px-4 py-10 text-center text-zinc-500">No courses yet. Create the first one above.</td></tr>
                            )}
                            {courses.map((c) => (
                                <tr key={c.id} className="hover:bg-zinc-50">
                                    <td className="px-4 py-3">
                                        <Link href={route('admin.courses.edit', c.id)} className="font-semibold text-zinc-900 hover:text-emerald-700">{c.title}</Link>
                                        <div className="text-xs text-zinc-400">/courses/{c.slug}</div>
                                    </td>
                                    <td className="px-4 py-3">
                                        <span className={c.is_published ? 'rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-700' : 'rounded-full bg-zinc-100 px-2 py-0.5 text-xs font-medium text-zinc-600'}>
                                            {c.is_published ? 'Published' : 'Draft'}
                                        </span>
                                    </td>
                                    <td className="px-4 py-3 text-right">{c.price > 0 ? `$${c.price.toFixed(2)}` : 'Free'}</td>
                                    <td className="px-4 py-3 text-right">{c.lessons_count}</td>
                                    <td className="px-4 py-3 text-right">{c.enrollments_count}</td>
                                    <td className="px-4 py-3 text-right">{c.completed_count}</td>
                                    <td className="px-4 py-3 text-right font-medium">${c.revenue.toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>
        </AdminLayout>
    );
}

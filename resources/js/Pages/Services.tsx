import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import { PageHeader, inputClass } from '@/Components/app/ui';
import { PageProps } from '@/types';
import { useTranslation } from '@/lib/i18n';
import { getPlatformMeta, dominantPlatform } from '@/lib/platformIcons';
import { Head, Link } from '@inertiajs/react';
import { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { FaRocket, FaSync, FaSearch, FaFilter, FaArrowRight, FaClock } from 'react-icons/fa';

interface PromoBundle {
    id: number;
    quantity: number;
    price: number;
    label: string | null;
}

interface Service {
    id: number;
    name: string;
    category: string;
    platform?: string | null;
    rate: number;
    min_qty: number;
    max_qty: number;
    is_refill: boolean;
    avg_time_minutes: number;
    description?: string | null;
    promo_bundles?: PromoBundle[];
}

interface Props extends PageProps {
    services: Service[];
    categories: string[];
}


export default function Services({ services, categories }: Props) {
    const { t } = useTranslation();
    const [active, setActive] = useState(categories[0] ?? '');
    const [search, setSearch] = useState('');

    const filtered = services.filter((s) => 
        s.category === active && 
        (s.name.toLowerCase().includes(search.toLowerCase()) || 
         s.description?.toLowerCase().includes(search.toLowerCase()))
    );

    const formatTime = (minutes: number) => {
        if (!minutes) return t('instant');
        if (minutes < 60) return `~${minutes}m`;
        if (minutes < 1440) return `~${Math.round(minutes / 60)}h`;
        return `~${Math.round(minutes / 1440)}d`;
    };

    const categoryTabPlatform = useMemo(() => {
        const map: Record<string, string | undefined> = {};
        for (const cat of categories) map[cat] = dominantPlatform(services.filter((s) => s.category === cat));
        return map;
    }, [services, categories]);

    return (
        <AuthenticatedLayout>
            <Head title={t('service_catalog')} />

            <div className="space-y-6">
                
                <div>
                    <PageHeader title={t('services_hero_title')} subtitle={t('services_hero_subtitle')} />
                    <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                        <div className="relative w-full lg:max-w-md">
                            <FaSearch className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-zinc-400" />
                            <input
                                type="search"
                                aria-label={t('search_services')}
                                placeholder={t('search_services')}
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                className={inputClass + ' pl-10'}
                            />
                        </div>
                        <Link href={route('advertise.index')} className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-sm text-emerald-900 hover:border-emerald-400 lg:ml-auto">
                            {t('services_advert_nudge')} <span className="font-semibold underline underline-offset-2">{t('nav_advertise')}</span>
                        </Link>
                    </div>
                </div>

                {/* Categories Wrapper */}
                <div className="flex flex-col sm:flex-row gap-6">
                    {/* Category Mobile Dropdown (Visible on small screens) */}
                    <div className="sm:hidden block w-full">
                        <select
                            value={active}
                            onChange={(e) => setActive(e.target.value)}
                            className="w-full bg-white border-2 border-zinc-200 rounded-2xl px-4 py-4 font-semibold text-zinc-900 focus:outline-none focus:border-emerald-500 transition-all shadow-sm appearance-none"
                        >
                            {categories.map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                            ))}
                        </select>
                    </div>

                    {/* Category Tabs (Visible on larger screens) */}
                    <div className="hidden sm:flex flex-wrap gap-2 w-full">
                        {categories.map((cat) => {
                            const meta = getPlatformMeta(categoryTabPlatform[cat]);
                            const isSelected = active === cat;
                            return (
                                <button
                                    key={cat}
                                    onClick={() => setActive(cat)}
                                    aria-pressed={isSelected}
                                    className={`flex items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium capitalize transition ${
                                        isSelected
                                        ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                                        : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300'
                                    }`}
                                >
                                    <meta.icon className={meta.color} />
                                    {cat}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Services Grid */}
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    <AnimatePresence mode="popLayout">
                        {filtered.length === 0 ? (
                            <motion.div 
                                initial={{ opacity: 0 }}
                                animate={{ opacity: 1 }}
                                className="col-span-full py-32 text-center bg-white rounded-2xl border-2 border-dashed border-zinc-200"
                            >
                                <div className="h-16 w-16 rounded-3xl bg-zinc-50 flex items-center justify-center mx-auto mb-6 text-zinc-300 text-2xl">
                                    <FaFilter />
                                </div>
                                <h3 className="text-xl font-semibold text-zinc-900 tracking-tight">{t('no_matching_services')}</h3>
                                <p className="text-zinc-500 text-sm font-medium mt-2">{t('no_matching_services_hint')}</p>
                            </motion.div>
                        ) : (
                            filtered.map((service, idx) => {
                                const meta = getPlatformMeta(service.platform);
                                const cheapestDeal = (service.promo_bundles ?? [])
                                    .slice()
                                    .sort((a, b) => Number(a.price) - Number(b.price))[0];
                                return (
                                    <motion.div
                                        layout
                                        key={service.id}
                                        initial={{ opacity: 0, y: 20 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        transition={{ delay: idx * 0.05 }}
                                        className="bg-white rounded-2xl border-2 border-zinc-100 p-6 flex flex-col justify-between hover:border-emerald-500 hover:shadow-lg hover:shadow-emerald-500/10 transition-all group"
                                    >
                                        <div className="space-y-6">
                                            <div className="flex items-start justify-between">
                                                <div className={`h-12 w-12 rounded-xl flex items-center justify-center text-xl transition-all ${meta.bg} ${meta.color}`}>
                                                    <meta.icon />
                                                </div>
                                                <div className="flex flex-col items-end">
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400">{t('rate_per_1k')}</p>
                                                    <p className="text-2xl font-semibold text-emerald-600 tracking-tight">${Number(service.rate).toFixed(2)}</p>
                                                </div>
                                            </div>

                                            <div className="space-y-2">
                                                <h3 className="text-lg font-semibold text-zinc-900 leading-tight group-hover:text-emerald-600 transition-colors">{service.name}</h3>
                                                <p className="text-zinc-500 text-xs font-medium leading-relaxed line-clamp-3">
                                                    {service.description || t('service_desc_fallback')}
                                                </p>
                                                {cheapestDeal && (
                                                    <p className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-semibold">
                                                        🔥 {t('deal_from', { quantity: Number(cheapestDeal.quantity).toLocaleString(), price: Number(cheapestDeal.price).toFixed(2) })}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="grid grid-cols-2 gap-3">
                                                <div className="px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-100">
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 mb-1">{t('avg_speed')}</p>
                                                    <p className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5"><FaClock className="text-emerald-500" /> {formatTime(service.avg_time_minutes)}</p>
                                                </div>
                                                <div className="px-3 py-2 rounded-xl bg-zinc-50 border border-zinc-100">
                                                    <p className="text-xs font-semibold uppercase tracking-wide text-zinc-400 mb-1">{t('refill')}</p>
                                                    <p className="text-xs font-semibold text-zinc-900 flex items-center gap-1.5">
                                                        {service.is_refill ? <><FaSync className="text-emerald-500" /> {t('yes')}</> : <span className="text-zinc-400">{t('no')}</span>}
                                                    </p>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="mt-6 pt-6 border-t border-zinc-100 flex items-center justify-between">
                                            <div className="text-xs font-semibold text-zinc-400 uppercase tracking-wide">
                                                {Number(service.min_qty).toLocaleString()} - {Number(service.max_qty).toLocaleString()}
                                            </div>
                                            <Link
                                                href={route('orders.create', { service_id: service.id })}
                                                className="inline-flex items-center gap-2 rounded-xl bg-zinc-900 text-white pl-5 pr-4 py-2.5 text-sm font-semibold hover:bg-emerald-500 transition-all shadow-md hover:shadow-emerald-500/30"
                                            >
                                                {t('order_now')} <FaArrowRight className="text-xs" />
                                            </Link>
                                        </div>
                                    </motion.div>
                                );
                            })
                        )}
                    </AnimatePresence>
                </div>
            </div>
        </AuthenticatedLayout>
    );
}

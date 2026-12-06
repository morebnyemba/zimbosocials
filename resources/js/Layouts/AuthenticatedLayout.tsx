import { Link, usePage, router } from '@inertiajs/react';
import { PropsWithChildren, ReactNode, useState, useEffect, useRef } from 'react';
import { useTranslation } from '@/lib/i18n';
import WhatsAppFloatingButton from '@/Components/WhatsAppFloatingButton';
import { useCurrency } from '@/lib/currency';
import { motion, AnimatePresence } from 'framer-motion';
import {
    FaGraduationCap, FaChartPie, FaBox, FaWallet, FaFileContract, FaHeadset, FaCode, FaCog, FaBell,
    FaSignOutAlt, FaBars, FaTimes, FaShieldAlt, FaRocket, FaCheckCircle, FaExclamationTriangle, FaPlus,
    FaUsers, FaCalendarAlt, FaDollarSign, FaPen, FaTrophy, FaLanguage, FaBullhorn, FaTools, FaChevronDown, FaGlobe,
} from 'react-icons/fa';
import { IconType } from 'react-icons';

function LangSwitcher() {
    const { locale, t } = useTranslation();
    const [open, setOpen] = useState(false);
    const ref = useRef<HTMLDivElement>(null);
    const current = locale ?? 'sn';

    const langs = [
        { code: 'sn', short: 'SN', label: t('shona') },
        { code: 'nd', short: 'ND', label: t('ndebele') },
        { code: 'en', short: 'EN', label: t('english') },
    ];

    const currentLang = langs.find((l) => l.code === current) ?? langs[0];

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const switchLang = (code: string) => {
        setOpen(false);
        router.post(route('locale.switch'), { locale: code }, { preserveScroll: true });
    };

    return (
        <div ref={ref} className="relative flex">
            <button
                onClick={() => setOpen((v) => !v)}
                className="flex items-center gap-1 rounded-md border border-zinc-200 bg-white px-1.5 py-0.5 shadow-sm hover:border-zinc-300 focus:outline-none"
                aria-label="Switch language"
            >
                <FaGlobe className="text-[10px] text-zinc-400" />
                <span className="text-[9px] font-black uppercase tracking-wide text-zinc-700">{currentLang.short}</span>
                <FaChevronDown className={`text-[8px] text-zinc-400 transition-transform ${open ? 'rotate-180' : ''}`} />
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        initial={{ opacity: 0, y: -4 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.12 }}
                        className="absolute right-0 top-full mt-1 z-50 min-w-[110px] rounded-md border border-zinc-200 bg-white py-1 shadow-md"
                    >
                        {langs.map((lang) => (
                            <button
                                key={lang.code}
                                onClick={() => switchLang(lang.code)}
                                className={`flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs hover:bg-zinc-50 ${lang.code === current ? 'font-bold text-zinc-900' : 'text-zinc-600'}`}
                            >
                                <span className="w-5 text-[9px] font-black uppercase tracking-wide text-zinc-400">{lang.short}</span>
                                {lang.label}
                            </button>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}

type NavItem = { href: string; name: string; label: string; icon: IconType };
type NavGroup = { label?: string; items: NavItem[] };

function NavList({ groups, onNavigate }: { groups: NavGroup[]; onNavigate?: () => void }) {
    return (
        <nav className="space-y-6">
            {groups.map((g, gi) => (
                <div key={gi}>
                    {g.label && <p className="mb-2 px-3 text-xs font-semibold uppercase tracking-wider text-zinc-400">{g.label}</p>}
                    <ul className="space-y-0.5">
                        {g.items.map((item) => {
                            const active = route().current(item.name);
                            return (
                                <li key={item.name}>
                                    <Link
                                        href={item.href}
                                        onClick={onNavigate}
                                        aria-current={active ? 'page' : undefined}
                                        className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${active ? 'bg-emerald-50 text-emerald-800' : 'text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900'}`}
                                    >
                                        <item.icon className={`h-4 w-4 shrink-0 ${active ? 'text-emerald-700' : 'text-zinc-400'}`} />
                                        {item.label}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>
                </div>
            ))}
        </nav>
    );
}

export default function AuthenticatedLayout({ header, children }: PropsWithChildren<{ header?: ReactNode }>) {
    const { t } = useTranslation();
    const { formatUSD } = useCurrency();
    const page = usePage();
    const user = page.props.auth.user;
    const flash = (page.props as any).flash as { success?: string; error?: string; info?: string } | undefined;
    const notificationsCount = (page.props as any).notifications_count || 0;
    const isImpersonating = (page.props.auth as any).is_impersonating;

    const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
    const [userDropdownOpen, setUserDropdownOpen] = useState(false);

    // body.has-mobile-tabbar lifts the WhatsApp button above the bottom tab
    // bar on mobile and past the sidebar on desktop (app.css).
    useEffect(() => {
        document.body.classList.add('has-mobile-tabbar');
        return () => document.body.classList.remove('has-mobile-tabbar');
    }, []);

    const isMarketer = user.role === 'marketer' || user.role === 'reseller';

    // Grouped so the list can grow without the old single-row top bar
    // clipping its last items.
    const groups: NavGroup[] = [
        {
            items: [
                { href: route('dashboard'), name: 'dashboard', label: t('nav_dashboard'), icon: FaChartPie },
                { href: route('advertise.index'), name: 'advertise.*', label: t('nav_advertise'), icon: FaBullhorn },
                { href: route('courses.index'), name: 'courses.*', label: t('nav_courses'), icon: FaGraduationCap },
                ...(isMarketer ? [{ href: route('monetizer.index'), name: 'monetizer.*', label: t('nav_monetizer'), icon: FaDollarSign }] : []),
                { href: route('account-help.index'), name: 'account-help.*', label: t('nav_account_help'), icon: FaTools },
            ],
        },
        {
            label: t('nav_group_orders'),
            items: [
                { href: route('services.index'), name: 'services.*', label: t('nav_services'), icon: FaBox },
                { href: route('orders.index'), name: 'orders.*', label: t('nav_orders'), icon: FaRocket },
            ],
        },
        {
            label: t('nav_group_money'),
            items: [
                { href: route('wallet.index'), name: 'wallet.*', label: t('nav_wallet'), icon: FaWallet },
                { href: route('referrals.index'), name: 'referrals.*', label: t('nav_referrals'), icon: FaUsers },
                { href: route('leaderboard.index'), name: 'leaderboard.*', label: t('nav_leaderboard'), icon: FaTrophy },
            ],
        },
        ...((user.account_type !== 'individual' || isMarketer)
            ? [{
                label: t('nav_group_work'),
                items: [
                    ...(user.account_type !== 'individual' ? [{ href: route('contracts.index'), name: 'contracts.*', label: t('nav_contracts'), icon: FaFileContract }] : []),
                    ...(isMarketer ? [
                        { href: route('marketer.content-calendar'), name: 'marketer.content-calendar', label: t('nav_content_calendar'), icon: FaCalendarAlt },
                        { href: route('marketer.portfolio-caption'), name: 'marketer.portfolio-caption', label: t('nav_portfolio_caption'), icon: FaPen },
                    ] : []),
                ],
            }]
            : []),
        { items: [{ href: route('tickets.index'), name: 'tickets.*', label: t('nav_support'), icon: FaHeadset }] },
    ];

    const tabs: NavItem[] = [
        { href: route('dashboard'), name: 'dashboard', label: t('home'), icon: FaChartPie },
        { href: route('advertise.index'), name: 'advertise.*', label: t('nav_advertise'), icon: FaBullhorn },
        { href: route('courses.index'), name: 'courses.*', label: t('nav_courses'), icon: FaGraduationCap },
        { href: route('wallet.index'), name: 'wallet.*', label: t('nav_wallet'), icon: FaWallet },
    ];

    const initial = (user.name?.[0] ?? 'U').toUpperCase();

    return (
        <div className="min-h-screen bg-zinc-50">
            {isImpersonating && (
                <div className="sticky top-0 z-[100] flex items-center justify-between bg-amber-600 px-4 py-2 text-white">
                    <span className="flex items-center gap-2 text-sm font-semibold"><FaShieldAlt /> {t('nav_impersonating', { name: user.name })}</span>
                    <button onClick={() => router.post(route('admin.users.impersonate.leave'))} className="rounded-md bg-white/20 px-3 py-1 text-xs font-semibold hover:bg-white/30">
                        {t('nav_leave_impersonation')}
                    </button>
                </div>
            )}

            {/* Desktop sidebar */}
            <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-zinc-200 bg-white lg:flex">
                <Link href="/" className="flex h-16 shrink-0 items-center border-b border-zinc-100 px-5">
                    <img src="/images/zimbosocials.png" alt="Zimbo Socials" className="h-8 w-auto" />
                </Link>
                <div className="flex-1 overflow-y-auto px-3 py-5">
                    <NavList groups={groups} />
                </div>
                {user.role === 'admin' && (
                    <div className="border-t border-zinc-100 p-3">
                        <Link href={route('admin.dashboard')} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-indigo-700 hover:bg-indigo-50">
                            <FaShieldAlt className="h-4 w-4" /> {t('nav_admin_panel')}
                        </Link>
                    </div>
                )}
            </aside>

            <div className="lg:pl-64">
                {/* Top bar */}
                <header className="sticky top-0 z-30 border-b border-zinc-200 bg-white/90 backdrop-blur">
                    {user.needs_credentials_setup && !route().current('account.setup.edit') && (
                        <Link href={route('account.setup.edit')} className="block bg-indigo-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-indigo-500">
                            {t('account_setup_banner')} <span className="underline underline-offset-2">{t('account_setup_banner_cta')}</span>
                        </Link>
                    )}
                    <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
                        <Link href="/" className="lg:hidden">
                            <img src="/images/zimbosocials.png" alt="Zimbo Socials" className="h-8 w-auto" />
                        </Link>
                        <div className="hidden lg:block" />

                        <div className="flex items-center gap-2 sm:gap-3">
                            <Link href={route('wallet.index')} className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm font-semibold text-zinc-900 hover:border-zinc-300" title={t('dash_top_up')}>
                                <FaWallet className="h-3.5 w-3.5 text-emerald-700" />
                                {formatUSD(Number(user.balance || 0))}
                                <FaPlus className="hidden h-3 w-3 text-zinc-400 sm:block" />
                            </Link>
                            <Link href={route('notifications.index')} aria-label={t('nav_notifications')} className="relative hidden h-10 w-10 items-center justify-center rounded-lg border border-zinc-200 text-zinc-500 hover:text-zinc-900 sm:flex">
                                <FaBell className="h-4 w-4" />
                                {notificationsCount > 0 && (
                                    <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-bold text-white">
                                        {notificationsCount > 9 ? '9+' : notificationsCount}
                                    </span>
                                )}
                            </Link>
                            <div className="hidden sm:block"><LangSwitcher /></div>

                            <div className="relative">
                                <button
                                    onClick={() => setUserDropdownOpen((v) => !v)}
                                    aria-label={t('nav_account_menu')}
                                    aria-expanded={userDropdownOpen}
                                    className="relative h-10 w-10 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100"
                                >
                                    {user.profile_image_url ? (
                                        <img src={user.profile_image_url} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <span className="flex h-full w-full items-center justify-center bg-zinc-800 text-sm font-bold text-white">{initial}</span>
                                    )}
                                    {notificationsCount > 0 && <span className="absolute right-0 top-0 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500 sm:hidden" />}
                                </button>
                                <AnimatePresence>
                                    {userDropdownOpen && (
                                        <>
                                            <div className="fixed inset-0 z-10" onClick={() => setUserDropdownOpen(false)} />
                                            <motion.div
                                                initial={{ opacity: 0, y: 6 }}
                                                animate={{ opacity: 1, y: 0 }}
                                                exit={{ opacity: 0, y: 6 }}
                                                className="absolute right-0 z-20 mt-2 w-64 overflow-hidden rounded-xl border border-zinc-200 bg-white py-2 shadow-xl"
                                            >
                                                <div className="border-b border-zinc-100 px-4 pb-3 pt-1">
                                                    <p className="truncate text-sm font-semibold text-zinc-900">{user.name}</p>
                                                    <p className="truncate text-xs text-zinc-500">{user.email}</p>
                                                </div>
                                                <div className="p-1">
                                                    {[
                                                        { href: route('notifications.index'), icon: FaBell, label: t('nav_notifications'), badge: notificationsCount },
                                                        { href: route('settings.index'), icon: FaCog, label: t('nav_settings') },
                                                        { href: route('developer.api'), icon: FaCode, label: t('nav_api') },
                                                        { href: route('translations.index'), icon: FaLanguage, label: t('help_translate') },
                                                    ].map((l) => (
                                                        <Link key={l.href} href={l.href} className="flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-sm text-zinc-700 hover:bg-zinc-50">
                                                            <span className="flex items-center gap-3"><l.icon className="h-4 w-4 text-zinc-400" /> {l.label}</span>
                                                            {l.badge ? <span className="rounded-full bg-emerald-600 px-1.5 text-[10px] font-bold text-white">{l.badge > 9 ? '9+' : l.badge}</span> : null}
                                                        </Link>
                                                    ))}
                                                    {user.role === 'admin' && (
                                                        <Link href={route('admin.dashboard')} className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-indigo-700 hover:bg-indigo-50">
                                                            <FaShieldAlt className="h-4 w-4" /> {t('nav_admin_panel')}
                                                        </Link>
                                                    )}
                                                    <Link method="post" href={route('logout')} as="button" className="mt-1 flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-red-600 hover:bg-red-50">
                                                        <FaSignOutAlt className="h-4 w-4" /> {t('nav_sign_out')}
                                                    </Link>
                                                </div>
                                            </motion.div>
                                        </>
                                    )}
                                </AnimatePresence>
                            </div>
                        </div>
                    </div>
                </header>

                {/* Flash */}
                <AnimatePresence>
                    {(flash?.success || flash?.error) && (
                        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="fixed left-1/2 top-20 z-[60] w-full max-w-lg -translate-x-1/2 px-4">
                            {flash?.success && (
                                <div role="status" className="flex items-center gap-3 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-medium text-white shadow-lg">
                                    <FaCheckCircle className="shrink-0" /> {flash.success}
                                </div>
                            )}
                            {flash?.error && (
                                <div role="alert" className="flex items-center gap-3 rounded-xl bg-red-600 px-4 py-3 text-sm font-medium text-white shadow-lg">
                                    <FaExclamationTriangle className="shrink-0" /> {flash.error}
                                </div>
                            )}
                        </motion.div>
                    )}
                </AnimatePresence>

                <main className="mx-auto max-w-7xl px-4 pb-28 pt-6 sm:px-6 lg:px-8 lg:pb-12 lg:pt-8">
                    {header && <div className="mb-6">{header}</div>}
                    {children}
                </main>

                <footer className="border-t border-zinc-200 bg-white">
                    <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-sm text-zinc-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
                        <p>© {new Date().getFullYear()} Zimbo Socials</p>
                        <div className="flex flex-wrap gap-x-5 gap-y-2">
                            <Link href={route('marketing.help')} className="hover:text-zinc-900">{t('nav_help_center')}</Link>
                            <Link href={route('developer.api')} className="hover:text-zinc-900">{t('nav_api')}</Link>
                            <Link href={route('marketing.privacy')} className="hover:text-zinc-900">{t('nav_privacy')}</Link>
                            <Link href={route('marketing.terms')} className="hover:text-zinc-900">{t('nav_terms')}</Link>
                        </div>
                    </div>
                </footer>
            </div>

            <WhatsAppFloatingButton />

            {/* Mobile drawer (opened from "More") */}
            <AnimatePresence>
                {isMobileMenuOpen && (
                    <div className="fixed inset-0 z-[100] lg:hidden">
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setIsMobileMenuOpen(false)} className="absolute inset-0 bg-zinc-900/50" />
                        <motion.div
                            initial={{ x: '100%' }}
                            animate={{ x: 0 }}
                            exit={{ x: '100%' }}
                            transition={{ type: 'spring', damping: 28, stiffness: 260 }}
                            className="absolute bottom-0 right-0 top-0 flex w-[85%] max-w-xs flex-col bg-white shadow-2xl"
                        >
                            <div className="flex h-16 items-center justify-between border-b border-zinc-100 px-4">
                                <span className="font-semibold text-zinc-900">{t('nav_menu')}</span>
                                <button onClick={() => setIsMobileMenuOpen(false)} aria-label={t('close')} className="flex h-9 w-9 items-center justify-center rounded-lg bg-zinc-100">
                                    <FaTimes />
                                </button>
                            </div>
                            <div className="flex-1 overflow-y-auto px-3 py-4">
                                <NavList groups={groups} onNavigate={() => setIsMobileMenuOpen(false)} />
                                <div className="mt-6 rounded-xl border border-zinc-200 p-3">
                                    <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-zinc-400">{t('language')}</label>
                                    <select
                                        aria-label={t('language')}
                                        value={(page.props as any).locale || 'sn'}
                                        onChange={(e) => router.post(route('locale.switch'), { locale: e.target.value }, { preserveScroll: true })}
                                        className="w-full rounded-lg border border-zinc-200 bg-white px-3 py-2 text-sm"
                                    >
                                        <option value="sn">Shona</option>
                                        <option value="nd">IsiNdebele</option>
                                        <option value="en">English</option>
                                    </select>
                                </div>
                            </div>
                            <div className="border-t border-zinc-100 p-3">
                                <Link method="post" href={route('logout')} as="button" className="flex w-full items-center justify-center gap-2 rounded-lg border border-red-100 px-3 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-50">
                                    <FaSignOutAlt /> {t('nav_sign_out')}
                                </Link>
                            </div>
                        </motion.div>
                    </div>
                )}
            </AnimatePresence>

            {/* Mobile bottom tabs */}
            <nav className="fixed inset-x-0 bottom-0 z-40 flex border-t border-zinc-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden">
                {tabs.map((link) => {
                    const active = route().current(link.name);
                    return (
                        <Link key={link.name} href={link.href} aria-current={active ? 'page' : undefined} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${active ? 'text-emerald-700' : 'text-zinc-500'}`}>
                            <span className={`flex h-7 w-10 items-center justify-center rounded-lg ${active ? 'bg-emerald-50' : ''}`}><link.icon className="h-4 w-4" /></span>
                            {link.label}
                        </Link>
                    );
                })}
                <button type="button" onClick={() => setIsMobileMenuOpen(true)} className="flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-zinc-500">
                    <span className="flex h-7 w-10 items-center justify-center rounded-lg"><FaBars className="h-4 w-4" /></span>
                    {t('nav_more')}
                </button>
            </nav>
        </div>
    );
}

import { FlagStripe, HeroGlow } from '@/Components/Marketing/Kit';
import { EXAMPLE_ADS, ExampleTag, PhoneFrame, SponsoredPost } from '@/Components/Marketing/AdMockup';
import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import { Head, Link } from '@inertiajs/react';
import type { InputHTMLAttributes, ReactNode } from 'react';
import { FiArrowLeft, FiCheck } from 'react-icons/fi';

type Props = {
    title: string;
    heading?: ReactNode;
    subtitle?: ReactNode;
    children: ReactNode;
    /** Wider form column (register step 2 has two-column rows). */
    wide?: boolean;
    /** Content above the heading, e.g. a back button. */
    top?: ReactNode;
};

/**
 * Shell for every sign-in / sign-up / account-recovery page, in the public
 * site's look: a dark brand panel with an example advert on desktop, and a
 * slim branded header on phones so the form starts above the fold.
 */
export default function AuthLayout({ title, heading, subtitle, children, wide = false, top }: Props) {
    const { t } = useTranslation();
    const points = [t('auth_point1'), t('auth_point2'), t('auth_point3')];

    return (
        <div className="min-h-screen bg-brand-cream font-sans text-zinc-900 lg:grid lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Head title={title} />

            {/* Brand panel (desktop) */}
            <aside className="relative hidden overflow-hidden bg-brand-ink text-white lg:flex lg:flex-col">
                <FlagStripe />
                <HeroGlow />
                <div className="relative flex flex-1 flex-col px-12 py-10 xl:px-16">
                    <Link href="/" aria-label="Zimbo Socials home">
                        <img src="/images/zimbosocials_mask.png" alt="Zimbo Socials" className="h-10 w-auto invert mix-blend-screen" />
                    </Link>

                    <div className="mt-14 max-w-md">
                        <h2 className="font-display text-4xl font-extrabold leading-[1.05] tracking-tight xl:text-5xl">{t('auth_panel_title')}</h2>
                        <ul className="mt-8 space-y-3">
                            {points.map((p) => (
                                <li key={p} className="flex gap-3 text-white/80">
                                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-brand-gold text-brand-ink">
                                        <FiCheck className="h-3 w-3" strokeWidth={3} />
                                    </span>
                                    {p}
                                </li>
                            ))}
                        </ul>
                    </div>

                    <div className="relative mt-auto flex justify-center pt-12">
                        <div className="relative w-[17rem] translate-y-24">
                            <PhoneFrame>
                                <SponsoredPost ad={EXAMPLE_ADS[1]} label={t('mk_example_label')} compact />
                            </PhoneFrame>
                            <ExampleTag className="absolute -top-3 left-1/2 z-20 -translate-x-1/2">{t('mk_example_label')}</ExampleTag>
                        </div>
                    </div>
                </div>
            </aside>

            {/* Form column */}
            <main className="flex min-h-screen flex-col">
                {/* Phone header */}
                <div className="bg-brand-ink lg:hidden">
                    <FlagStripe />
                    <div className="flex items-center justify-between px-5 py-4">
                        <Link href="/" aria-label="Zimbo Socials home">
                            <img src="/images/zimbosocials_mask.png" alt="Zimbo Socials" className="h-8 w-auto invert mix-blend-screen" />
                        </Link>
                        <Link href="/" className="text-sm font-medium text-white/70 hover:text-white">{t('auth_back_to_site')}</Link>
                    </div>
                </div>

                <div className="hidden justify-end px-10 pt-8 lg:flex">
                    <Link href="/" className="inline-flex items-center gap-1.5 text-sm font-medium text-zinc-500 hover:text-brand-ink">
                        <FiArrowLeft className="h-4 w-4" /> {t('auth_back_to_site')}
                    </Link>
                </div>

                <div className="flex flex-1 items-start justify-center px-5 py-8 sm:px-8 sm:py-12 lg:items-center">
                    <div className={cn('w-full', wide ? 'max-w-xl' : 'max-w-md')}>
                        {top}
                        {heading && <h1 className="font-display text-3xl font-extrabold tracking-tight text-brand-ink sm:text-4xl">{heading}</h1>}
                        {subtitle && <p className="mt-2 leading-relaxed text-zinc-600">{subtitle}</p>}
                        <div className={heading || subtitle ? 'mt-8' : ''}>{children}</div>
                    </div>
                </div>
            </main>
        </div>
    );
}

/* ── Form primitives in the site's style ─────────────────────────────── */

export const authInput =
    'block w-full rounded-xl border-0 bg-white px-4 py-3 text-[0.95rem] text-zinc-900 shadow-sm ring-1 ring-brand-ink/15 placeholder:text-zinc-400 focus:ring-2 focus:ring-brand-orange';

export const authButton =
    'inline-flex w-full items-center justify-center gap-2 rounded-full bg-brand-orange px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-[#c4620c] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60';

export function Field({ id, label, hint, error, children, aside }: { id: string; label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; aside?: ReactNode }) {
    return (
        <div>
            <div className="mb-1.5 flex items-baseline justify-between gap-3">
                <label htmlFor={id} className="text-sm font-semibold text-brand-ink">{label}</label>
                {aside}
            </div>
            {children}
            {hint && !error && <p className="mt-1.5 text-xs text-zinc-500">{hint}</p>}
            {error && <p className="mt-1.5 text-sm font-medium text-brand-red">{error}</p>}
        </div>
    );
}

export function Notice({ children, tone = 'green' }: { children: ReactNode; tone?: 'green' | 'gold' }) {
    return (
        <div className={cn('rounded-2xl px-4 py-3 text-sm font-medium', tone === 'green' ? 'bg-[#319B42]/10 text-[#1f6b2b]' : 'bg-brand-gold/20 text-brand-ink')}>
            {children}
        </div>
    );
}

/** Password field with a show/hide toggle: phone keyboards make typos easy. */
export function PasswordInput({ show, onToggle, labels, ...props }: InputHTMLAttributes<HTMLInputElement> & { show: boolean; onToggle: () => void; labels: { show: string; hide: string } }) {
    return (
        <div className="relative">
            <input {...props} type={show ? 'text' : 'password'} className={cn(authInput, 'pr-20')} />
            <button type="button" onClick={onToggle} className="absolute inset-y-0 right-0 px-4 text-sm font-semibold text-zinc-500 hover:text-brand-ink" aria-pressed={show}>
                {show ? labels.hide : labels.show}
            </button>
        </div>
    );
}

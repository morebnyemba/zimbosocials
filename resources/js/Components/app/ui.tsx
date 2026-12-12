import { cn } from '@/lib/utils';
import { Link } from '@inertiajs/react';
import { ReactNode } from 'react';
import { FiArrowRight } from 'react-icons/fi';

/**
 * Small shared kit for signed-in pages, so inner pages match the dashboard
 * instead of each inventing its own card radius, label style and button.
 */

export const btn = {
    primary: 'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-50',
    secondary: 'inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:border-zinc-400 disabled:cursor-not-allowed disabled:opacity-50',
    danger: 'inline-flex items-center justify-center gap-2 rounded-xl border border-red-200 bg-white px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50',
    whatsapp: 'inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-2.5 text-sm font-semibold text-white transition hover:brightness-95',
};

export const inputClass =
    'block w-full rounded-xl border border-zinc-300 bg-white px-3.5 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 disabled:bg-zinc-50';

export function PageHeader({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
    return (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                <h1 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{title}</h1>
                {subtitle && <p className="mt-1 text-zinc-500">{subtitle}</p>}
            </div>
            {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
        </div>
    );
}

export function Panel({ title, description, action, children, className, bodyClassName }: {
    title?: ReactNode; description?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; bodyClassName?: string;
}) {
    return (
        <section className={cn('rounded-2xl border border-zinc-200 bg-white', className)}>
            {(title || action) && (
                <header className="flex items-start justify-between gap-4 border-b border-zinc-100 px-5 py-4">
                    <div className="min-w-0">
                        {title && <h2 className="font-semibold text-zinc-900">{title}</h2>}
                        {description && <p className="mt-0.5 text-sm text-zinc-500">{description}</p>}
                    </div>
                    {action}
                </header>
            )}
            <div className={cn('p-5', bodyClassName)}>{children}</div>
        </section>
    );
}

export function PanelLink({ href, children }: { href: string; children: ReactNode }) {
    return (
        <Link href={href} className="inline-flex shrink-0 items-center gap-1 text-sm font-medium text-emerald-700 hover:underline">
            {children} <FiArrowRight className="h-4 w-4" />
        </Link>
    );
}

export function Empty({ text, cta }: { text: ReactNode; cta?: ReactNode }) {
    return (
        <div className="rounded-xl border border-dashed border-zinc-200 px-4 py-8 text-center">
            <p className="text-sm text-zinc-500">{text}</p>
            {cta && <div className="mt-3">{cta}</div>}
        </div>
    );
}

export function Stat({ label, value, hint }: { label: ReactNode; value: ReactNode; hint?: ReactNode }) {
    return (
        <div className="rounded-2xl border border-zinc-200 bg-white p-4">
            <p className="text-sm text-zinc-500">{label}</p>
            <p className="mt-1 text-xl font-bold tracking-tight text-zinc-900">{value}</p>
            {hint && <p className="mt-0.5 text-xs text-zinc-500">{hint}</p>}
        </div>
    );
}

const tones = {
    green: 'bg-emerald-50 text-emerald-700',
    amber: 'bg-amber-50 text-amber-700',
    red: 'bg-red-50 text-red-600',
    blue: 'bg-sky-50 text-sky-700',
    orange: 'bg-orange-50 text-orange-700',
    gray: 'bg-zinc-100 text-zinc-600',
};
export type Tone = keyof typeof tones;

export function Badge({ tone = 'gray', children }: { tone?: Tone; children: ReactNode }) {
    return <span className={cn('inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-medium', tones[tone])}>{children}</span>;
}

/** Order/ticket/transaction status → badge tone, shared so every page agrees. */
export const statusTone: Record<string, Tone> = {
    pending: 'amber', pending_setup: 'amber', open: 'amber', awaiting: 'amber',
    processing: 'blue', in_progress: 'blue', active: 'green', answered: 'blue',
    completed: 'green', approved: 'green', closed: 'gray', resolved: 'green',
    partial: 'orange', cancelled: 'red', rejected: 'red', failed: 'red', expired: 'gray', denied: 'red', refunded: 'gray',
};

export function StatusBadge({ status, label }: { status: string; label?: ReactNode }) {
    return <Badge tone={statusTone[status] ?? 'gray'}>{label ?? status.replace(/_/g, ' ').replace(/^\w/, (c) => c.toUpperCase())}</Badge>;
}

export function Field({ label, hint, error, children, htmlFor }: { label: ReactNode; hint?: ReactNode; error?: string; children: ReactNode; htmlFor?: string }) {
    return (
        <div className="space-y-1.5">
            <label htmlFor={htmlFor} className="block text-sm font-medium text-zinc-800">{label}</label>
            {children}
            {error ? <p className="text-sm text-red-600">{error}</p> : hint ? <p className="text-xs text-zinc-500">{hint}</p> : null}
        </div>
    );
}

export function Modal({ open, onClose, title, children, size = 'md' }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; size?: 'sm' | 'md' | 'lg' }) {
    if (!open) return null;
    return (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-[110] flex items-end justify-center bg-black/50 p-0 sm:items-center sm:p-4" onClick={onClose}>
            <div
                onClick={(e) => e.stopPropagation()}
                className={cn('max-h-[92vh] w-full overflow-y-auto rounded-t-2xl bg-white p-5 shadow-2xl sm:rounded-2xl sm:p-6', size === 'sm' ? 'sm:max-w-sm' : size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-lg')}
            >
                <div className="mb-4 flex items-start justify-between gap-4">
                    <h2 className="text-lg font-semibold text-zinc-900">{title}</h2>
                    <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1 text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700">✕</button>
                </div>
                {children}
            </div>
        </div>
    );
}

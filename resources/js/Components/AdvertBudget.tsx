import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AdvertQuote } from '@/lib/advertQuote';

type Money = (n: number) => string;

/**
 * Where every dollar goes: ad budget (paid to Meta), payment charges passed
 * on at cost (DSTW, card, tax), and our management fee. Fully transparent.
 */
export function BudgetBreakdown({ q, money, tone = 'light', className }: { q: AdvertQuote; money: Money; tone?: 'light' | 'dark'; className?: string }) {
    const { t } = useTranslation();
    const dark = tone === 'dark';
    const pct = (n: number) => (q.total > 0 ? (n / q.total) * 100 : 0);
    const muted = dark ? 'text-white/60' : 'text-zinc-500';
    const rows = [
        { dot: 'bg-brand-orange', label: t('adb_budget'), hint: t('adb_budget_per_day', { per_day: money(q.budget_per_day), days: String(q.days) }), value: q.total_budget },
        { dot: 'bg-sky-500', label: t('adb_payment'), hint: t('adb_payment_hint'), value: q.payment_charges },
        { dot: dark ? 'bg-white/40' : 'bg-zinc-400', label: t('adb_mgmt'), hint: t('adb_mgmt_hint'), value: q.management_fee },
    ];
    return (
        <div className={className}>
            <div className={cn('flex h-2 overflow-hidden rounded-full', dark ? 'bg-white/15' : 'bg-zinc-200')} aria-hidden>
                {rows.map((r) => <span key={r.label} className={r.dot} style={{ width: `${pct(r.value)}%` }} />)}
            </div>
            <dl className="mt-3 space-y-2.5 text-sm">
                {rows.map((r) => (
                    <div key={r.label} className="flex items-start justify-between gap-3">
                        <dt>
                            <span className="flex items-center gap-2 font-medium"><span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', r.dot)} />{r.label}</span>
                            <span className={cn('block pl-[1.125rem] text-xs', muted)}>{r.hint}</span>
                        </dt>
                        <dd className="font-semibold tabular-nums">{money(r.value)}</dd>
                    </div>
                ))}
                <div className={cn('flex items-end justify-between border-t pt-3', dark ? 'border-white/15' : 'border-zinc-100')}>
                    <dt className="font-semibold">{t('adb_total')}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{money(q.total)}</dd>
                </div>
            </dl>
        </div>
    );
}

/** "Add more daily budget" chips. Each shows what it adds to the price. */
export function ExtraBudgetPicker({ quotes, base, feeRate, value, onChange, money, tone = 'light' }: {
    quotes: AdvertQuote[]; base: AdvertQuote; feeRate: number; value: number; onChange: (v: number) => void; money: Money; tone?: 'light' | 'dark';
}) {
    const { t } = useTranslation();
    const dark = tone === 'dark';
    return (
        <div>
            <div role="radiogroup" aria-label={t('adb_boost_title')} className="grid grid-cols-3 gap-2">
                {quotes.map((q) => {
                    const perDay = q.extra_per_day;
                    const on = value === perDay;
                    return (
                        <button key={perDay} type="button" role="radio" aria-checked={on} onClick={() => onChange(perDay)}
                            className={cn('rounded-xl px-2 py-2.5 text-center transition',
                                on ? 'bg-brand-orange text-white shadow-sm' : dark ? 'bg-white/10 text-white hover:bg-white/20' : 'bg-white text-zinc-800 ring-1 ring-zinc-200 hover:ring-zinc-300')}>
                            <span className="block text-sm font-bold">{perDay === 0 ? t('adb_none') : t('adb_plus_per_day', { amount: Number.isInteger(perDay) ? `$${perDay}` : money(perDay) })}</span>
                            <span className={cn('block text-[0.7rem]', on ? 'text-white/85' : dark ? 'text-white/60' : 'text-zinc-500')}>
                                {perDay === 0 ? t('adb_included') : `+${money(q.total - base.total)}`}
                            </span>
                        </button>
                    );
                })}
            </div>
            <p className={cn('mt-2 text-xs', dark ? 'text-white/60' : 'text-zinc-500')}>{t('adb_boost_hint', { per_dollar: money(1 + feeRate) })}</p>
        </div>
    );
}

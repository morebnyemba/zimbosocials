import { useTranslation } from '@/lib/i18n';
import { cn } from '@/lib/utils';
import type { AdvertQuote } from '@/lib/advertQuote';
import { quoteWithExtra } from '@/lib/advertQuote';

type Money = (n: number) => string;

/** Where the money goes: ad budget (paid to Meta) vs management and charges. */
export function BudgetBreakdown({ q, money, tone = 'light', className }: { q: AdvertQuote; money: Money; tone?: 'light' | 'dark'; className?: string }) {
    const { t } = useTranslation();
    const dark = tone === 'dark';
    const budgetShare = q.total > 0 ? Math.round((q.total_budget / q.total) * 100) : 0;
    const muted = dark ? 'text-white/60' : 'text-zinc-500';
    return (
        <div className={className}>
            <div className={cn('flex h-2 overflow-hidden rounded-full', dark ? 'bg-white/15' : 'bg-zinc-200')} aria-hidden>
                <span className="bg-brand-orange" style={{ width: `${budgetShare}%` }} />
            </div>
            <dl className="mt-3 space-y-2.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                    <dt>
                        <span className="flex items-center gap-2 font-medium"><span className="h-2.5 w-2.5 rounded-full bg-brand-orange" />{t('adb_budget')}</span>
                        <span className={cn('block pl-[1.125rem] text-xs', muted)}>{t('adb_budget_per_day', { per_day: money(q.budget_per_day), days: String(q.days) })}</span>
                    </dt>
                    <dd className="font-semibold tabular-nums">{money(q.total_budget)}</dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                    <dt>
                        <span className="flex items-center gap-2 font-medium"><span className={cn('h-2.5 w-2.5 rounded-full', dark ? 'bg-white/30' : 'bg-zinc-300')} />{t('adb_fee')}</span>
                        <span className={cn('block pl-[1.125rem] text-xs', muted)}>{t('adb_fee_hint')}</span>
                    </dt>
                    <dd className="font-semibold tabular-nums">{money(q.total_fee)}</dd>
                </div>
                <div className={cn('flex items-end justify-between border-t pt-3', dark ? 'border-white/15' : 'border-zinc-100')}>
                    <dt className="font-semibold">{t('adb_total')}</dt>
                    <dd className="text-2xl font-bold tabular-nums">{money(q.total)}</dd>
                </div>
            </dl>
        </div>
    );
}

/** "Add more daily budget" chips. Each shows what it adds to the price. */
export function ExtraBudgetPicker({ base, options, feeRate, value, onChange, money, tone = 'light' }: {
    base: AdvertQuote; options: number[]; feeRate: number; value: number; onChange: (v: number) => void; money: Money; tone?: 'light' | 'dark';
}) {
    const { t } = useTranslation();
    const dark = tone === 'dark';
    const all = [0, ...options];
    return (
        <div>
            <div role="radiogroup" aria-label={t('adb_boost_title')} className="grid grid-cols-3 gap-2">
                {all.map((perDay) => {
                    const q = quoteWithExtra(base, perDay, feeRate);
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
            <p className={cn('mt-2 text-xs', dark ? 'text-white/60' : 'text-zinc-500')}>{t('adb_boost_hint', { rate: String(Math.round(feeRate * 100)) })}</p>
        </div>
    );
}

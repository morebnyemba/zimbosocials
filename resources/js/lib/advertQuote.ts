/**
 * Client mirror of AdvertBooking::quote() for live previews only. The server
 * always recomputes the charge on submit, so this can never set a price; keep
 * the arithmetic and rounding identical so the preview matches what is charged.
 */
export type AdvertQuote = {
    days: number;
    base_price: number;
    ad_budget: number;
    fee: number;
    extra_per_day: number;
    extra_budget: number;
    extra_fee: number;
    total_budget: number;
    budget_per_day: number;
    total_fee: number;
    total: number;
};

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

export function quoteWithExtra(base: Pick<AdvertQuote, 'days' | 'base_price' | 'ad_budget'>, extraPerDay: number, feeRate: number): AdvertQuote {
    const days = Math.max(1, base.days);
    const extra = r2(extraPerDay * days);
    const extraFee = r2(extra * feeRate);
    const totalBudget = r2(base.ad_budget + extra);
    return {
        days,
        base_price: base.base_price,
        ad_budget: base.ad_budget,
        fee: r2(base.base_price - base.ad_budget),
        extra_per_day: extraPerDay,
        extra_budget: extra,
        extra_fee: extraFee,
        total_budget: totalBudget,
        budget_per_day: r2(totalBudget / days),
        total_fee: r2(base.base_price - base.ad_budget + extraFee),
        total: r2(base.base_price + extra + extraFee),
    };
}

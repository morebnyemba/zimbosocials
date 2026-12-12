/**
 * Advert money as worked out by AdvertBooking::quote() on the server. Pages
 * get one quote per extra-budget option and only look them up, so the browser
 * never does the arithmetic; the server re-quotes on submit regardless.
 */
export type AdvertQuote = {
    days: number;
    base_price: number;
    ad_budget: number;
    extra_per_day: number;
    extra_budget: number;
    total_budget: number;
    budget_per_day: number;
    total_fee: number;
    payment_charges: number;
    management_fee: number;
    total: number;
};

/** The quote for a given extra per-day budget, falling back to the base quote. */
export function pickQuote(quotes: AdvertQuote[], base: AdvertQuote, extraPerDay: number): AdvertQuote {
    return quotes.find((q) => q.extra_per_day === extraPerDay) ?? base;
}

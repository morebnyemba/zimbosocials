import MarketingLayout from "@/Layouts/MarketingLayout"
import { AdvertPackage, ExtraBudgetConfig, PackageCard, ProofFigures, ProofStrip, whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { EXAMPLE_ADS, ExampleTag, PhoneFrame, SponsoredPost } from "@/Components/Marketing/AdMockup"
import { Container, CtaBand, Eyebrow, FaqList, HeroGlow, SectionHeading, TownsTicker, mkt } from "@/Components/Marketing/Kit"
import { BudgetBreakdown, ExtraBudgetPicker } from "@/Components/AdvertBudget"
import { pickQuote } from "@/lib/advertQuote"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { useState } from "react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowDown, FiBarChart2, FiCheck, FiFilm, FiMapPin, FiX } from "react-icons/fi"
import { LuMegaphone } from "react-icons/lu"

type Props = { packages: AdvertPackage[]; extraBudget: ExtraBudgetConfig; proof: ProofFigures }

export default function Advertising({ packages, extraBudget, proof }: Props) {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined
  const [preview, setPreview] = useState<AdvertPackage | null>(null)
  const fromPrice = packages.length ? Math.min(...packages.map((p) => p.price)) : 0

  const included = [
    { icon: FiMapPin, title: t("ads_inc_targeting_title"), body: t("ads_inc_targeting_body") },
    { icon: FiFilm, title: t("ads_inc_video_title"), body: t("ads_inc_video_body") },
    { icon: LuMegaphone, title: t("ads_inc_setup_title"), body: t("ads_inc_setup_body") },
    { icon: FiBarChart2, title: t("ads_inc_report_title"), body: t("ads_inc_report_body") },
  ]

  const faqs = [1, 2, 3, 4, 5].map((n) => ({ q: t(`ads_faq${n}_q`), a: t(`ads_faq${n}_a`) }))

  return (
    <MarketingLayout
      title={t("ads_seo_title")}
      description={t("ads_seo_description", { price: fromPrice.toFixed(0) })}
      seoPath="/advertising"
      seoImage={packages.find((p) => p.recommended)?.image ?? undefined}
      keywords={["Facebook ads Zimbabwe", "Instagram ads Zimbabwe", "advertise my business Zimbabwe", "WhatsApp ads Zimbabwe"]}
      structuredData={[
        {
          "@context": "https://schema.org",
          "@type": "Service",
          name: "Sponsored adverts on Facebook and Instagram",
          areaServed: "ZW",
          offers: packages.map((p) => ({ "@type": "Offer", name: p.label, price: p.price, priceCurrency: "USD" })),
        },
      ]}
    >
      <section className="relative overflow-hidden bg-brand-ink text-white">
        <HeroGlow />
        <Container className="relative grid items-center gap-12 pb-20 pt-12 sm:pt-16 lg:grid-cols-[1.1fr_0.9fr] lg:pb-24 lg:pt-20">
          <div>
            <Eyebrow tone="dark">{t("mk_ads_eyebrow", { price: fromPrice.toFixed(0) })}</Eyebrow>
            <h1 className="mt-5 font-display text-[2.6rem] font-extrabold leading-[1] tracking-tight sm:text-6xl">{t("ads_title")}</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">{t("ads_subtitle")}</p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <a href="#packages" className={mkt.primary}>
                {t("mk_ads_cta_packages")} <FiArrowDown className="h-5 w-5" />
              </a>
              {whatsapp && (
                <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className={mkt.outlineDark}>
                  <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
                </a>
              )}
            </div>
            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[0.95rem] text-white/80">
              {[t("mk_trust_budget"), t("home_point_video"), t("home_point_pay")].map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-gold text-brand-ink"><FiCheck className="h-3 w-3" strokeWidth={3} /></span>
                  {p}
                </li>
              ))}
            </ul>
            <ProofStrip proof={proof} tone="dark" className="mt-10 border-t border-white/10 pt-8" />
          </div>

          {/* Two example adverts, overlapping. Hidden below sm: the gallery further down covers phones. */}
          <div className="relative mx-auto hidden h-[30rem] w-full max-w-md sm:block">
            <ExampleTag className="absolute left-0 top-0 z-30">{t("mk_example_label")}</ExampleTag>
            <PhoneFrame className="absolute left-0 top-8 z-10 w-60 -rotate-6">
              <SponsoredPost ad={EXAMPLE_ADS[1]} label={t("mk_example_label")} compact />
            </PhoneFrame>
            <PhoneFrame className="absolute right-0 top-0 z-20 w-64 rotate-3">
              <SponsoredPost ad={EXAMPLE_ADS[2]} label={t("mk_example_label")} />
            </PhoneFrame>
          </div>
        </Container>
      </section>

      <TownsTicker label={t("mk_towns_label")} />

      <section id="packages" className="scroll-mt-20 py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("mk_packages_eyebrow")} title={t("ads_packages_title")} subtitle={t("ads_packages_subtitle")} align="center" />
          <div className="mx-auto mt-14 grid max-w-4xl gap-5 sm:grid-cols-2">
            {packages.map((p) => (
              <div key={p.key} className="flex flex-col gap-3">
                <PackageCard pkg={p} whatsapp={whatsapp} />
                {p.quote && (
                  <button type="button" onClick={() => setPreview(p)} className="text-sm font-semibold text-brand-ink/70 underline-offset-4 hover:text-brand-ink hover:underline">
                    {t("ads_view_plan")}
                  </button>
                )}
              </div>
            ))}
          </div>
        </Container>
      </section>

      <section className="bg-brand-ink py-20 text-white sm:py-24">
        <Container className="grid items-center gap-14 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <SectionHeading tone="dark" eyebrow={t("mk_ads_included_eyebrow")} title={t("ads_included_title")} />
            <div className="mt-12 grid gap-x-8 gap-y-10 sm:grid-cols-2">
              {included.map((i) => (
                <div key={i.title}>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gold text-brand-ink"><i.icon className="h-5 w-5" /></span>
                  <h3 className="mt-4 font-display text-xl font-bold">{i.title}</h3>
                  <p className="mt-2 leading-relaxed text-white/70">{i.body}</p>
                </div>
              ))}
            </div>
          </div>
          <div className="relative mx-auto w-full max-w-[17rem]">
            <ExampleTag className="absolute -top-3 left-1/2 z-20 -translate-x-1/2">{t("mk_example_label")}</ExampleTag>
            <PhoneFrame>
              <SponsoredPost ad={EXAMPLE_ADS[3]} label={t("mk_example_label")} />
            </PhoneFrame>
          </div>
        </Container>
      </section>

      <section className="py-20 sm:py-24">
        <Container className="grid gap-12 lg:grid-cols-[0.8fr_1.2fr]">
          <div>
            <SectionHeading eyebrow={t("mk_faq_eyebrow")} title={t("home_faq_title")} />
            {whatsapp && (
              <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="mt-8 inline-flex items-center gap-2 font-semibold text-brand-ink hover:text-brand-orange">
                <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("mk_faq_more")}
              </a>
            )}
          </div>
          <FaqList items={faqs} />
        </Container>
      </section>

      {whatsapp && (
        <CtaBand title={t("ads_final_title")} body={t("ads_final_body")}>
          <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-ink px-6 py-3.5 text-base font-semibold text-white transition hover:bg-black">
            <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
          </a>
        </CtaBand>
      )}

      {preview && preview.quote && (
        <PlanDetails pkg={preview} extraBudget={extraBudget} whatsapp={whatsapp} onClose={() => setPreview(null)} />
      )}
    </MarketingLayout>
  )
}

const money = (n: number) => `$${n.toFixed(2)}`

/** "View plan details": where the money goes, plus the add-budget upsell with a live total. */
function PlanDetails({ pkg, extraBudget, whatsapp, onClose }: { pkg: AdvertPackage; extraBudget: ExtraBudgetConfig; whatsapp?: string; onClose: () => void }) {
  const { t } = useTranslation()
  const [extra, setExtra] = useState(0)
  const q = pickQuote(pkg.quotes, pkg.quote!, extra)
  const prefill = extra > 0
    ? t("wa_prefill_package_boost", { label: pkg.label, price: q.total.toFixed(2), per_day: extra.toFixed(0) })
    : t("wa_prefill_package", { label: pkg.label, price: pkg.price.toFixed(0) })

  return (
    <div role="dialog" aria-modal="true" aria-label={pkg.label} onClick={onClose} className="fixed inset-0 z-[100] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="relative max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-[1.75rem] bg-white p-6 text-brand-ink shadow-2xl sm:rounded-[1.75rem] sm:p-8" onClick={(e) => e.stopPropagation()}>
        <button type="button" onClick={onClose} aria-label={t("close")} className="absolute right-4 top-4 rounded-full bg-zinc-100 p-2 hover:bg-zinc-200">
          <FiX className="h-5 w-5" />
        </button>
        <p className="text-sm font-semibold uppercase tracking-[0.12em] text-brand-orange">{t("ads_package_days", { label: pkg.label })}</p>
        <p className="mt-2 font-display text-4xl font-extrabold tracking-tight tabular-nums">{money(q.total)}</p>
        {pkg.blurb && <p className="mt-3 text-[0.95rem] leading-relaxed text-zinc-600">{pkg.blurb}</p>}

        <BudgetBreakdown q={q} money={money} className="mt-6" />

        {extraBudget.options.length > 0 && (
          <div className="mt-7 rounded-2xl bg-brand-cream/60 p-4">
            <p className="font-semibold">{t("adb_boost_title")}</p>
            <p className="mt-1 text-sm text-zinc-600">{t("adb_boost_sub", { per_day: money(pkg.quote!.budget_per_day) })}</p>
            <div className="mt-3">
              <ExtraBudgetPicker quotes={pkg.quotes} base={pkg.quote!} feeRate={extraBudget.fee_rate} value={extra} onChange={setExtra} money={money} />
            </div>
          </div>
        )}

        <div className="mt-7 grid gap-2">
          <Link
            href={route("advertise.index", extra > 0 ? { package: pkg.key, extra } : { package: pkg.key })}
            className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-ink px-4 py-3 font-semibold text-white transition hover:bg-black"
          >
            {t("ads_book_now")}
          </Link>
          {whatsapp && (
            <a href={whatsappLink(whatsapp, prefill)} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-brand-ink transition hover:border-zinc-400">
              <FaWhatsapp className="h-4 w-4 text-[#25D366]" /> {t("ads_book_whatsapp_alt")}
            </a>
          )}
        </div>
      </div>
    </div>
  )
}

import MarketingLayout from "@/Layouts/MarketingLayout"
import { AdvertPackage, PackageCard, ProofFigures, ProofStrip, whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { useTranslation } from "@/lib/i18n"
import { usePage } from "@inertiajs/react"
import { useState } from "react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiBarChart2, FiCheck, FiFilm, FiMapPin, FiX } from "react-icons/fi"
import { LuMegaphone } from "react-icons/lu"

type Props = { packages: AdvertPackage[]; proof: ProofFigures }

export default function Advertising({ packages, proof }: Props) {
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
      <section className="border-b border-zinc-200 bg-gradient-to-b from-emerald-50/70 to-white">
        <div className="mx-auto max-w-4xl px-4 py-12 text-center sm:px-6 lg:py-16">
          <h1 className="text-4xl font-bold leading-tight tracking-tight text-zinc-900 sm:text-5xl">{t("ads_title")}</h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-zinc-600">{t("ads_subtitle")}</p>
          <ul className="mx-auto mt-6 flex max-w-2xl flex-wrap justify-center gap-x-6 gap-y-2 text-sm text-zinc-700">
            {[t("home_point_video"), t("home_point_report"), t("home_point_pay")].map((p) => (
              <li key={p} className="inline-flex items-center gap-1.5"><FiCheck className="h-4 w-4 text-emerald-700" /> {p}</li>
            ))}
          </ul>
        </div>
      </section>

      <ProofStrip proof={proof} />

      <section id="packages" className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("ads_packages_title")}</h2>
        <p className="mx-auto mt-2 max-w-xl text-center text-zinc-600">{t("ads_packages_subtitle")}</p>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {packages.map((p) => (
            <div key={p.key} className="flex flex-col gap-2">
              <PackageCard pkg={p} whatsapp={whatsapp} />
              {p.image && (
                <button type="button" onClick={() => setPreview(p)} className="text-sm font-medium text-emerald-700 hover:underline">
                  {t("ads_view_plan")}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="bg-zinc-50 py-14">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("ads_included_title")}</h2>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {included.map((i) => (
              <div key={i.title} className="rounded-2xl border border-zinc-200 bg-white p-5">
                <i.icon className="h-6 w-6 text-emerald-700" />
                <h3 className="mt-3 font-semibold text-zinc-900">{i.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-600">{i.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 py-14 sm:px-6 lg:px-8">
        <h2 className="text-center text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("home_faq_title")}</h2>
        <div className="mt-8 divide-y divide-zinc-200 rounded-2xl border border-zinc-200 bg-white">
          {faqs.map((f, i) => (
            <details key={i} className="group p-5" open={i === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-semibold text-zinc-900">
                {f.q}
                <span className="text-zinc-400 transition group-open:rotate-45">+</span>
              </summary>
              <p className="mt-3 text-sm leading-relaxed text-zinc-600">{f.a}</p>
            </details>
          ))}
        </div>
      </section>

      {whatsapp && (
        <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start gap-4 rounded-3xl bg-zinc-900 p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">{t("ads_final_title")}</h2>
              <p className="mt-2 max-w-xl text-zinc-300">{t("ads_final_body")}</p>
            </div>
            <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-xl bg-[#25D366] px-6 py-3 font-semibold text-white hover:brightness-95">
              <FaWhatsapp className="h-5 w-5" /> {t("chat_on_whatsapp")}
            </a>
          </div>
        </section>
      )}

      {preview && preview.image && (
        <div role="dialog" aria-modal="true" aria-label={preview.label} onClick={() => setPreview(null)} className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4">
          <div className="relative max-h-full max-w-lg" onClick={(e) => e.stopPropagation()}>
            <button type="button" onClick={() => setPreview(null)} aria-label={t("close")} className="absolute -right-3 -top-3 rounded-full bg-white p-2 shadow">
              <FiX className="h-5 w-5" />
            </button>
            <img src={preview.image} alt={preview.label} className="max-h-[85vh] w-auto rounded-xl" />
          </div>
        </div>
      )}
    </MarketingLayout>
  )
}

import MarketingLayout from "@/Layouts/MarketingLayout"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight, FiBarChart2, FiCheck, FiFilm, FiTrendingUp } from "react-icons/fi"
import { LuGraduationCap, LuMegaphone } from "react-icons/lu"
import { AdvertPackage, ProofFigures, ProofStrip, PackageCard, whatsappLink } from "@/Components/Marketing/AdvertBlocks"

type CourseTeaser = {
  slug: string
  title: string
  summary: string | null
  cover_image: string | null
  price: number
  lessons_count: number
}

type Props = {
  packages: AdvertPackage[]
  courses: CourseTeaser[]
  platforms: string[]
  proof: ProofFigures
}

const platformLabel = (p: string) => (p === "twitter" ? "X / Twitter" : p === "whatsapp" ? "WhatsApp" : p.charAt(0).toUpperCase() + p.slice(1))

export default function Home({ packages, courses, platforms, proof }: Props) {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined
  const featured = packages.find((p) => p.recommended) ?? packages[0]
  const fromPrice = packages.length ? Math.min(...packages.map((p) => p.price)) : null

  const steps = [
    { icon: LuMegaphone, title: t("home_step1_title"), body: t("home_step1_body") },
    { icon: FiFilm, title: t("home_step2_title"), body: t("home_step2_body") },
    { icon: FiTrendingUp, title: t("home_step3_title"), body: t("home_step3_body") },
    { icon: FiBarChart2, title: t("home_step4_title"), body: t("home_step4_body") },
  ]

  const faqs = [1, 2, 3, 4, 5, 6].map((n) => ({ q: t(`home_faq${n}_q`), a: t(`home_faq${n}_a`) }))

  return (
    <MarketingLayout
      title={t("home_seo_title")}
      description={t("home_seo_description")}
      seoPath="/"
      keywords={["advertise in Zimbabwe", "Facebook ads Zimbabwe", "Instagram ads Zimbabwe", "social media marketing Zimbabwe", "monetise Facebook page"]}
      structuredData={[
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          mainEntity: faqs.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
        },
      ]}
    >
      {/* Hero: lead with the advert offer, priced, with one clear action. */}
      <section className="border-b border-zinc-200 bg-gradient-to-b from-emerald-50/70 to-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.1fr_0.9fr] lg:px-8 lg:py-20">
          <div>
            <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-medium text-emerald-800 ring-1 ring-emerald-200">
              <LuMegaphone className="h-4 w-4" /> {t("home_eyebrow")}
            </p>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-zinc-900 sm:text-5xl">{t("home_title")}</h1>
            <p className="mt-4 max-w-xl text-lg text-zinc-600">{t("home_subtitle")}</p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link
                href={route("marketing.advertising")}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-6 py-3.5 text-base font-semibold text-white shadow-sm transition hover:bg-emerald-800"
              >
                {fromPrice !== null ? t("home_cta_packages_from", { price: fromPrice.toFixed(0) }) : t("home_cta_packages")}
                <FiArrowRight className="h-5 w-5" />
              </Link>
              {whatsapp && (
                <a
                  href={whatsappLink(whatsapp, t("wa_prefill_advertise"))}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-zinc-300 bg-white px-6 py-3.5 text-base font-semibold text-zinc-900 transition hover:border-zinc-400"
                >
                  <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
                </a>
              )}
            </div>

            <ul className="mt-8 grid gap-2 text-sm text-zinc-700 sm:grid-cols-3">
              {[t("home_point_video"), t("home_point_report"), t("home_point_pay")].map((p) => (
                <li key={p} className="flex items-start gap-2">
                  <FiCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" /> {p}
                </li>
              ))}
            </ul>
          </div>

          {featured && (
            <div className="mx-auto w-full max-w-md lg:max-w-none">
              <PackageCard pkg={featured} whatsapp={whatsapp} highlight />
            </div>
          )}
        </div>
      </section>

      <ProofStrip proof={proof} />

      {/* Three offers */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("home_offers_title")}</h2>
        <p className="mt-2 max-w-2xl text-zinc-600">{t("home_offers_subtitle")}</p>
        <div className="mt-8 grid gap-4 md:grid-cols-3">
          {[
            { icon: LuMegaphone, title: t("home_offer_ads_title"), body: t("home_offer_ads_body"), href: route("marketing.advertising"), cta: t("home_offer_ads_cta") },
            { icon: LuGraduationCap, title: t("home_offer_learn_title"), body: t("home_offer_learn_body"), href: route("courses.index"), cta: t("home_offer_learn_cta") },
            { icon: FiTrendingUp, title: t("home_offer_grow_title"), body: t("home_offer_grow_body"), href: route("marketing.services"), cta: t("home_offer_grow_cta") },
          ].map((o) => (
            <Link key={o.title} href={o.href} className="group flex flex-col rounded-2xl border border-zinc-200 bg-white p-6 transition hover:border-emerald-300 hover:shadow-md">
              <span className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
                <o.icon className="h-5 w-5" />
              </span>
              <h3 className="text-lg font-semibold text-zinc-900">{o.title}</h3>
              <p className="mt-2 flex-1 text-sm leading-relaxed text-zinc-600">{o.body}</p>
              <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-emerald-700 group-hover:gap-2">
                {o.cta} <FiArrowRight className="h-4 w-4" />
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* How an advert works */}
      <section className="bg-zinc-50 py-16">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("home_steps_title")}</h2>
          <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-2xl border border-zinc-200 bg-white p-5">
                <div className="flex items-center gap-3">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-700 text-sm font-bold text-white">{i + 1}</span>
                  <s.icon className="h-5 w-5 text-zinc-400" />
                </div>
                <h3 className="mt-4 font-semibold text-zinc-900">{s.title}</h3>
                <p className="mt-1 text-sm leading-relaxed text-zinc-600">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8">
            <Link href={route("marketing.advertising")} className="inline-flex items-center gap-2 font-semibold text-emerald-700 hover:underline">
              {t("home_see_all_packages")} <FiArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      {/* Courses (only once one is published) */}
      {courses.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h2 className="text-2xl font-bold tracking-tight text-zinc-900 sm:text-3xl">{t("home_courses_title")}</h2>
              <p className="mt-2 max-w-2xl text-zinc-600">{t("home_courses_subtitle")}</p>
            </div>
            <Link href={route("courses.index")} className="inline-flex items-center gap-1 font-semibold text-emerald-700 hover:underline">
              {t("home_courses_all")} <FiArrowRight className="h-4 w-4" />
            </Link>
          </div>
          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {courses.map((c) => (
              <Link key={c.slug} href={route("courses.show", c.slug)} className="group overflow-hidden rounded-2xl border border-zinc-200 bg-white transition hover:border-emerald-300 hover:shadow-md">
                <div className="flex aspect-[16/9] items-center justify-center bg-gradient-to-br from-emerald-50 to-amber-50">
                  {c.cover_image ? <img src={c.cover_image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <LuGraduationCap className="h-10 w-10 text-emerald-600/60" />}
                </div>
                <div className="p-5">
                  <h3 className="font-semibold text-zinc-900 group-hover:text-emerald-700">{c.title}</h3>
                  {c.summary && <p className="mt-1 line-clamp-2 text-sm text-zinc-600">{c.summary}</p>}
                  <p className="mt-3 flex justify-between text-sm">
                    <span className="text-zinc-500">{t("courses_lessons_count", { count: c.lessons_count })}</span>
                    <span className="font-semibold text-zinc-900">{c.price > 0 ? `$${c.price.toFixed(2)}` : t("courses_free")}</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Growth services: still available, no longer the headline */}
      {platforms.length > 0 && (
        <section className="border-y border-zinc-200 bg-white py-12">
          <div className="mx-auto flex max-w-7xl flex-col gap-6 px-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between lg:px-8">
            <div className="max-w-xl">
              <h2 className="text-xl font-bold text-zinc-900">{t("home_grow_title")}</h2>
              <p className="mt-1 text-sm text-zinc-600">{t("home_grow_body")}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {platforms.map((p) => (
                <Link key={p} href={route("marketing.services")} className="rounded-full border border-zinc-200 px-3 py-1.5 text-sm font-medium text-zinc-700 hover:border-emerald-300 hover:text-emerald-700">
                  {platformLabel(p)}
                </Link>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* FAQ: native <details>, readable without JavaScript */}
      <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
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

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 pb-8 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start gap-6 rounded-3xl bg-zinc-900 p-8 text-white sm:p-12 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-2xl font-bold sm:text-3xl">{t("home_final_title")}</h2>
            <p className="mt-2 max-w-xl text-zinc-300">{t("home_final_body")}</p>
          </div>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <Link href={route("marketing.advertising")} className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-6 py-3 font-semibold text-zinc-900 hover:bg-zinc-100">
              {t("home_cta_packages")} <FiArrowRight className="h-4 w-4" />
            </Link>
            {whatsapp && (
              <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-6 py-3 font-semibold text-white hover:brightness-95">
                <FaWhatsapp className="h-5 w-5" /> {t("chat_on_whatsapp")}
              </a>
            )}
          </div>
        </div>
      </section>
    </MarketingLayout>
  )
}

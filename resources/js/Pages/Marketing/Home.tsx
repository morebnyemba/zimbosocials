import MarketingLayout from "@/Layouts/MarketingLayout"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight, FiBarChart2, FiCheck, FiGift, FiTrendingUp } from "react-icons/fi"
import { LuGraduationCap } from "react-icons/lu"
import { AdvertPackage, ProofFigures, ProofStrip, PackageCard, whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { EXAMPLE_ADS, ExampleTag, PhoneFrame, SponsoredPost } from "@/Components/Marketing/AdMockup"
import { Container, CtaBand, Eyebrow, FaqList, HeroGlow, SectionHeading, TownsTicker, mkt } from "@/Components/Marketing/Kit"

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

export default function Home({ packages, courses, proof }: Props) {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined
  const signedIn = Boolean((usePage().props as any).auth?.user)
  const fromPrice = packages.length ? Math.min(...packages.map((p) => p.price)) : null

  const steps = [1, 2, 3, 4].map((n) => ({ title: t(`home_step${n}_title`), body: t(`home_step${n}_body`) }))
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
      {/* ── Hero: the offer on the left, what it looks like on the right ── */}
      <section className="relative overflow-hidden bg-brand-ink text-white">
        <HeroGlow />
        <Container className="relative grid items-center gap-12 pb-16 pt-12 sm:pt-16 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8 lg:pb-24 lg:pt-20">
          <div>
            <Eyebrow tone="dark">{t("mk_hero_eyebrow")}</Eyebrow>
            <h1 className="mt-5 font-display text-[2.75rem] font-extrabold leading-[0.98] tracking-tight sm:text-6xl lg:text-7xl">
              {t("mk_hero_title_a")} <span className="text-brand-gold">{t("mk_hero_title_b")}</span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-white/75 sm:text-xl">{t("mk_hero_sub")}</p>

            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href={route("marketing.advertising")} className={mkt.primary}>
                {fromPrice !== null ? t("home_cta_packages_from", { price: fromPrice.toFixed(0) }) : t("home_cta_packages")}
                <FiArrowRight className="h-5 w-5" />
              </Link>
              {whatsapp && (
                <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className={mkt.outlineDark}>
                  <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
                </a>
              )}
            </div>

            <ul className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-[0.95rem] text-white/80">
              {[t("mk_trust_budget"), t("home_point_report"), t("home_point_pay")].map((p) => (
                <li key={p} className="flex items-center gap-2">
                  <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-gold text-brand-ink"><FiCheck className="h-3 w-3" strokeWidth={3} /></span>
                  {p}
                </li>
              ))}
            </ul>

            <ProofStrip proof={proof} tone="dark" className="mt-10 border-t border-white/10 pt-8" />
          </div>

          {/* Example advert in a phone, with what the customer gets around it. */}
          <div className="relative mx-auto w-full max-w-[17rem] sm:max-w-[21rem]">
            <ExampleTag className="absolute -top-3 left-1/2 z-20 -translate-x-1/2">{t("mk_example_label")}</ExampleTag>
            <PhoneFrame className="rotate-[2deg]">
              <SponsoredPost ad={EXAMPLE_ADS[0]} label={t("mk_example_label")} />
            </PhoneFrame>

            <div className="absolute -left-6 top-1/3 z-20 hidden w-56 -rotate-[4deg] rounded-2xl bg-white p-3 text-brand-ink shadow-2xl sm:-left-20 sm:block">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#128C7E]">
                <FaWhatsapp className="h-3.5 w-3.5" /> {t("mk_chip_message_from")}
              </p>
              <p className="mt-1.5 rounded-xl rounded-tl-sm bg-[#DCF8C6] px-3 py-2 text-sm leading-snug">{t("mk_chip_message")}</p>
            </div>

            <div className="absolute -bottom-6 -right-4 z-20 w-52 rotate-[3deg] rounded-2xl bg-brand-orange p-4 text-white shadow-2xl sm:-right-12">
              <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wide text-white/80">
                <FiBarChart2 className="h-3.5 w-3.5" /> {t("mk_chip_report_title")}
              </p>
              <p className="mt-1 font-display text-lg font-bold leading-tight">{t("mk_chip_report_body")}</p>
            </div>
          </div>
        </Container>
      </section>

      <TownsTicker label={t("mk_towns_label")} />

      {/* ── Example adverts ── */}
      <section className="py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("mk_examples_eyebrow")} title={t("mk_examples_title")} subtitle={t("mk_examples_sub")} />
        </Container>
        {/* Swipe on phones, grid on desktop. */}
        <div className="mt-12 flex snap-x snap-mandatory gap-5 overflow-x-auto px-5 pb-6 sm:px-6 lg:mx-auto lg:grid lg:max-w-7xl lg:grid-cols-4 lg:overflow-visible lg:px-8 [&::-webkit-scrollbar]:hidden">
          {EXAMPLE_ADS.map((ad, i) => (
            <div key={ad.key} className={`w-[16.5rem] shrink-0 snap-center lg:w-auto ${i % 2 ? "lg:mt-10" : ""}`}>
              <PhoneFrame>
                <SponsoredPost ad={ad} label={t("mk_example_label")} />
              </PhoneFrame>
            </div>
          ))}
        </div>
        <Container>
          <p className="mt-4 text-sm text-zinc-500">{t("mk_examples_note")}</p>
        </Container>
      </section>

      {/* ── How it works ── */}
      <section className="bg-white py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("mk_steps_eyebrow")} title={t("home_steps_title")} />
          <ol className="mt-12 grid grid-cols-2 gap-x-5 gap-y-10 lg:grid-cols-4 lg:gap-6">
            {steps.map((s, i) => (
              <li key={s.title} className="relative">
                <div className="flex items-center gap-4">
                  <span className="font-display text-5xl font-extrabold leading-none text-brand-orange sm:text-6xl">{String(i + 1).padStart(2, "0")}</span>
                  {i < steps.length - 1 && <span aria-hidden className="hidden h-px flex-1 bg-brand-ink/15 lg:block" />}
                </div>
                <h3 className="mt-4 font-display text-xl font-bold text-brand-ink sm:text-2xl">{s.title}</h3>
                <p className="mt-2 text-[0.95rem] leading-relaxed text-zinc-600">{s.body}</p>
              </li>
            ))}
          </ol>
        </Container>
      </section>

      {/* ── Packages ── */}
      <section className="py-20 sm:py-24">
        <Container>
          <SectionHeading
            eyebrow={t("mk_packages_eyebrow")}
            title={t("ads_packages_title")}
            subtitle={t("ads_subtitle")}
            action={
              <Link href={route("marketing.advertising")} className="inline-flex items-center gap-2 font-semibold text-brand-ink hover:text-brand-orange">
                {t("mk_packages_compare")} <FiArrowRight className="h-4 w-4" />
              </Link>
            }
          />
        </Container>
        {/* Swipe row on phones (most popular first in view), grid from tablet up. */}
        <div className="mt-12 flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-4 pt-4 sm:mx-auto sm:grid sm:max-w-7xl sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-6 lg:grid-cols-4 lg:px-8 [&::-webkit-scrollbar]:hidden">
          {packages.map((p) => (
            <div key={p.key} className="w-[82%] shrink-0 snap-center sm:w-auto">
              <PackageCard pkg={p} whatsapp={whatsapp} />
            </div>
          ))}
        </div>
      </section>

      {/* ── More ways to grow ── */}
      <section className="pb-20 sm:pb-24">
        <Container>
          <SectionHeading eyebrow={t("mk_more_eyebrow")} title={t("mk_more_title")} />
          <div className="mt-12 grid gap-5 lg:grid-cols-3">
            {/* Courses: the biggest tile, listing real published courses. */}
            <div className="relative flex flex-col overflow-hidden rounded-[1.75rem] bg-brand-ink p-7 text-white sm:p-9 lg:col-span-2">
              <LuGraduationCap aria-hidden className="absolute -right-8 -top-8 h-48 w-48 text-white/5" />
              <Eyebrow tone="dark">{t("home_offer_learn_title")}</Eyebrow>
              <h3 className="mt-3 max-w-lg font-display text-3xl font-bold leading-tight sm:text-4xl">{t("home_courses_title")}</h3>
              <p className="mt-3 max-w-lg text-white/70">{t("home_offer_learn_body")}</p>
              {courses.length > 0 && (
                <ul className="mt-8 divide-y divide-white/10 border-y border-white/10">
                  {courses.map((c) => (
                    <li key={c.slug}>
                      <Link href={route("courses.show", c.slug)} className="group flex items-center gap-4 py-4">
                        <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white/10">
                          {c.cover_image ? <img src={c.cover_image} alt="" loading="lazy" className="h-full w-full object-cover" /> : <LuGraduationCap className="h-5 w-5 text-brand-gold" />}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold group-hover:text-brand-gold">{c.title}</span>
                          <span className="block text-sm text-white/55">{t("courses_lessons_count", { count: c.lessons_count })}</span>
                        </span>
                        <span className="font-display text-lg font-bold">{c.price > 0 ? `$${c.price.toFixed(0)}` : t("courses_free")}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link href={route("courses.index")} className={`${mkt.light} mt-8 self-start`}>
                {t("home_offer_learn_cta")} <FiArrowRight className="h-4 w-4" />
              </Link>
            </div>

            <div className="grid gap-5">
            <Link href={signedIn ? route("dashboard") : route("register")} className="group flex flex-col rounded-[1.75rem] bg-white p-7 ring-1 ring-brand-ink/10 transition hover:ring-brand-ink/30">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-cream text-brand-ink"><FiTrendingUp className="h-5 w-5" /></span>
              <h3 className="mt-5 font-display text-2xl font-bold text-brand-ink">{t("home_offer_grow_title")}</h3>
              <p className="mt-2 flex-1 leading-relaxed text-zinc-600">{t("home_offer_grow_body")}</p>
              <span className="mt-5 inline-flex items-center gap-2 font-semibold text-brand-orange group-hover:gap-3">{t("home_offer_grow_cta")} <FiArrowRight className="h-4 w-4" /></span>
            </Link>

            <Link href={route("marketing.referral-program")} className="group flex flex-col rounded-[1.75rem] bg-brand-gold p-7 text-brand-ink transition hover:brightness-95">
              <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/60"><FiGift className="h-5 w-5" /></span>
              <h3 className="mt-5 font-display text-2xl font-bold">{t("mk_referral_title")}</h3>
              <p className="mt-2 flex-1 leading-relaxed text-brand-ink/75">{t("mk_referral_body")}</p>
              <span className="mt-5 inline-flex items-center gap-2 font-semibold group-hover:gap-3">{t("mk_referral_cta")} <FiArrowRight className="h-4 w-4" /></span>
            </Link>
            </div>
          </div>
        </Container>
      </section>

      {/* ── FAQ ── */}
      <section className="bg-white py-20 sm:py-24">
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

      <div className="pt-20">
        <CtaBand title={t("home_final_title")} body={t("home_final_body")}>
          <Link href={route("marketing.advertising")} className={mkt.light}>
            {t("home_cta_packages")} <FiArrowRight className="h-4 w-4" />
          </Link>
          {whatsapp && (
            <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-ink px-6 py-3.5 text-base font-semibold text-white transition hover:bg-black">
              <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
            </a>
          )}
        </CtaBand>
      </div>
    </MarketingLayout>
  )
}

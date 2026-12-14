import MarketingLayout from "@/Layouts/MarketingLayout"
import { Container, CtaBand, PageHero, SectionHeading, mkt } from "@/Components/Marketing/Kit"
import { whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight, FiBarChart2, FiMapPin, FiMessageCircle, FiSmartphone, FiTrendingUp } from "react-icons/fi"
import { LuGraduationCap, LuMegaphone } from "react-icons/lu"

export default function AboutPage() {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined

  const pillars = [
    { icon: LuMegaphone, title: t("home_offer_ads_title"), body: t("home_offer_ads_body"), href: route("marketing.advertising"), cta: t("home_offer_ads_cta") },
    { icon: LuGraduationCap, title: t("home_offer_learn_title"), body: t("home_offer_learn_body"), href: route("courses.index"), cta: t("home_offer_learn_cta") },
    { icon: FiTrendingUp, title: t("home_offer_grow_title"), body: t("home_offer_grow_body"), href: route("register"), cta: t("home_offer_grow_cta") },
  ]

  const values = [
    { icon: FiBarChart2, title: t("about_value1_title"), body: t("about_value1_body") },
    { icon: FiMapPin, title: t("about_value2_title"), body: t("about_value2_body") },
    { icon: FiSmartphone, title: t("about_value3_title"), body: t("about_value3_body") },
    { icon: FiMessageCircle, title: t("about_value4_title"), body: t("about_value4_body") },
  ]

  return (
    <MarketingLayout
      title={t("about_seo_title")}
      description={t("about_seo_description")}
      seoPath="/about"
      keywords={["about Zimbo Socials", "advertising agency Zimbabwe", "Facebook ads Zimbabwe"]}
      structuredData={{ "@context": "https://schema.org", "@type": "AboutPage", name: t("about_seo_title"), url: "https://zimbosocials.co.zw/about", description: t("about_seo_description") }}
    >
      <PageHero eyebrow={t("about_eyebrow")} title={t("about_title")} subtitle={t("about_subtitle")} />

      <section className="py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("about_what_eyebrow")} title={t("about_what_title")} />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {pillars.map((p, i) => (
              <Link key={p.title} href={p.href} className={`group flex flex-col rounded-[1.75rem] p-7 transition ${i === 0 ? "bg-brand-ink text-white" : "bg-white text-brand-ink ring-1 ring-brand-ink/10 hover:ring-brand-ink/30"}`}>
                <span className={`flex h-12 w-12 items-center justify-center rounded-2xl ${i === 0 ? "bg-brand-gold text-brand-ink" : "bg-brand-cream"}`}><p.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-display text-2xl font-bold">{p.title}</h3>
                <p className={`mt-2 flex-1 leading-relaxed ${i === 0 ? "text-white/70" : "text-zinc-600"}`}>{p.body}</p>
                <span className={`mt-5 inline-flex items-center gap-2 font-semibold group-hover:gap-3 ${i === 0 ? "text-brand-gold" : "text-brand-orange"}`}>{p.cta} <FiArrowRight className="h-4 w-4" /></span>
              </Link>
            ))}
          </div>
        </Container>
      </section>

      <section className="bg-white py-20 sm:py-24">
        <Container className="grid gap-12 items-start lg:grid-cols-[0.8fr_1.2fr]">
          <SectionHeading eyebrow={t("about_values_eyebrow")} title={t("about_values_title")} subtitle={t("about_values_sub")} />
          <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
            {values.map((v) => (
              <div key={v.title}>
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-cream text-brand-ink"><v.icon className="h-5 w-5" /></span>
                <h3 className="mt-4 font-display text-xl font-bold text-brand-ink">{v.title}</h3>
                <p className="mt-2 leading-relaxed text-zinc-600">{v.body}</p>
              </div>
            ))}
          </div>
        </Container>
      </section>

      <div className="pt-20">
        <CtaBand title={t("about_cta_title")} body={t("about_cta_body")}>
          <Link href={route("marketing.advertising")} className={mkt.light}>
            {t("home_cta_packages")} <FiArrowRight className="h-4 w-4" />
          </Link>
          {whatsapp && (
            <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-ink px-6 py-3.5 text-base font-semibold text-white hover:bg-black">
              <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
            </a>
          )}
        </CtaBand>
      </div>
    </MarketingLayout>
  )
}

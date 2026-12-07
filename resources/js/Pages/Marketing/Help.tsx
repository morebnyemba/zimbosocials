import MarketingLayout from "@/Layouts/MarketingLayout"
import { Container, CtaBand, FaqList, PageHero } from "@/Components/Marketing/Kit"
import { whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight } from "react-icons/fi"

export default function HelpPage() {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined

  // Grouped by what people actually come here to fix. Advert answers reuse the
  // homepage FAQ so the two can never disagree.
  const groups = [
    { id: "adverts", title: t("help_group_adverts"), items: [1, 2, 3, 6].map((n) => ({ q: t(`home_faq${n}_q`), a: t(`home_faq${n}_a`) })) },
    {
      id: "payments",
      title: t("help_group_payments"),
      items: [
        { q: t("home_faq4_q"), a: t("home_faq4_a") },
        { q: t("help_pay2_q"), a: t("help_pay2_a") },
        { q: t("help_pay3_q"), a: t("help_pay3_a") },
      ],
    },
    {
      id: "orders",
      title: t("help_group_orders"),
      items: [
        { q: t("help_orders1_q"), a: t("help_orders1_a") },
        { q: t("home_faq5_q"), a: t("home_faq5_a") },
      ],
    },
    {
      id: "account",
      title: t("help_group_account"),
      items: [
        { q: t("help_account1_q"), a: t("help_account1_a") },
        { q: t("help_account2_q"), a: t("help_account2_a") },
      ],
    },
  ]

  return (
    <MarketingLayout
      title={t("help_seo_title")}
      description={t("help_seo_description")}
      seoPath="/help-center"
      keywords={["Zimbo Socials help", "advert questions Zimbabwe", "EcoCash deposit help"]}
      structuredData={{
        "@context": "https://schema.org",
        "@type": "FAQPage",
        mainEntity: groups.flatMap((g) => g.items).map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
      }}
    >
      <PageHero eyebrow={t("help_center")} title={t("help_title")} subtitle={t("help_subtitle")}>
        <div className="flex flex-wrap gap-2">
          {groups.map((g) => (
            <a key={g.id} href={`#${g.id}`} className="rounded-full border border-white/20 px-4 py-2 text-sm font-semibold text-white/85 transition hover:border-white/50 hover:text-white">
              {g.title}
            </a>
          ))}
        </div>
      </PageHero>

      <section className="py-16 sm:py-20">
        <Container className="max-w-5xl space-y-16">
          {groups.map((g) => (
            <div key={g.id} id={g.id} className="grid scroll-mt-24 gap-6 md:grid-cols-[14rem_1fr]">
              <h2 className="font-display text-2xl font-bold text-brand-ink">{g.title}</h2>
              <FaqList items={g.items} />
            </div>
          ))}
        </Container>
      </section>

      <CtaBand title={t("help_cta_title")} body={t("help_cta_body")}>
        {whatsapp && (
          <a href={whatsappLink(whatsapp, t("help_wa_prefill"))} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-ink px-6 py-3.5 text-base font-semibold text-white hover:bg-black">
            <FaWhatsapp className="h-5 w-5 text-[#25D366]" /> {t("chat_on_whatsapp")}
          </a>
        )}
        <Link href={route("marketing.contact")} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-base font-semibold text-brand-ink hover:bg-brand-cream">
          {t("contact")} <FiArrowRight className="h-4 w-4" />
        </Link>
      </CtaBand>
    </MarketingLayout>
  )
}

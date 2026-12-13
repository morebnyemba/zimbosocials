import MarketingLayout from "@/Layouts/MarketingLayout"
import { Container, PageHero, SectionHeading } from "@/Components/Marketing/Kit"
import { whatsappLink } from "@/Components/Marketing/AdvertBlocks"
import { useTranslation } from "@/lib/i18n"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight, FiClock, FiHash, FiLink, FiMail, FiShield } from "react-icons/fi"

const SUPPORT_EMAIL = "support@zimsocials.co.zw"

export default function ContactPage() {
  const { t } = useTranslation()
  const whatsapp = (usePage().props as any).contact?.whatsapp as string | undefined

  const tips = [
    { icon: FiHash, title: t("contact_tip1_title"), body: t("contact_tip1_body") },
    { icon: FiLink, title: t("contact_tip2_title"), body: t("contact_tip2_body") },
    { icon: FiShield, title: t("contact_tip3_title"), body: t("contact_tip3_body") },
  ]

  return (
    <MarketingLayout
      title={t("contact_seo_title")}
      description={t("contact_seo_description")}
      seoPath="/contact"
      keywords={["contact Zimbo Socials", "advertise Zimbabwe WhatsApp", "Zimbo Socials support"]}
      structuredData={{ "@context": "https://schema.org", "@type": "ContactPage", name: t("contact_seo_title"), url: "https://zimbosocials.co.zw/contact", description: t("contact_seo_description") }}
    >
      <PageHero
        eyebrow={t("contact")}
        title={t("contact_title")}
        subtitle={t("contact_subtitle")}
        aside={
          <div className="rounded-[1.75rem] bg-white p-6 text-brand-ink shadow-2xl sm:p-8">
            {whatsapp && (
              <a href={whatsappLink(whatsapp, t("wa_prefill_advertise"))} target="_blank" rel="noreferrer" className="flex items-center gap-4 rounded-2xl bg-[#25D366] p-4 text-white transition hover:brightness-95">
                <FaWhatsapp className="h-8 w-8 shrink-0" />
                <span>
                  <span className="block font-display text-xl font-bold">{t("chat_on_whatsapp")}</span>
                  <span className="block text-sm text-white/85">{t("contact_whatsapp_hint")}</span>
                </span>
              </a>
            )}
            <dl className="mt-6 space-y-5">
              <div className="flex gap-4">
                <dt className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-cream"><FiMail className="h-5 w-5" /><span className="sr-only">{t("contact_email_label")}</span></dt>
                <dd>
                  <a href={`mailto:${SUPPORT_EMAIL}`} className="font-semibold hover:text-brand-orange">{SUPPORT_EMAIL}</a>
                  <p className="text-sm text-zinc-500">{t("contact_email_hint")}</p>
                </dd>
              </div>
              <div className="flex gap-4">
                <dt className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-brand-cream"><FiClock className="h-5 w-5" /><span className="sr-only">{t("contact_hours_label")}</span></dt>
                <dd>
                  <p className="font-semibold">{t("contact_hours")}</p>
                  <p className="text-sm text-zinc-500">{t("contact_hours_hint")}</p>
                </dd>
              </div>
            </dl>
          </div>
        }
      />

      <section className="py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("contact_tips_eyebrow")} title={t("contact_tips_title")} />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {tips.map((tip) => (
              <div key={tip.title} className="rounded-[1.75rem] bg-white p-7 ring-1 ring-brand-ink/10">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-cream text-brand-ink"><tip.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-display text-xl font-bold text-brand-ink">{tip.title}</h3>
                <p className="mt-2 leading-relaxed text-zinc-600">{tip.body}</p>
              </div>
            ))}
          </div>
          <Link href={route("marketing.help")} className="mt-10 inline-flex items-center gap-2 font-semibold text-brand-ink hover:text-brand-orange">
            {t("contact_help_link")} <FiArrowRight className="h-4 w-4" />
          </Link>
        </Container>
      </section>
    </MarketingLayout>
  )
}

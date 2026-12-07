import MarketingLayout from "@/Layouts/MarketingLayout"
import { Container, PageHero, SectionHeading, mkt } from "@/Components/Marketing/Kit"
import { useTranslation } from "@/lib/i18n"
import { Link } from "@inertiajs/react"
import { FiAlertCircle, FiArrowRight, FiTrendingUp } from "react-icons/fi"
import { FaFacebookF, FaInstagram, FaTelegram, FaTiktok, FaWhatsapp, FaXTwitter, FaYoutube } from "react-icons/fa6"
import { LuGraduationCap, LuMegaphone } from "react-icons/lu"

type Service = { id: number; name: string; name_sn?: string | null; category: string }
type Props = { services: Record<string, Service[]> }

const ICONS: Record<string, typeof FaInstagram> = {
  instagram: FaInstagram,
  youtube: FaYoutube,
  facebook: FaFacebookF,
  twitter: FaXTwitter,
  telegram: FaTelegram,
  tiktok: FaTiktok,
  whatsapp: FaWhatsapp,
}

const LABELS: Record<string, string> = { twitter: "X / Twitter", whatsapp: "WhatsApp", tiktok: "TikTok", youtube: "YouTube", linkedin: "LinkedIn" }
const categoryLabel = (c: string) => LABELS[c.toLowerCase()] ?? c.charAt(0).toUpperCase() + c.slice(1)

/** Catalogue of account boosts. Honest framing: visibility, not a route to monetisation. */
export default function ServicesPage({ services }: Props) {
  const { t } = useTranslation()
  const groups = Object.entries(services)
  const total = groups.reduce((n, [, g]) => n + g.length, 0)

  return (
    <MarketingLayout
      title={t("svc_seo_title")}
      description={t("svc_seo_description")}
      seoPath="/our-services"
      keywords={["social media services Zimbabwe", "Instagram services", "TikTok services", "WhatsApp channel"]}
      structuredData={{
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: t("svc_seo_title"),
        itemListElement: groups.flatMap(([, g]) => g).slice(0, 30).map((s, i) => ({ "@type": "ListItem", position: i + 1, name: s.name })),
      }}
    >
      <PageHero eyebrow={t("svc_eyebrow")} title={t("svc_title")} subtitle={t("svc_subtitle", { count: String(total), platforms: String(groups.length) })}>
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href={route("register")} className={mkt.primary}>{t("svc_cta_prices")} <FiArrowRight className="h-5 w-5" /></Link>
          <a href="#catalogue" className={mkt.outlineDark}>{t("svc_cta_browse")}</a>
        </div>
      </PageHero>

      {/* Set expectations before the catalogue: boosts are not monetisation. */}
      <section className="py-16">
        <Container>
          <div className="grid gap-6 rounded-[1.75rem] bg-white p-7 ring-1 ring-brand-ink/10 sm:p-9 lg:grid-cols-[1fr_auto] lg:items-center">
            <div className="flex gap-4">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-brand-gold/25 text-brand-ink"><FiAlertCircle className="h-5 w-5" /></span>
              <div>
                <h2 className="font-display text-2xl font-bold text-brand-ink">{t("svc_honest_title")}</h2>
                <p className="mt-2 max-w-2xl leading-relaxed text-zinc-600">{t("svc_honest_body")}</p>
              </div>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col">
              <Link href={route("marketing.advertising")} className={mkt.outline}><LuMegaphone className="h-4 w-4" /> {t("nav_advertising")}</Link>
              <Link href={route("courses.index")} className={mkt.outline}><LuGraduationCap className="h-4 w-4" /> {t("courses_title")}</Link>
            </div>
          </div>
        </Container>
      </section>

      <section id="catalogue" className="scroll-mt-20 pb-20">
        <Container>
          <SectionHeading eyebrow={t("svc_catalogue_eyebrow")} title={t("svc_catalogue_title")} subtitle={t("svc_catalogue_sub")} />
          {groups.length === 0 ? (
            <p className="mt-10 text-zinc-500">{t("svc_empty")}</p>
          ) : (
            <div className="mt-12 grid gap-5 md:grid-cols-2">
              {groups.map(([category, group]) => {
                const Icon = ICONS[category.toLowerCase()] ?? FiTrendingUp
                return (
                  <details key={category} className="group rounded-[1.5rem] bg-white ring-1 ring-brand-ink/10 open:ring-brand-ink/25">
                    <summary className="flex cursor-pointer list-none items-center gap-4 p-5">
                      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-ink text-white"><Icon className="h-5 w-5" /></span>
                      <span className="flex-1">
                        <span className="block font-display text-xl font-bold text-brand-ink">{categoryLabel(category)}</span>
                        <span className="block text-sm text-zinc-500">{t("svc_count", { count: String(group.length) })}</span>
                      </span>
                      <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-cream text-brand-ink transition group-open:rotate-45">+</span>
                    </summary>
                    <ul className="max-h-80 space-y-1 overflow-y-auto border-t border-brand-ink/10 px-5 py-4 text-[0.95rem] text-zinc-700">
                      {group.map((s) => (
                        <li key={s.id} className="py-1">{s.name}</li>
                      ))}
                    </ul>
                  </details>
                )
              })}
            </div>
          )}
          <p className="mt-8 text-zinc-600">
            {t("svc_prices_note")}{" "}
            <Link href={route("register")} className="font-semibold text-brand-orange underline-offset-4 hover:underline">{t("svc_prices_link")}</Link>
          </p>
        </Container>
      </section>
    </MarketingLayout>
  )
}

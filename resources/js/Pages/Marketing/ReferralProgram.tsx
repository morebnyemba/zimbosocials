import MarketingLayout from "@/Layouts/MarketingLayout"
import { Container, CtaBand, PageHero, SectionHeading, mkt } from "@/Components/Marketing/Kit"
import { useTranslation } from "@/lib/i18n"
import { Link } from "@inertiajs/react"
import { FiArrowRight, FiClock, FiDollarSign, FiGift, FiShare2, FiTrendingUp, FiUsers } from "react-icons/fi"
import { FaMedal } from "react-icons/fa"

type Rates = {
  first_deposit_reward: number
  welcome_bonus_percent: number
  order_commission_percent: number
  order_commission_min_total: number
  min_qualifying_deposit: number
  lifetime_months: number
}

const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(2))

export default function ReferralProgramPage({ rates }: { rates: Rates }) {
  const { t } = useTranslation()
  const r = {
    reward: fmt(rates.first_deposit_reward),
    bonus: fmt(rates.welcome_bonus_percent),
    commission: fmt(rates.order_commission_percent),
    min_order: fmt(rates.order_commission_min_total),
    min_deposit: fmt(rates.min_qualifying_deposit),
    months: String(rates.lifetime_months),
  }

  const steps = [
    { icon: FiShare2, title: t("ref_step1_title"), body: t("ref_step1_body") },
    { icon: FiGift, title: t("ref_step2_title"), body: t("ref_step2_body", r) },
    { icon: FiTrendingUp, title: t("ref_step3_title"), body: t("ref_step3_body", r) },
  ]

  const boards = [
    { icon: FiUsers, title: t("ref_board1_title"), body: t("ref_board1_body") },
    { icon: FiTrendingUp, title: t("ref_board2_title"), body: t("ref_board2_body") },
    { icon: FiDollarSign, title: t("ref_board3_title"), body: t("ref_board3_body") },
  ]

  return (
    <MarketingLayout
      title={t("ref_seo_title")}
      description={t("ref_seo_description", r)}
      seoPath="/referral-program"
      keywords={["Zimbo Socials referral program", "refer and earn Zimbabwe", "affiliate rewards Zimbabwe"]}
      structuredData={{ "@context": "https://schema.org", "@type": "WebPage", name: t("ref_seo_title"), url: "https://zimbosocials.co.zw/referral-program", description: t("ref_seo_description", r) }}
    >
      <PageHero
        eyebrow={t("ref_eyebrow")}
        title={t("ref_title")}
        subtitle={t("ref_subtitle")}
        aside={
          <dl className="grid grid-cols-2 gap-3">
            {[
              { v: `$${r.reward}`, l: t("ref_stat_reward") },
              { v: `${r.commission}%`, l: t("ref_stat_commission") },
              { v: `+${r.bonus}%`, l: t("ref_stat_bonus") },
              { v: t("ref_stat_months_value", r), l: t("ref_stat_months") },
            ].map((s, i) => (
              <div key={s.l} className={`rounded-[1.5rem] p-5 ${i === 0 ? "bg-brand-gold text-brand-ink" : "bg-white/10 text-white"}`}>
                <dd className="font-display text-4xl font-extrabold tracking-tight">{s.v}</dd>
                <dt className={`mt-1 text-sm ${i === 0 ? "text-brand-ink/75" : "text-white/65"}`}>{s.l}</dt>
              </div>
            ))}
          </dl>
        }
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href={route("register")} className={mkt.primary}>{t("ref_cta_join")} <FiArrowRight className="h-5 w-5" /></Link>
          <Link href={route("login")} className={mkt.outlineDark}>{t("ref_cta_login")}</Link>
        </div>
      </PageHero>

      <section className="py-20 sm:py-24">
        <Container>
          <SectionHeading eyebrow={t("mk_steps_eyebrow")} title={t("ref_steps_title")} />
          <ol className="mt-12 grid gap-5 md:grid-cols-3">
            {steps.map((s, i) => (
              <li key={s.title} className="rounded-[1.75rem] bg-white p-7 ring-1 ring-brand-ink/10">
                <div className="flex items-center justify-between">
                  <span className="font-display text-5xl font-extrabold text-brand-orange">{String(i + 1).padStart(2, "0")}</span>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-cream text-brand-ink"><s.icon className="h-5 w-5" /></span>
                </div>
                <h3 className="mt-5 font-display text-xl font-bold text-brand-ink">{s.title}</h3>
                <p className="mt-2 leading-relaxed text-zinc-600">{s.body}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 flex items-start gap-3 text-zinc-600">
            <FiClock className="mt-1 h-5 w-5 shrink-0 text-brand-ink/50" /> {t("ref_lifetime_note", r)}
          </p>
        </Container>
      </section>

      <section className="bg-brand-ink py-20 text-white sm:py-24">
        <Container>
          <SectionHeading tone="dark" eyebrow={t("ref_board_eyebrow")} title={t("ref_board_title")} subtitle={t("ref_board_sub")} />
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {boards.map((b) => (
              <div key={b.title} className="rounded-[1.75rem] bg-white/5 p-7 ring-1 ring-white/10">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-brand-gold text-brand-ink"><b.icon className="h-5 w-5" /></span>
                <h3 className="mt-5 font-display text-xl font-bold">{b.title}</h3>
                <p className="mt-2 leading-relaxed text-white/70">{b.body}</p>
              </div>
            ))}
          </div>
          <p className="mt-8 flex items-start gap-3 text-white/70">
            <FaMedal className="mt-1 h-5 w-5 shrink-0 text-brand-gold" /> {t("ref_board_note")}
          </p>
        </Container>
      </section>

      <div className="pt-20">
        <CtaBand title={t("ref_final_title")} body={t("ref_final_body")}>
          <Link href={route("register")} className={mkt.light}>{t("ref_cta_join")} <FiArrowRight className="h-4 w-4" /></Link>
        </CtaBand>
      </div>
    </MarketingLayout>
  )
}

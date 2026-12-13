import { useTranslation } from "@/lib/i18n"
import { cn } from "@/lib/utils"
import type { AdvertQuote } from "@/lib/advertQuote"
import { Link, usePage } from "@inertiajs/react"
import { FaWhatsapp } from "react-icons/fa6"
import { FiArrowRight, FiFilm, FiStar } from "react-icons/fi"

export type AdvertPackage = {
  key: string
  label: string
  days: number
  price: number
  includes_video: boolean
  blurb: string
  image: string | null
  recommended: boolean
  quote: AdvertQuote | null
  quotes: AdvertQuote[]
}

export type ExtraBudgetConfig = { options: number[]; fee_rate: number }

/** Real figures from PublicProofService; a key is absent until it clears its minimum. */
export type ProofFigures = Partial<Record<"orders_delivered" | "campaigns_run" | "people_reached" | "course_students", number>>

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M+` : n >= 10_000 ? `${Math.floor(n / 1000)}k+` : `${n.toLocaleString()}+`

/** Real figures only. Renders nothing until at least one figure clears its minimum. */
export function ProofStrip({ proof, tone = "light", className }: { proof: ProofFigures; tone?: "light" | "dark"; className?: string }) {
  const { t } = useTranslation()
  const items = (
    [
      ["people_reached", t("proof_people_reached")],
      ["campaigns_run", t("proof_campaigns_run")],
      ["orders_delivered", t("proof_orders_delivered")],
      ["course_students", t("proof_course_students")],
    ] as const
  ).filter(([k]) => typeof proof[k] === "number")

  // Nothing real to say yet: say nothing rather than invent a number.
  if (items.length === 0) return null

  return (
    <dl className={cn("flex flex-wrap gap-x-10 gap-y-4", className)}>
      {items.map(([k, label]) => (
        <div key={k}>
          <dd className={cn("font-display text-3xl font-extrabold tracking-tight sm:text-4xl", tone === "dark" ? "text-white" : "text-brand-ink")}>{compact(proof[k] as number)}</dd>
          <dt className={cn("mt-0.5 text-sm", tone === "dark" ? "text-white/60" : "text-zinc-500")}>{label}</dt>
        </div>
      ))}
    </dl>
  )
}

export function PackageCard({ pkg, whatsapp, highlight = false }: { pkg: AdvertPackage; whatsapp?: string; highlight?: boolean }) {
  const { t } = useTranslation()
  const dark = pkg.recommended || highlight

  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-[1.75rem] p-6 sm:p-7",
        dark ? "bg-brand-ink text-white shadow-[0_24px_60px_-24px_rgba(7,42,6,0.8)]" : "bg-white text-brand-ink ring-1 ring-brand-ink/10",
      )}
    >
      {pkg.recommended && (
        <span className="absolute -top-3 right-6 inline-flex items-center gap-1 rounded-full bg-brand-gold px-3 py-1 text-xs font-bold text-brand-ink">
          <FiStar className="h-3 w-3" /> {t("ads_most_popular")}
        </span>
      )}
      <p className={cn("text-sm font-semibold uppercase tracking-[0.12em]", dark ? "text-brand-gold" : "text-brand-orange")}>{t("ads_package_days", { label: pkg.label })}</p>
      <p className="mt-3 flex items-baseline gap-2">
        <span className="font-display text-5xl font-extrabold tracking-tight">${pkg.price.toFixed(0)}</span>
      </p>
      {pkg.quote && (
        <p className={cn("mt-2 text-sm", dark ? "text-white/70" : "text-zinc-600")}>
          {t("adb_card_line", { budget: `$${pkg.quote.total_budget.toFixed(2)}`, per_day: `$${pkg.quote.budget_per_day.toFixed(2)}` })}
        </p>
      )}
      <p className={cn("mt-4 flex-1 text-[0.95rem] leading-relaxed", dark ? "text-white/75" : "text-zinc-600")}>{pkg.blurb}</p>
      {pkg.includes_video && (
        <p className={cn("mt-4 inline-flex items-center gap-2 text-sm font-semibold", dark ? "text-white" : "text-brand-ink")}>
          <span className={cn("flex h-7 w-7 items-center justify-center rounded-full", dark ? "bg-white/10" : "bg-brand-cream")}>
            <FiFilm className="h-3.5 w-3.5" />
          </span>
          {t("ads_includes_video")}
        </p>
      )}

      {/* Web checkout first: it carries the plan, brief and payment proof in
          one go. WhatsApp stays a clear second choice for people who'd
          rather chat. */}
      <div className="mt-6 grid gap-2">
        <Link
          href={route("advertise.index", { package: pkg.key })}
          className={cn(
            "inline-flex items-center justify-center gap-2 rounded-full px-4 py-3 font-semibold transition",
            dark ? "bg-white text-brand-ink hover:bg-brand-cream" : "bg-brand-ink text-white hover:bg-black",
          )}
        >
          {t("ads_book_now")} <FiArrowRight className="h-4 w-4" />
        </Link>
        {whatsapp && (
          <a
            href={whatsappLink(whatsapp, t("wa_prefill_package", { label: pkg.label, price: pkg.price.toFixed(0) }))}
            target="_blank"
            rel="noreferrer"
            className={cn(
              "inline-flex items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition",
              dark ? "border-white/25 text-white hover:border-white/50" : "border-zinc-300 text-brand-ink hover:border-zinc-400",
            )}
          >
            <FaWhatsapp className="h-4 w-4 text-[#25D366]" /> {t("ads_book_whatsapp_alt")}
          </a>
        )}
      </div>
    </div>
  )
}

import { useTranslation } from "@/lib/i18n"
import { cn } from "@/lib/utils"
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
}

/** Real figures from PublicProofService; a key is absent until it clears its minimum. */
export type ProofFigures = Partial<Record<"orders_delivered" | "campaigns_run" | "people_reached" | "course_students", number>>

export function whatsappLink(number: string, text: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(text)}`
}

const compact = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, "")}M+` : n >= 10_000 ? `${Math.floor(n / 1000)}k+` : `${n.toLocaleString()}+`

export function ProofStrip({ proof, className }: { proof: ProofFigures; className?: string }) {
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
    <section className={cn("border-b border-zinc-200 bg-white", className)}>
      <dl className={`mx-auto grid max-w-7xl gap-6 ${items.length > 1 ? "grid-cols-2" : "grid-cols-1"} px-4 py-8 sm:px-6 md:flex md:justify-center md:gap-16 lg:px-8`}>
        {items.map(([k, label]) => (
          <div key={k} className="text-center">
            <dt className="text-sm text-zinc-500">{label}</dt>
            <dd className="text-2xl font-bold text-zinc-900 sm:text-3xl">{compact(proof[k] as number)}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}

export function PackageCard({ pkg, whatsapp, highlight = false }: { pkg: AdvertPackage; whatsapp?: string; highlight?: boolean }) {
  const { t } = useTranslation()
  const signedIn = Boolean((usePage().props as any).auth?.user)
  const perDay = pkg.days > 0 ? pkg.price / pkg.days : pkg.price

  return (
    <div
      className={cn(
        "relative flex h-full flex-col rounded-2xl border bg-white p-6",
        pkg.recommended || highlight ? "border-emerald-600 shadow-lg ring-1 ring-emerald-600" : "border-zinc-200",
      )}
    >
      {pkg.recommended && (
        <span className="absolute -top-3 left-6 inline-flex items-center gap-1 rounded-full bg-emerald-700 px-3 py-1 text-xs font-semibold text-white">
          <FiStar className="h-3 w-3" /> {t("ads_most_popular")}
        </span>
      )}
      <p className="text-sm font-medium text-zinc-500">{t("ads_package_days", { label: pkg.label })}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-4xl font-bold tracking-tight text-zinc-900">${pkg.price.toFixed(0)}</span>
        {pkg.days > 1 && <span className="text-sm text-zinc-500">{t("ads_per_day", { price: perDay.toFixed(2) })}</span>}
      </p>
      <p className="mt-3 flex-1 text-sm leading-relaxed text-zinc-600">{pkg.blurb}</p>
      {pkg.includes_video && (
        <p className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-emerald-800">
          <FiFilm className="h-4 w-4" /> {t("ads_includes_video")}
        </p>
      )}

      <div className="mt-5 grid gap-2">
        {whatsapp && (
          <a
            href={whatsappLink(whatsapp, t("wa_prefill_package", { label: pkg.label, price: pkg.price.toFixed(0) }))}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-[#25D366] px-4 py-3 font-semibold text-white transition hover:brightness-95"
          >
            <FaWhatsapp className="h-5 w-5" /> {t("ads_book_whatsapp")}
          </a>
        )}
        <Link
          href={signedIn ? route("advertise.index") : route("register")}
          className="inline-flex items-center justify-center gap-1 rounded-xl border border-zinc-300 px-4 py-2.5 text-sm font-semibold text-zinc-800 transition hover:border-zinc-400"
        >
          {t("ads_book_online")} <FiArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </div>
  )
}

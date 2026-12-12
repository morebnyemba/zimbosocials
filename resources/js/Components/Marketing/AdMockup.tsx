import { cn } from "@/lib/utils"
import { Globe, MessageCircle, MoreHorizontal, Scissors, Share2, Sun, ThumbsUp, UtensilsCrossed, ShoppingBag, type LucideIcon } from "lucide-react"
import { ReactNode } from "react"

/**
 * Coded previews of the kind of sponsored post we make. They are labelled as
 * examples wherever they appear: the businesses are illustrative, and there
 * are deliberately no like/comment counts, so nothing reads as a fake result.
 */
export type ExampleAd = {
  key: string
  business: string
  place: string
  caption: string
  headline: string
  sub: string
  cta: string
  linkTitle: string
  icon: LucideIcon
  art: string // tailwind gradient classes for the creative
  accent: string // headline chip colour
}

export const EXAMPLE_ADS: ExampleAd[] = [
  {
    key: "salon",
    business: "Rudo's Hair Studio",
    place: "Avondale, Harare",
    caption: "Knotless braids done properly, in under 4 hours. Book this week and get a free wash 💇🏾‍♀️",
    headline: "Braids from $15",
    sub: "This week only",
    cta: "Send message",
    linkTitle: "Chat with us on WhatsApp",
    icon: Scissors,
    art: "from-[#5B1A3A] via-[#9B2C5A] to-[#E0699B]",
    accent: "bg-white text-[#5B1A3A]",
  },
  {
    key: "solar",
    business: "Sunline Solar",
    place: "Bulawayo",
    caption: "Tired of load-shedding? Full home solar systems installed in 2 days. Pay in instalments ☀️",
    headline: "Power all day",
    sub: "5kVA systems · installed in 2 days",
    cta: "Get quote",
    linkTitle: "Free site visit in Bulawayo",
    icon: Sun,
    art: "from-[#0E3A5C] via-[#1C6E8C] to-[#F5B800]",
    accent: "bg-brand-gold text-[#0E3A5C]",
  },
  {
    key: "food",
    business: "Mai Tino's Kitchen",
    place: "Mutare CBD",
    caption: "Sadza, road-runner and covo, like home. Lunch delivered to your office in town 🍗",
    headline: "Lunch combo $4",
    sub: "Delivered in Mutare CBD",
    cta: "Order now",
    linkTitle: "Order on WhatsApp",
    icon: UtensilsCrossed,
    art: "from-[#6B2A06] via-[#B8520F] to-[#F2A33A]",
    accent: "bg-white text-[#6B2A06]",
  },
  {
    key: "boutique",
    business: "Kudzi Boutique",
    place: "Gweru",
    caption: "New stock just landed: dresses, sneakers and bags. Delivery anywhere in Gweru 🛍️",
    headline: "New stock in",
    sub: "Delivery across Gweru",
    cta: "Shop now",
    linkTitle: "See the full catalogue",
    icon: ShoppingBag,
    art: "from-[#072A06] via-[#1E6B2A] to-[#7BC67E]",
    accent: "bg-brand-orange text-white",
  },
]

export function PhoneFrame({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("relative rounded-[2.6rem] bg-zinc-900 p-2.5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.55)] ring-1 ring-white/10", className)}>
      <div className="relative overflow-hidden rounded-[2.1rem] bg-white">
        <div aria-hidden className="absolute left-1/2 top-2 z-10 h-5 w-24 -translate-x-1/2 rounded-full bg-zinc-900" />
        <div className="flex items-center justify-between px-6 pb-1 pt-2.5 text-[11px] font-semibold text-zinc-900">
          <span>9:41</span>
          <span className="flex items-center gap-1">
            <span className="h-2 w-3 rounded-sm bg-zinc-900" />
            <span className="h-2 w-4 rounded-sm border border-zinc-900" />
          </span>
        </div>
        {children}
      </div>
    </div>
  )
}

/** One sponsored post as it appears in the Facebook feed. */
export function SponsoredPost({ ad, label, compact = false }: { ad: ExampleAd; label?: string; compact?: boolean }) {
  const Icon = ad.icon
  return (
    <article className="bg-white text-left text-zinc-900" aria-label={label ? `${label}: ${ad.business}` : ad.business}>
      <header className="flex items-center gap-2.5 px-3 pb-2 pt-3">
        <span className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br text-sm font-bold text-white", ad.art)}>
          {ad.business[0]}
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-semibold">{ad.business}</p>
          <p className="flex items-center gap-1 text-[11px] text-zinc-500">
            Sponsored · <Globe className="h-2.5 w-2.5" />
          </p>
        </div>
        <MoreHorizontal className="h-4 w-4 text-zinc-400" />
      </header>
      {!compact && <p className="px-3 pb-2.5 text-[13px] leading-snug">{ad.caption}</p>}

      <div className={cn("relative flex aspect-square flex-col justify-between overflow-hidden bg-gradient-to-br p-4 text-white", ad.art)}>
        <Icon aria-hidden className="absolute -bottom-6 -right-6 h-40 w-40 text-white/15" strokeWidth={1.25} />
        <span className="w-fit rounded-full bg-black/25 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider backdrop-blur">{ad.place}</span>
        <div>
          <p className="font-display text-[1.9rem] font-extrabold leading-[0.95] tracking-tight drop-shadow-sm">{ad.headline}</p>
          <span className={cn("mt-2 inline-block rounded-md px-2 py-1 text-[11px] font-bold", ad.accent)}>{ad.sub}</span>
        </div>
      </div>

      <div className="flex items-center gap-3 bg-zinc-100 px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <p className="text-[10px] uppercase text-zinc-500">wa.me</p>
          <p className="truncate text-[13px] font-semibold">{ad.linkTitle}</p>
        </div>
        <span className="shrink-0 rounded-md bg-zinc-300/70 px-3 py-1.5 text-[12px] font-semibold">{ad.cta}</span>
      </div>

      <footer className="grid grid-cols-3 border-t border-zinc-100 px-2 py-1.5 text-[12px] font-medium text-zinc-500">
        <span className="flex items-center justify-center gap-1.5 py-1"><ThumbsUp className="h-3.5 w-3.5" /> Like</span>
        <span className="flex items-center justify-center gap-1.5 py-1"><MessageCircle className="h-3.5 w-3.5" /> Comment</span>
        <span className="flex items-center justify-center gap-1.5 py-1"><Share2 className="h-3.5 w-3.5" /> Share</span>
      </footer>
    </article>
  )
}

/** Small "Example advert" tag so a mockup is never mistaken for a client's ad. */
export function ExampleTag({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-white/90 px-3 py-1 text-xs font-semibold text-brand-ink shadow-sm ring-1 ring-black/5", className)}>
      <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-brand-orange" />
      {children}
    </span>
  )
}

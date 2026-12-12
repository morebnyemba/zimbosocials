import { cn } from "@/lib/utils"
import { ReactNode } from "react"

/**
 * Public-site building blocks. Bold, local, phone-first: a display face for
 * headings, deep green "ink" for dark sections, warm cream for light ones and
 * the flag's gold/red as small accents only.
 */

export const mkt = {
  primary:
    "inline-flex items-center justify-center gap-2 rounded-full bg-brand-orange px-6 py-3.5 text-base font-semibold text-white shadow-[0_8px_24px_-8px_rgba(220,113,18,0.7)] transition hover:bg-[#c56410] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange",
  light:
    "inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3.5 text-base font-semibold text-brand-ink transition hover:bg-brand-cream",
  outline:
    "inline-flex items-center justify-center gap-2 rounded-full border-2 border-brand-ink/15 bg-white px-6 py-3 text-base font-semibold text-brand-ink transition hover:border-brand-ink/40",
  outlineDark:
    "inline-flex items-center justify-center gap-2 rounded-full border-2 border-white/25 px-6 py-3 text-base font-semibold text-white transition hover:border-white/60 hover:bg-white/5",
  whatsapp:
    "inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-6 py-3.5 text-base font-semibold text-white transition hover:brightness-95",
}

export function Container({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("mx-auto w-full max-w-7xl px-5 sm:px-6 lg:px-8", className)}>{children}</div>
}

/** Thin green / gold / red / black band — a nod to the flag, never a background. */
export function FlagStripe({ className }: { className?: string }) {
  return (
    <div aria-hidden className={cn("flex h-1.5 w-full", className)}>
      <span className="flex-[3] bg-[#319B42]" />
      <span className="flex-1 bg-brand-gold" />
      <span className="flex-1 bg-brand-red" />
      <span className="flex-1 bg-black" />
    </div>
  )
}

export function Eyebrow({ children, tone = "light", className }: { children: ReactNode; tone?: "light" | "dark"; className?: string }) {
  return (
    <p
      className={cn(
        "inline-flex items-center gap-2 text-sm font-semibold uppercase tracking-[0.14em]",
        tone === "dark" ? "text-brand-gold" : "text-brand-orange",
        className,
      )}
    >
      <span aria-hidden className={cn("h-px w-6", tone === "dark" ? "bg-brand-gold" : "bg-brand-orange")} />
      {children}
    </p>
  )
}

export function SectionHeading({
  eyebrow,
  title,
  subtitle,
  align = "left",
  tone = "light",
  action,
}: {
  eyebrow?: ReactNode
  title: ReactNode
  subtitle?: ReactNode
  align?: "left" | "center"
  tone?: "light" | "dark"
  action?: ReactNode
}) {
  return (
    <div className={cn("flex flex-col gap-4", align === "center" ? "items-center text-center" : "md:flex-row md:items-end md:justify-between")}>
      <div className={cn("max-w-2xl", align === "center" && "mx-auto")}>
        {eyebrow && <Eyebrow tone={tone}>{eyebrow}</Eyebrow>}
        <h2 className={cn("mt-3 font-display text-3xl font-bold leading-[1.05] tracking-tight sm:text-4xl lg:text-5xl", tone === "dark" ? "text-white" : "text-brand-ink")}>{title}</h2>
        {subtitle && <p className={cn("mt-4 text-lg leading-relaxed", tone === "dark" ? "text-white/70" : "text-zinc-600")}>{subtitle}</p>}
      </div>
      {action}
    </div>
  )
}

/** Dark hero used by every secondary public page so the site reads as one. */
export function PageHero({ eyebrow, title, subtitle, children, aside }: { eyebrow?: ReactNode; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-brand-ink text-white">
      <HeroGlow />
      <Container className={cn("relative py-14 sm:py-20", aside && "grid items-center gap-10 lg:grid-cols-[1.2fr_0.8fr]")}>
        <div>
          {eyebrow && <Eyebrow tone="dark">{eyebrow}</Eyebrow>}
          <h1 className="mt-4 max-w-3xl font-display text-4xl font-extrabold leading-[1.02] tracking-tight sm:text-5xl lg:text-6xl">{title}</h1>
          {subtitle && <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">{subtitle}</p>}
          {children && <div className="mt-8">{children}</div>}
        </div>
        {aside}
      </Container>
    </section>
  )
}

export function HeroGlow() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0">
      <div className="absolute -right-40 -top-40 h-[32rem] w-[32rem] rounded-full bg-[#319B42]/30 blur-3xl" />
      <div className="absolute -bottom-48 left-1/4 h-[28rem] w-[28rem] rounded-full bg-brand-orange/20 blur-3xl" />
      <div
        className="absolute inset-0 opacity-[0.07]"
        style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "22px 22px" }}
      />
    </div>
  )
}

/** Native <details> FAQ: readable without JavaScript and good for search. */
export function FaqList({ items, className }: { items: { q: string; a: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("divide-y divide-brand-ink/10 border-y border-brand-ink/10", className)}>
      {items.map((f, i) => (
        <details key={i} className="group py-5" open={i === 0}>
          <summary className="flex cursor-pointer list-none items-start justify-between gap-6 text-lg font-semibold text-brand-ink">
            {f.q}
            <span aria-hidden className="mt-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-ink/5 text-brand-ink transition group-open:rotate-45 group-open:bg-brand-orange group-open:text-white">
              +
            </span>
          </summary>
          <div className="mt-3 max-w-2xl leading-relaxed text-zinc-600">{f.a}</div>
        </details>
      ))}
    </div>
  )
}

/** Closing call to action band in brand orange. */
export function CtaBand({ title, body, children }: { title: ReactNode; body?: ReactNode; children: ReactNode }) {
  return (
    <section className="px-5 pb-6 sm:px-6 lg:px-8">
      <div className="relative mx-auto max-w-7xl overflow-hidden rounded-[2rem] bg-brand-orange px-6 py-12 text-white sm:px-12 sm:py-16">
        <div aria-hidden className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10" />
        <div aria-hidden className="absolute -bottom-32 right-32 h-72 w-72 rounded-full bg-brand-ink/15" />
        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h2 className="font-display text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">{title}</h2>
            {body && <p className="mt-3 text-lg text-white/85">{body}</p>}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row lg:shrink-0">{children}</div>
        </div>
      </div>
    </section>
  )
}

/** Long-form text page body (legal pages): readable measure, numbered sections. */
export function Prose({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        "max-w-3xl text-[1.0625rem] leading-relaxed text-zinc-700 [&_a]:font-medium [&_a]:text-brand-orange [&_a]:underline-offset-2 hover:[&_a]:underline [&_h2]:mt-12 [&_h2]:font-display [&_h2]:text-2xl [&_h2]:font-bold [&_h2]:text-brand-ink [&_li]:mt-2 [&_p]:mt-4 [&_strong]:text-brand-ink [&_ul]:mt-4 [&_ul]:list-disc [&_ul]:pl-5",
        className,
      )}
    >
      {children}
    </div>
  )
}

/** Scrolling band of towns we can target: says "local" without inventing proof. */
export const TOWNS = ["Harare", "Bulawayo", "Chitungwiza", "Mutare", "Gweru", "Epworth", "Kwekwe", "Kadoma", "Masvingo", "Chinhoyi", "Marondera", "Norton", "Bindura", "Victoria Falls", "Hwange", "Beitbridge", "Rusape", "Chegutu"]

export function TownsTicker({ label }: { label: string }) {
  const row = TOWNS.map((town) => (
    <span key={town} className="flex items-center gap-6 whitespace-nowrap font-display text-2xl font-bold sm:text-3xl">
      {town} <span aria-hidden className="h-2 w-2 rounded-full bg-brand-ink/30" />
    </span>
  ))
  return (
    <section aria-label={label} className="overflow-hidden border-y border-brand-ink/10 bg-brand-gold py-5 text-brand-ink">
      <div className="flex items-center gap-6">
        <p className="relative z-10 hidden shrink-0 bg-brand-gold pl-8 pr-4 text-sm font-semibold uppercase tracking-[0.14em] md:block">{label}</p>
        <div className="flex min-w-0 flex-1 overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
          <div className="flex shrink-0 animate-marquee gap-6 pr-6 motion-reduce:animate-none">{row}</div>
          <div aria-hidden className="flex shrink-0 animate-marquee gap-6 pr-6 motion-reduce:animate-none">{row}</div>
        </div>
      </div>
    </section>
  )
}

/** Legal / policy page body: contents list on the left, numbered sections on the right. */
export function LegalDoc({ sections, note }: { sections: { title: string; body: ReactNode }[]; note?: ReactNode }) {
  const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")
  return (
    <section className="py-16 sm:py-20">
      <Container className="grid gap-12 lg:grid-cols-[16rem_1fr]">
        <nav aria-label="Contents" className="lg:sticky lg:top-24 lg:self-start">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-brand-orange">Contents</p>
          <ol className="mt-4 space-y-2 text-[0.95rem]">
            {sections.map((s, i) => (
              <li key={s.title}>
                <a href={`#${slug(s.title)}`} className="flex gap-3 text-brand-ink/70 hover:text-brand-ink">
                  <span className="w-5 shrink-0 font-display font-bold text-brand-ink/40">{i + 1}</span>
                  {s.title}
                </a>
              </li>
            ))}
          </ol>
        </nav>
        <div className="max-w-3xl">
          {sections.map((s, i) => (
            <article key={s.title} id={slug(s.title)} className="scroll-mt-24 border-t border-brand-ink/10 py-8 first:border-t-0 first:pt-0">
              <h2 className="flex items-baseline gap-4 font-display text-2xl font-bold text-brand-ink">
                <span className="text-brand-orange">{String(i + 1).padStart(2, "0")}</span>
                {s.title}
              </h2>
              <div className="mt-3 text-[1.0625rem] leading-relaxed text-zinc-700">{s.body}</div>
            </article>
          ))}
          {note && <p className="mt-6 rounded-2xl bg-white p-5 text-sm text-zinc-600 ring-1 ring-brand-ink/10">{note}</p>}
        </div>
      </Container>
    </section>
  )
}

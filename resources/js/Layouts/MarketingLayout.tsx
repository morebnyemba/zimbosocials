import SeoHead from "@/Components/SeoHead"
import WhatsAppFloatingButton from "@/Components/WhatsAppFloatingButton"
import { FlagStripe } from "@/Components/Marketing/Kit"
import { cn } from "@/lib/utils"
import { Link, router, usePage } from "@inertiajs/react"
import { FiArrowRight, FiMenu, FiX } from "react-icons/fi"
import { FaGlobe, FaChevronDown } from "react-icons/fa"
import { FaWhatsapp } from "react-icons/fa6"
import { PropsWithChildren, useState, useRef, useEffect } from "react"
import { useTranslation } from "@/lib/i18n"
import { AnimatePresence, motion } from "framer-motion"

type MarketingLayoutProps = PropsWithChildren<{
  title?: string
  description?: string
  keywords?: string[]
  seoPath?: string
  noindex?: boolean
  seoImage?: string
  seoType?: "website" | "article"
  structuredData?: Record<string, unknown> | Array<Record<string, unknown>>
  canAuth?: boolean
}>

function LangSwitcher() {
  const { locale, t } = useTranslation()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)
  const current = locale ?? 'sn'

  const langs = [
    { code: 'sn', short: 'SN', label: t('shona') },
    { code: 'nd', short: 'ND', label: t('ndebele') },
    { code: 'en', short: 'EN', label: t('english') },
  ]

  const currentLang = langs.find((l) => l.code === current) ?? langs[0]

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', handler)
    return () => document.removeEventListener('mousedown', handler)
  }, [])

  const switchLang = (code: string) => {
    setOpen(false)
    router.post(route('locale.switch'), { locale: code }, { preserveScroll: true })
  }

  return (
    <div ref={ref} className="relative">
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 rounded-full border border-brand-ink/15 bg-white/70 px-3 py-2 text-xs hover:border-brand-ink/30"
        aria-label="Switch language"
      >
        <FaGlobe className="text-xs text-brand-ink/50" />
        <span className="text-xs font-semibold text-brand-ink">{currentLang.short}</span>
        <FaChevronDown className={`text-[9px] text-brand-ink/50 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.12 }}
            className="absolute right-0 top-full mt-2 z-50 min-w-[140px] rounded-xl border border-brand-ink/10 bg-white p-1 text-brand-ink shadow-lg"
          >
            {langs.map((lang) => (
              <button
                key={lang.code}
                onClick={() => switchLang(lang.code)}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm hover:bg-brand-cream ${lang.code === current ? 'font-semibold text-brand-ink' : 'text-brand-ink/70'}`}
              >
                <span className="w-6 text-xs font-semibold text-brand-ink/40">{lang.short}</span>
                {lang.label}
              </button>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export default function MarketingLayout({
  children,
  title = "Zimbo Socials",
  description = "Zimbo Socials helps creators, businesses, and marketers in Zimbabwe grow social media reach with transparent pricing, fast delivery, and responsive support.",
  keywords = ["Facebook adverts Zimbabwe", "Instagram adverts Zimbabwe", "sponsored ads Zimbabwe", "digital marketing Zimbabwe", "social media marketing courses"],
  seoPath,
  noindex = false,
  seoImage,
  seoType = "website",
  structuredData,
  canAuth = true,
}: MarketingLayoutProps) {
  const [mobileOpen, setMobileOpen] = useState(false)
  const [legalOpen, setLegalOpen] = useState(false)
  const legalDropdownRef = useRef<HTMLDivElement>(null)
  const { t } = useTranslation()
  const pageProps = usePage().props as any
  const signedIn = Boolean(pageProps.auth?.user)
  const whatsappNumber: string = pageProps.contact?.whatsapp ?? ''

  useEffect(() => {
    const onPointerDown = (event: MouseEvent) => {
      if (legalDropdownRef.current && !legalDropdownRef.current.contains(event.target as Node)) {
        setLegalOpen(false)
      }
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setLegalOpen(false)
      }
    }

    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)

    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  const baseStructuredData: Array<Record<string, unknown>> = [
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: "Zimbo Socials",
      url: "https://zimbosocials.co.zw",
      logo: "https://zimbosocials.co.zw/images/zimbosocials.png",
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer support",
        email: "support@zimsocials.co.zw",
        availableLanguage: ["en", "sn", "nd"],
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "WebSite",
      name: "Zimbo Socials",
      url: "https://zimbosocials.co.zw",
      inLanguage: ["en-ZW", "sn-ZW", "nd-ZW"],
    },
  ]

  const mergedStructuredData = [
    ...baseStructuredData,
    ...(Array.isArray(structuredData)
      ? structuredData
      : structuredData
        ? [structuredData]
        : []),
  ]

  // What we sell leads the nav: adverts first, then courses, then the
  // growth-services catalogue. Everything else lives under "More".
  const primaryLinks = [
    { href: route("marketing.advertising"), name: "marketing.advertising", label: t('nav_advertising') },
    { href: route("courses.index"), name: "courses.*", label: t('courses_title') },
    { href: route("marketing.services"), name: "marketing.services", label: t('services') },
    { href: route("marketing.contact"), name: "marketing.contact", label: t('contact') },
  ]

  const secondaryLinks = [
    { href: route("marketing.about"), name: "marketing.about", label: t('about') },
    { href: route("marketing.help"), name: "marketing.help", label: t('help') },
    { href: route("marketing.referral-program"), name: "marketing.referral-program", label: t('referral_program') },
    { href: route("marketing.privacy"), name: "marketing.privacy", label: t('privacy') },
    { href: route("marketing.terms"), name: "marketing.terms", label: t('terms') },
  ]
  const secondaryActive = secondaryLinks.some((l) => route().current(l.name))

  // Lock page scroll while the full-screen mobile menu is open.
  useEffect(() => {
    document.body.style.overflow = mobileOpen ? "hidden" : ""
    return () => { document.body.style.overflow = "" }
  }, [mobileOpen])

  return (
    <>
      <SeoHead
        title={title}
        description={description}
        keywords={keywords}
        urlPath={seoPath}
        image={seoImage}
        type={seoType}
        noindex={noindex}
        structuredData={mergedStructuredData}
      />

      <div className="min-h-screen bg-brand-cream font-sans text-brand-ink">
        <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-full focus:bg-white focus:px-4 focus:py-2 focus:font-semibold">
          {t('skip_to_content')}
        </a>
        <header className="sticky top-0 z-50 border-b border-brand-ink/10 bg-brand-cream/90 backdrop-blur-md">
          <div className="mx-auto flex h-16 w-full max-w-7xl items-center justify-between gap-6 px-5 sm:px-6 lg:px-8">
            <Link href="/" className="inline-flex shrink-0 items-center" aria-label="Zimbo Socials Home">
              <img src="/images/zimbosocials.png" alt="Zimbo Socials" className="h-8 w-auto sm:h-9" />
            </Link>

            <nav aria-label="Main" className="hidden items-center gap-1 lg:flex">
              {primaryLinks.map((link) => {
                const active = route().current(link.name)
                return (
                  <Link
                    key={link.name}
                    href={link.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative rounded-full px-4 py-2 text-[0.95rem] font-medium transition",
                      active ? "text-brand-ink" : "text-brand-ink/70 hover:text-brand-ink",
                    )}
                  >
                    {link.label}
                    {active && <span aria-hidden className="absolute inset-x-4 -bottom-0.5 h-0.5 rounded-full bg-brand-orange" />}
                  </Link>
                )
              })}
              <div ref={legalDropdownRef} className="relative">
                <button
                  type="button"
                  onClick={() => setLegalOpen((prev) => !prev)}
                  aria-expanded={legalOpen}
                  aria-haspopup="menu"
                  className={cn(
                    "inline-flex items-center gap-1 rounded-full px-4 py-2 text-[0.95rem] font-medium transition",
                    secondaryActive || legalOpen ? "text-brand-ink" : "text-brand-ink/70 hover:text-brand-ink",
                  )}
                >
                  {t('nav_more')}
                  <FaChevronDown className={cn("h-3 w-3 opacity-60 transition-transform", legalOpen && "rotate-180")} />
                </button>
                {legalOpen && (
                  <div role="menu" className="absolute right-0 top-full z-[70] mt-2 min-w-[220px] rounded-2xl bg-white p-2 shadow-xl ring-1 ring-brand-ink/10">
                    {secondaryLinks.map((link) => (
                      <Link
                        key={link.name}
                        href={link.href}
                        role="menuitem"
                        onClick={() => setLegalOpen(false)}
                        className={cn(
                          "block rounded-xl px-3 py-2.5 text-sm font-medium transition",
                          route().current(link.name) ? "bg-brand-cream text-brand-ink" : "text-brand-ink/75 hover:bg-brand-cream hover:text-brand-ink",
                        )}
                      >
                        {link.label}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </nav>

            <div className="flex items-center gap-2">
              <div className="hidden sm:block"><LangSwitcher /></div>
              {canAuth && signedIn && (
                <Link href={route("dashboard")} className="hidden items-center gap-2 rounded-full bg-brand-ink px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-brand-green lg:inline-flex">
                  {t('dashboard')} <FiArrowRight className="h-4 w-4" />
                </Link>
              )}
              {canAuth && !signedIn && (
                <>
                  <Link href={route("login")} className="hidden rounded-full px-4 py-2.5 text-sm font-semibold text-brand-ink/80 transition hover:text-brand-ink lg:inline-flex">
                    {t('login')}
                  </Link>
                  <Link href={route("register")} className="hidden items-center gap-2 rounded-full bg-brand-orange px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#c56410] sm:inline-flex">
                    {t('get_started')} <FiArrowRight className="h-4 w-4" />
                  </Link>
                </>
              )}
              <button
                onClick={() => setMobileOpen((prev) => !prev)}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-brand-ink text-white lg:hidden"
                aria-label={mobileOpen ? t('close') : t('menu')}
                aria-expanded={mobileOpen}
              >
                {mobileOpen ? <FiX className="h-5 w-5" /> : <FiMenu className="h-5 w-5" />}
              </button>
            </div>
          </div>

          {/* Full-screen mobile menu: big tap targets, actions pinned at the bottom. */}
          {mobileOpen && (
            <div className="fixed inset-x-0 bottom-0 top-16 z-40 flex flex-col overflow-y-auto bg-brand-ink text-white lg:hidden">
              <nav aria-label="Mobile" className="flex-1 px-5 py-6">
                {primaryLinks.map((link) => (
                  <Link
                    key={link.name}
                    href={link.href}
                    onClick={() => setMobileOpen(false)}
                    className={cn("flex items-center justify-between border-b border-white/10 py-4 font-display text-3xl font-bold", route().current(link.name) ? "text-brand-gold" : "text-white")}
                  >
                    {link.label} <FiArrowRight className="h-5 w-5 opacity-50" />
                  </Link>
                ))}
                <div className="mt-6 grid grid-cols-2 gap-x-4 gap-y-3">
                  {secondaryLinks.map((link) => (
                    <Link key={link.name} href={link.href} onClick={() => setMobileOpen(false)} className="text-base text-white/70 hover:text-white">
                      {link.label}
                    </Link>
                  ))}
                </div>
                <div className="mt-6 [&_button]:border-white/20 [&_button]:bg-white/10 [&_span]:text-white">
                  <LangSwitcher />
                </div>
              </nav>
              <div className="grid gap-3 border-t border-white/10 p-5">
                {canAuth && signedIn ? (
                  <Link href={route("dashboard")} onClick={() => setMobileOpen(false)} className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-5 py-3.5 font-semibold text-brand-ink">
                    {t('dashboard')} <FiArrowRight className="h-4 w-4" />
                  </Link>
                ) : canAuth ? (
                  <>
                    <Link href={route("register")} onClick={() => setMobileOpen(false)} className="inline-flex items-center justify-center gap-2 rounded-full bg-brand-orange px-5 py-3.5 font-semibold text-white">
                      {t('get_started')} <FiArrowRight className="h-4 w-4" />
                    </Link>
                    <Link href={route("login")} onClick={() => setMobileOpen(false)} className="inline-flex items-center justify-center rounded-full border-2 border-white/25 px-5 py-3 font-semibold text-white">
                      {t('login')}
                    </Link>
                  </>
                ) : null}
                {whatsappNumber && (
                  <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full bg-[#25D366] px-5 py-3.5 font-semibold text-white">
                    <FaWhatsapp className="h-5 w-5" /> {t('chat_on_whatsapp')}
                  </a>
                )}
              </div>
            </div>
          )}
        </header>

        <main id="main">{children}</main>

        <WhatsAppFloatingButton mode={signedIn ? "support" : "sales"} />

        <footer className="mt-20 bg-brand-ink text-white">
          <FlagStripe />
          <div className="mx-auto w-full max-w-7xl px-5 pb-10 pt-14 sm:px-6 lg:px-8">
            <div className="grid gap-12 lg:grid-cols-[1.3fr_2fr]">
              <div>
                <img src="/images/zimbosocials_mask.png" alt="Zimbo Socials" className="h-9 w-auto invert mix-blend-screen" />
                <p className="mt-6 max-w-sm font-display text-3xl font-bold leading-tight">{t('footer_slogan')}</p>
                <p className="mt-3 max-w-sm text-white/65">{t('footer_tagline')}</p>
                {whatsappNumber && (
                  <a href={`https://wa.me/${whatsappNumber}`} target="_blank" rel="noreferrer" className="mt-6 inline-flex items-center gap-2 rounded-full bg-[#25D366] px-5 py-3 text-sm font-semibold text-white transition hover:brightness-95">
                    <FaWhatsapp className="h-4 w-4" /> {t('chat_on_whatsapp')}
                  </a>
                )}
              </div>

              <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
                {[
                  { title: t('footer_what_we_do'), links: [
                    [route("marketing.advertising"), t('nav_advertising')],
                    [route("courses.index"), t('courses_title')],
                    [route("marketing.services"), t('browse_services')],
                    [route("marketing.referral-program"), t('referral_program')],
                  ] },
                  { title: t('footer_company'), links: [
                    [route("marketing.about"), t('about')],
                    [route("marketing.contact"), t('contact')],
                    [route("marketing.help"), t('help_center')],
                  ] },
                  { title: t('legal'), links: [
                    [route("marketing.privacy"), t('privacy')],
                    [route("marketing.terms"), t('terms')],
                  ] },
                ].map((col) => (
                  <div key={col.title}>
                    <h3 className="text-sm font-semibold uppercase tracking-[0.12em] text-brand-gold">{col.title}</h3>
                    <ul className="mt-4 space-y-3">
                      {col.links.map(([href, label]) => (
                        <li key={href}><Link href={href} className="text-white/75 transition hover:text-white">{label}</Link></li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </div>

            <div className="mt-14 flex flex-col gap-4 border-t border-white/10 pt-6 text-sm text-white/55 sm:flex-row sm:items-center sm:justify-between">
              <p>© {new Date().getFullYear()} Zimbo Socials · {t('footer_made_in')}</p>
              <div className="flex flex-wrap items-center gap-2">
                <span>{t('footer_payments')}</span>
                {['EcoCash', 'InnBucks', 'Visa / Mastercard'].map((m) => (
                  <span key={m} className="rounded-full border border-white/15 px-2.5 py-1 text-xs font-semibold text-white/80">{m}</span>
                ))}
              </div>
            </div>
          </div>
        </footer>
      </div>
    </>
  )
}

import AuthLayout, { authButton, authInput, Field, PasswordInput } from '@/Layouts/AuthLayout'
import { useTranslation } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { PageProps } from '@/types'
import { Link, useForm, usePage } from '@inertiajs/react'
import type { FormEventHandler, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { FiArrowLeft, FiArrowRight, FiBriefcase, FiCheckCircle, FiGift, FiLoader, FiUser, FiUsers, FiXCircle } from 'react-icons/fi'

type UsernameStatus = 'idle' | 'checking' | 'available' | 'taken' | 'invalid'
type AccountPath = 'marketer' | 'individual' | 'business'
type RegisterPageProps = { referralCode?: string | null; referrerName?: string | null; locale?: string }

const PATH_ICONS: Record<AccountPath, ReactNode> = {
    business: <FiBriefcase className="h-5 w-5" />,
    individual: <FiUser className="h-5 w-5" />,
    marketer: <FiUsers className="h-5 w-5" />,
}

// Business first: advertising is what most people sign up for.
const PATH_ORDER: AccountPath[] = ['business', 'individual', 'marketer']

const LOCALES = [
    { value: 'sn', label: 'Shona' },
    { value: 'nd', label: 'isiNdebele' },
    { value: 'en', label: 'English' },
]

export default function Register() {
    const { t } = useTranslation()
    const { referralCode, referrerName, locale } = usePage<PageProps<RegisterPageProps>>().props
    const [step, setStep] = useState<1 | 2>(1)
    const [path, setPath] = useState<AccountPath | null>(null)
    const [show, setShow] = useState(false)
    const [showReferral, setShowReferral] = useState(false)

    const { data, setData, post, processing, errors, reset, transform } = useForm({
        name: '',
        username: '',
        email: '',
        whatsapp_number: '',
        password: '',
        password_confirmation: '',
        role: 'user',
        account_type: '',
        company_name: '',
        // Default to the language they are already reading the site in.
        locale: ['sn', 'nd', 'en'].includes(locale ?? '') ? (locale as string) : 'sn',
        referral_code: referralCode ?? '',
    })

    // Debounced real-time username availability check.
    const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>('idle')
    const [usernameSuggestion, setUsernameSuggestion] = useState<string | null>(null)
    const debounceRef = useRef<number | null>(null)

    useEffect(() => {
        const value = data.username.trim().toLowerCase()
        setUsernameSuggestion(null)
        if (debounceRef.current) window.clearTimeout(debounceRef.current)

        if (value.length < 3) {
            setUsernameStatus(value.length === 0 ? 'idle' : 'invalid')
            return
        }
        if (!/^[a-z][a-z0-9_]*$/.test(value)) {
            setUsernameStatus('invalid')
            return
        }

        setUsernameStatus('checking')
        debounceRef.current = window.setTimeout(async () => {
            try {
                const res = await fetch(`${route('username.check')}?username=${encodeURIComponent(value)}`, { headers: { Accept: 'application/json' } })
                const json = await res.json()
                if (json.available) {
                    setUsernameStatus('available')
                } else {
                    setUsernameStatus(json.reason === 'taken' ? 'taken' : 'invalid')
                    setUsernameSuggestion(json.suggestion ?? null)
                }
            } catch {
                setUsernameStatus('idle')
            }
        }, 450)

        return () => { if (debounceRef.current) window.clearTimeout(debounceRef.current) }
    }, [data.username])

    const choosePath = (p: AccountPath) => {
        setPath(p)
        setData((prev) => ({ ...prev, account_type: p, role: p === 'marketer' ? 'marketer' : 'user' }))
        setStep(2)
        window.scrollTo({ top: 0 })
    }

    const submit: FormEventHandler = (e) => {
        e.preventDefault()
        // One password field with a show toggle instead of a confirm box; the
        // backend's "confirmed" rule is satisfied by mirroring it here.
        transform((d) => ({ ...d, password_confirmation: d.password }))
        post(route('register'), { onFinish: () => reset('password', 'password_confirmation') })
    }

    const usernameBlocked = usernameStatus === 'taken' || usernameStatus === 'invalid' || usernameStatus === 'checking'
    const signIn = (
        <p className="mt-8 border-t border-brand-ink/10 pt-6 text-center text-zinc-600">
            {t('auth_have_account')}{' '}
            <Link href={route('login')} className="font-semibold text-brand-ink underline decoration-brand-orange decoration-2 underline-offset-4 hover:text-brand-orange">
                {t('auth_login_cta')}
            </Link>
        </p>
    )

    if (step === 1 || !path) {
        return (
            <AuthLayout title={t('auth_register_title')} heading={t('auth_path_heading')} subtitle={t('auth_path_sub')}>
                {referrerName && (
                    <p className="mb-5 flex items-center gap-2 rounded-2xl bg-brand-gold/20 px-4 py-3 text-sm text-brand-ink">
                        <FiGift className="h-4 w-4 shrink-0" /> {t('auth_referred_by', { name: referrerName })}
                    </p>
                )}
                <div className="space-y-3">
                    {PATH_ORDER.map((p, i) => (
                        <button key={p} type="button" onClick={() => choosePath(p)}
                            className={cn('group flex w-full items-center gap-4 rounded-[1.5rem] p-5 text-left transition focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange',
                                i === 0 ? 'bg-brand-ink text-white hover:bg-black' : 'bg-white text-brand-ink ring-1 ring-brand-ink/10 hover:ring-brand-ink/30')}>
                            <span className={cn('flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl', i === 0 ? 'bg-brand-gold text-brand-ink' : 'bg-brand-cream')}>
                                {PATH_ICONS[p]}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="flex flex-wrap items-center gap-2">
                                    <span className="font-display text-lg font-bold">{t(`auth_path_${p}`)}</span>
                                    {i === 0 && <span className="rounded-full bg-brand-orange px-2 py-0.5 text-[0.7rem] font-semibold uppercase tracking-wide text-white">{t('auth_path_popular')}</span>}
                                </span>
                                <span className={cn('mt-0.5 block text-sm leading-snug', i === 0 ? 'text-white/70' : 'text-zinc-600')}>{t(`auth_path_${p}_body`)}</span>
                            </span>
                            <FiArrowRight className={cn('h-5 w-5 shrink-0 transition group-hover:translate-x-1', i === 0 ? 'text-brand-gold' : 'text-brand-orange')} />
                        </button>
                    ))}
                </div>
                {signIn}
            </AuthLayout>
        )
    }

    return (
        <AuthLayout
            title={t('auth_register_title')}
            wide
            heading={t(`auth_form_heading_${path}`)}
            subtitle={t('auth_form_sub')}
            top={
                <button type="button" onClick={() => setStep(1)} className="mb-6 inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-sm font-medium text-zinc-600 ring-1 ring-brand-ink/10 hover:text-brand-ink">
                    <FiArrowLeft className="h-4 w-4" /> {t(`auth_path_${path}`)} · {t('auth_change')}
                </button>
            }
        >
            <form onSubmit={submit} className="space-y-5">
                {path === 'business' && (
                    <Field id="company_name" label={t('auth_company')} error={errors.company_name}>
                        <input id="company_name" name="company_name" value={data.company_name} autoComplete="organization"
                            onChange={(e) => setData('company_name', e.target.value)} className={authInput} placeholder={t('auth_company_ph')} />
                    </Field>
                )}

                <div className="grid gap-5 sm:grid-cols-2">
                    <Field id="name" label={path === 'business' ? t('auth_contact_name') : t('auth_full_name')} error={errors.name}>
                        <input id="name" name="name" value={data.name} autoComplete="name" autoFocus required
                            onChange={(e) => setData('name', e.target.value)} className={authInput} />
                    </Field>
                    <Field id="email" label={t('auth_email')} error={errors.email}>
                        <input id="email" name="email" type="email" value={data.email} autoComplete="email" required inputMode="email"
                            onChange={(e) => setData('email', e.target.value)} className={authInput} />
                    </Field>
                </div>

                <Field id="whatsapp_number" label={t('auth_whatsapp')} hint={t('auth_whatsapp_hint')} error={errors.whatsapp_number}>
                    <input id="whatsapp_number" name="whatsapp_number" type="tel" inputMode="tel" autoComplete="tel" required
                        value={data.whatsapp_number} onChange={(e) => setData('whatsapp_number', e.target.value)}
                        className={authInput} placeholder="077 123 4567" />
                </Field>

                <Field id="username" label={t('auth_username')} error={errors.username}
                    hint={usernameStatus === 'idle' || usernameStatus === 'checking' ? t('auth_username_hint') : undefined}>
                    <div className="relative">
                        <input id="username" name="username" value={data.username} autoComplete="username" maxLength={20} required
                            autoCapitalize="none" spellCheck={false}
                            onChange={(e) => setData('username', e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                            className={cn(authInput, 'pr-11 lowercase')} placeholder="e.g. tariro_m" />
                        <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2">
                            {usernameStatus === 'checking' && <FiLoader className="h-4 w-4 animate-spin text-zinc-400" />}
                            {usernameStatus === 'available' && <FiCheckCircle className="h-4 w-4 text-[#319B42]" />}
                            {(usernameStatus === 'taken' || usernameStatus === 'invalid') && <FiXCircle className="h-4 w-4 text-brand-red" />}
                        </span>
                    </div>
                    {usernameStatus === 'available' && <p className="mt-1.5 text-xs font-semibold text-[#1f6b2b]">{t('auth_username_ok')}</p>}
                    {usernameStatus === 'invalid' && <p className="mt-1.5 text-xs text-brand-red">{t('auth_username_rules')}</p>}
                    {usernameStatus === 'taken' && (
                        <p className="mt-1.5 text-xs text-brand-red">
                            {t('auth_username_taken')}
                            {usernameSuggestion && (
                                <button type="button" onClick={() => setData('username', usernameSuggestion)} className="ml-1 font-semibold text-brand-ink underline">
                                    {t('auth_username_try', { name: usernameSuggestion })}
                                </button>
                            )}
                        </p>
                    )}
                </Field>

                <Field id="password" label={t('auth_password')} hint={t('auth_password_hint')} error={errors.password ?? errors.password_confirmation}>
                    <PasswordInput id="password" name="password" value={data.password} autoComplete="new-password" required minLength={8}
                        show={show} onToggle={() => setShow(!show)} labels={{ show: t('auth_show'), hide: t('auth_hide') }}
                        onChange={(e) => setData('password', e.target.value)} />
                </Field>

                <fieldset>
                    <legend className="mb-1.5 text-sm font-semibold text-brand-ink">{t('auth_language')}</legend>
                    <div className="grid grid-cols-3 gap-2 rounded-2xl bg-white p-1.5 ring-1 ring-brand-ink/10">
                        {LOCALES.map((l) => (
                            <label key={l.value} className={cn('cursor-pointer rounded-xl px-2 py-2 text-center text-sm font-medium transition',
                                data.locale === l.value ? 'bg-brand-ink text-white' : 'text-zinc-600 hover:bg-brand-cream')}>
                                <input type="radio" name="locale" value={l.value} checked={data.locale === l.value}
                                    onChange={() => setData('locale', l.value)} className="sr-only" />
                                {l.label}
                            </label>
                        ))}
                    </div>
                    <p className="mt-1.5 text-xs text-zinc-500">{t('auth_language_hint')}</p>
                </fieldset>

                {referralCode ? (
                    <div className="flex items-center gap-2 rounded-2xl bg-brand-gold/20 px-4 py-3 text-sm text-brand-ink">
                        <FiGift className="h-4 w-4 shrink-0" />
                        <span className="font-mono font-bold tracking-wider">{referralCode}</span>
                        {referrerName && <span className="ml-auto text-xs">{t('auth_referred_by', { name: referrerName })}</span>}
                    </div>
                ) : showReferral || errors.referral_code ? (
                    <Field id="referral_code" label={t('auth_referral')} error={errors.referral_code}>
                        <input id="referral_code" name="referral_code" value={data.referral_code} autoCapitalize="characters"
                            onChange={(e) => setData('referral_code', e.target.value.toUpperCase())}
                            className={cn(authInput, 'font-mono tracking-wider')} placeholder="ZIMABC12345" />
                    </Field>
                ) : (
                    <button type="button" onClick={() => setShowReferral(true)} className="inline-flex items-center gap-2 text-sm font-medium text-brand-orange hover:underline">
                        <FiGift className="h-4 w-4" /> {t('auth_referral_toggle')}
                    </button>
                )}

                {path === 'marketer' && (
                    <p className="rounded-2xl bg-white px-4 py-3 text-sm text-zinc-600 ring-1 ring-brand-ink/10">{t('auth_marketer_note')}</p>
                )}

                <button type="submit" disabled={processing || usernameBlocked} className={authButton}>
                    {processing ? t('auth_register_busy') : t('auth_register_cta')} <FiArrowRight className="h-5 w-5" />
                </button>

                <p className="text-center text-xs leading-relaxed text-zinc-500">
                    {t('auth_agree_prefix')}{' '}
                    <Link href={route('marketing.terms')} className="underline hover:text-brand-ink">{t('auth_terms')}</Link>{' '}
                    {t('auth_agree_and')}{' '}
                    <Link href={route('marketing.privacy')} className="underline hover:text-brand-ink">{t('auth_privacy')}</Link>.
                </p>
            </form>
            {signIn}
        </AuthLayout>
    )
}

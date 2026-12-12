import AuthLayout, { authButton } from '@/Layouts/AuthLayout'
import { useTranslation } from '@/lib/i18n'
import { Link, router, useForm } from '@inertiajs/react'
import { FormEventHandler } from 'react'

export default function TwoFactorChallenge() {
    const { t } = useTranslation()
    const { data, setData, post, processing, errors } = useForm({ code: '' })

    const submit: FormEventHandler = (e) => {
        e.preventDefault()
        post(route('2fa.verify'))
    }

    return (
        <AuthLayout title={t('auth_2fa_title')} heading={t('auth_2fa_title')} subtitle={t('auth_2fa_sub')}>
            <form onSubmit={submit} className="space-y-5">
                <div>
                    <label htmlFor="code" className="sr-only">{t('auth_2fa_title')}</label>
                    <input id="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoFocus maxLength={6}
                        value={data.code} onChange={(e) => setData('code', e.target.value.replace(/\D/g, ''))} placeholder="123456"
                        className="block w-full rounded-2xl border-0 bg-white px-6 py-4 text-center font-mono text-2xl font-bold tracking-[0.5em] text-brand-ink shadow-sm ring-1 ring-brand-ink/15 focus:ring-2 focus:ring-brand-orange" />
                    {errors.code && <p className="mt-2 text-center text-sm font-medium text-brand-red">{errors.code}</p>}
                </div>
                <button type="submit" disabled={processing || data.code.length !== 6} className={authButton}>
                    {processing ? t('auth_2fa_busy') : t('auth_2fa_cta')}
                </button>
            </form>
            <div className="mt-8 flex items-center justify-between border-t border-brand-ink/10 pt-6 text-sm font-medium">
                <button type="button" onClick={() => router.post(route('2fa.resend'))} className="text-brand-orange hover:underline">{t('auth_2fa_resend')}</button>
                <Link href={route('login')} className="text-zinc-500 hover:text-brand-ink">{t('auth_back_to_login')}</Link>
            </div>
        </AuthLayout>
    )
}

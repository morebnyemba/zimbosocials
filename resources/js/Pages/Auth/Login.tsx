import AuthLayout, { authButton, authInput, Field, Notice, PasswordInput } from '@/Layouts/AuthLayout';
import { useTranslation } from '@/lib/i18n';
import { Link, useForm } from '@inertiajs/react';
import { FormEventHandler, useState } from 'react';
import { FiArrowRight } from 'react-icons/fi';

export default function Login({ status, canResetPassword }: { status?: string; canResetPassword: boolean }) {
    const { t } = useTranslation();
    const [show, setShow] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm({
        login: '',
        password: '',
        remember: false as boolean,
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('login'), { onFinish: () => reset('password') });
    };

    return (
        <AuthLayout title={t('auth_login_title')} heading={t('auth_login_heading')} subtitle={t('auth_login_sub')}>
            {status && <div className="mb-6"><Notice>{status}</Notice></div>}

            <form onSubmit={submit} className="space-y-5">
                <Field id="login" label={t('auth_login_field')} error={errors.login}>
                    <input id="login" name="login" type="text" value={data.login} autoComplete="username" autoFocus
                        autoCapitalize="none" spellCheck={false}
                        onChange={(e) => setData('login', e.target.value)} className={authInput} />
                </Field>

                <Field id="password" label={t('auth_password')} error={errors.password}
                    aside={canResetPassword && (
                        <Link href={route('password.request')} className="text-sm font-medium text-brand-orange hover:underline">{t('auth_forgot')}</Link>
                    )}>
                    <PasswordInput id="password" name="password" value={data.password} autoComplete="current-password"
                        show={show} onToggle={() => setShow(!show)} labels={{ show: t('auth_show'), hide: t('auth_hide') }}
                        onChange={(e) => setData('password', e.target.value)} />
                </Field>

                <label className="flex items-center gap-2.5 text-sm text-zinc-600">
                    <input type="checkbox" name="remember" checked={data.remember}
                        onChange={(e) => setData('remember', e.target.checked)}
                        className="h-4 w-4 rounded border-zinc-300 text-brand-orange focus:ring-brand-orange" />
                    {t('auth_remember')}
                </label>

                <button type="submit" disabled={processing} className={authButton}>
                    {processing ? t('auth_login_busy') : t('auth_login_cta')} <FiArrowRight className="h-5 w-5" />
                </button>
            </form>

            <p className="mt-8 border-t border-brand-ink/10 pt-6 text-center text-zinc-600">
                {t('auth_no_account')}{' '}
                <Link href={route('register')} className="font-semibold text-brand-ink underline decoration-brand-orange decoration-2 underline-offset-4 hover:text-brand-orange">
                    {t('auth_create_account')}
                </Link>
            </p>
        </AuthLayout>
    );
}

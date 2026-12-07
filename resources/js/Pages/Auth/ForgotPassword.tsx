import AuthLayout, { authButton, authInput, Field, Notice } from '@/Layouts/AuthLayout';
import { useTranslation } from '@/lib/i18n';
import { Link, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function ForgotPassword({ status }: { status?: string }) {
    const { t } = useTranslation();
    const { data, setData, post, processing, errors } = useForm({ email: '' });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('password.email'));
    };

    return (
        <AuthLayout title={t('auth_forgot_title')} heading={t('auth_forgot_title')} subtitle={t('auth_forgot_sub')}>
            {status && <div className="mb-6"><Notice>{status}</Notice></div>}
            <form onSubmit={submit} className="space-y-5">
                <Field id="email" label={t('auth_email')} error={errors.email}>
                    <input id="email" type="email" name="email" value={data.email} autoComplete="email" autoFocus required
                        onChange={(e) => setData('email', e.target.value)} className={authInput} />
                </Field>
                <button type="submit" disabled={processing} className={authButton}>{t('auth_forgot_cta')}</button>
            </form>
            <p className="mt-8 border-t border-brand-ink/10 pt-6 text-center text-zinc-600">
                <Link href={route('login')} className="font-semibold text-brand-ink underline decoration-brand-orange decoration-2 underline-offset-4">{t('auth_back_to_login')}</Link>
            </p>
        </AuthLayout>
    );
}

import AuthLayout, { authButton, Notice } from '@/Layouts/AuthLayout';
import { useTranslation } from '@/lib/i18n';
import { Link, useForm } from '@inertiajs/react';
import { FormEventHandler } from 'react';

export default function VerifyEmail({ status }: { status?: string }) {
    const { t } = useTranslation();
    const { post, processing } = useForm({});

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('verification.send'));
    };

    return (
        <AuthLayout title={t('auth_verify_title')} heading={t('auth_verify_title')} subtitle={t('auth_verify_sub')}>
            {status === 'verification-link-sent' && <div className="mb-6"><Notice>{t('auth_verify_sent')}</Notice></div>}
            <form onSubmit={submit}>
                <button type="submit" disabled={processing} className={authButton}>{t('auth_verify_cta')}</button>
            </form>
            <p className="mt-8 border-t border-brand-ink/10 pt-6 text-center">
                <Link href={route('logout')} method="post" as="button" className="text-sm font-medium text-zinc-500 underline hover:text-brand-ink">
                    {t('auth_logout')}
                </Link>
            </p>
        </AuthLayout>
    );
}

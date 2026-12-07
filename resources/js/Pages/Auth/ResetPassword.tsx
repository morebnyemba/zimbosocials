import AuthLayout, { authButton, authInput, Field, PasswordInput } from '@/Layouts/AuthLayout';
import { useTranslation } from '@/lib/i18n';
import { useForm } from '@inertiajs/react';
import { FormEventHandler, useState } from 'react';

export default function ResetPassword({ token, email }: { token: string; email: string }) {
    const { t } = useTranslation();
    const [show, setShow] = useState(false);
    const { data, setData, post, processing, errors, reset, transform } = useForm({
        token,
        email,
        password: '',
        password_confirmation: '',
    });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        // Single password field with show/hide; mirror it for the "confirmed" rule.
        transform((d) => ({ ...d, password_confirmation: d.password }));
        post(route('password.store'), { onFinish: () => reset('password', 'password_confirmation') });
    };

    return (
        <AuthLayout title={t('auth_reset_title')} heading={t('auth_reset_title')} subtitle={t('auth_reset_sub')}>
            <form onSubmit={submit} className="space-y-5">
                <Field id="email" label={t('auth_email')} error={errors.email}>
                    <input id="email" type="email" name="email" value={data.email} autoComplete="username"
                        onChange={(e) => setData('email', e.target.value)} className={authInput} />
                </Field>
                <Field id="password" label={t('auth_new_password')} hint={t('auth_password_hint')} error={errors.password ?? errors.password_confirmation}>
                    <PasswordInput id="password" name="password" value={data.password} autoComplete="new-password" autoFocus required minLength={8}
                        show={show} onToggle={() => setShow(!show)} labels={{ show: t('auth_show'), hide: t('auth_hide') }}
                        onChange={(e) => setData('password', e.target.value)} />
                </Field>
                <button type="submit" disabled={processing} className={authButton}>{t('auth_reset_cta')}</button>
            </form>
        </AuthLayout>
    );
}

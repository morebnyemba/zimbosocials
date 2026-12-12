import AuthLayout, { authButton, Field, PasswordInput } from '@/Layouts/AuthLayout';
import { useTranslation } from '@/lib/i18n';
import { useForm } from '@inertiajs/react';
import { FormEventHandler, useState } from 'react';

export default function ConfirmPassword() {
    const { t } = useTranslation();
    const [show, setShow] = useState(false);
    const { data, setData, post, processing, errors, reset } = useForm({ password: '' });

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        post(route('password.confirm'), { onFinish: () => reset('password') });
    };

    return (
        <AuthLayout title={t('auth_confirm_title')} heading={t('auth_confirm_title')} subtitle={t('auth_confirm_sub')}>
            <form onSubmit={submit} className="space-y-5">
                <Field id="password" label={t('auth_password')} error={errors.password}>
                    <PasswordInput id="password" name="password" value={data.password} autoComplete="current-password" autoFocus
                        show={show} onToggle={() => setShow(!show)} labels={{ show: t('auth_show'), hide: t('auth_hide') }}
                        onChange={(e) => setData('password', e.target.value)} />
                </Field>
                <button type="submit" disabled={processing} className={authButton}>{t('auth_confirm_cta')}</button>
            </form>
        </AuthLayout>
    );
}

import AuthenticatedLayout from '@/Layouts/AuthenticatedLayout';
import MarketingLayout from '@/Layouts/MarketingLayout';
import { usePage } from '@inertiajs/react';
import { PropsWithChildren } from 'react';

/**
 * Course pages are public landing pages for visitors and part of the
 * dashboard for signed-in customers, so the frame follows who's looking.
 */
export default function CourseShell({ title, description, children }: PropsWithChildren<{ title: string; description?: string }>) {
    const user = (usePage().props as any).auth?.user;

    if (user) {
        return <AuthenticatedLayout>{children}</AuthenticatedLayout>;
    }

    return (
        <MarketingLayout title={title} description={description} seoImage="/images/og/courses.jpg">
            {children}
        </MarketingLayout>
    );
}

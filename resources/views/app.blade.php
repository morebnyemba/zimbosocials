<!DOCTYPE html>
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="theme-color" content="#0B3E09">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        @if ($gaId = config('services.google_analytics.id'))
            {{-- Google Analytics 4. SPA page_views are sent on Inertia navigation (see app.tsx). --}}
            <meta name="ga-id" content="{{ $gaId }}">
            <script async src="https://www.googletagmanager.com/gtag/js?id={{ $gaId }}"></script>
            <script>
                window.dataLayer = window.dataLayer || [];
                function gtag(){dataLayer.push(arguments);}
                gtag('js', new Date());
                // send_page_view:false — Inertia drives page_view on each visit instead.
                gtag('config', '{{ $gaId }}', { send_page_view: false, anonymize_ip: true });
            </script>
        @endif

        <!-- PWA / icons -->
        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" type="image/png" sizes="192x192" href="/pwa-192x192.png">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        <link rel="manifest" href="/manifest.webmanifest">
        <meta name="application-name" content="Zimbo Socials">
        <meta name="apple-mobile-web-app-capable" content="yes">
        <meta name="mobile-web-app-capable" content="yes">
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
        <meta name="apple-mobile-web-app-title" content="Zimbo Socials">

        @php
            $seo = \App\Support\Seo::forRequest(request(), $page ?? []);
        @endphp
        {{-- Server-rendered meta for link previews and crawlers (they don't run JS).
             The `inertia` attribute lets SeoHead replace these once the app boots. --}}
        <title inertia>{{ $seo['title'] }}</title>
        <meta inertia="description" name="description" content="{{ $seo['description'] }}">
        <meta inertia="robots" name="robots" content="{{ $seo['robots'] }}">
        <link inertia="canonical" rel="canonical" href="{{ $seo['url'] }}">

        <!-- Open Graph / Facebook / WhatsApp -->
        <meta inertia="og:site_name" property="og:site_name" content="Zimbo Socials">
        <meta inertia="og:type" property="og:type" content="{{ $seo['type'] }}">
        <meta inertia="og:url" property="og:url" content="{{ $seo['url'] }}">
        <meta inertia="og:title" property="og:title" content="{{ $seo['og_title'] }}">
        <meta inertia="og:description" property="og:description" content="{{ $seo['description'] }}">
        <meta inertia="og:image" property="og:image" content="{{ $seo['image'] }}">
        <meta inertia="og:image:secure_url" property="og:image:secure_url" content="{{ $seo['image'] }}">
        <meta inertia="og:image:type" property="og:image:type" content="image/jpeg">
        <meta inertia="og:image:width" property="og:image:width" content="1200">
        <meta inertia="og:image:height" property="og:image:height" content="630">
        <meta inertia="og:image:alt" property="og:image:alt" content="{{ $seo['image_alt'] }}">

        <!-- Twitter / X -->
        <meta inertia="twitter:card" name="twitter:card" content="summary_large_image">
        <meta inertia="twitter:title" name="twitter:title" content="{{ $seo['og_title'] }}">
        <meta inertia="twitter:description" name="twitter:description" content="{{ $seo['description'] }}">
        <meta inertia="twitter:image" name="twitter:image" content="{{ $seo['image'] }}">

        <!-- Fonts -->
        <link rel="preconnect" href="https://fonts.bunny.net">
        <link href="https://fonts.bunny.net/css?family=inter:400,500,600,700|bricolage-grotesque:600,700,800&display=swap" rel="stylesheet" />

        <!-- Scripts -->
        @routes
        @viteReactRefresh
        @vite(['resources/js/app.tsx', "resources/js/Pages/{$page['component']}.tsx"])
        @inertiaHead
        @php
            $tawkPropertyId = config('services.tawk.property_id');
            $tawkWidgetId = config('services.tawk.widget_id');
            $currentRole = strtolower((string) optional(auth()->user())->role);
            $allowedTawkRoles = ['marketer', 'reseller', 'user', 'business'];
            $shouldShowTawk = !auth()->check() || in_array($currentRole, $allowedTawkRoles, true);
        @endphp
        @if($tawkPropertyId && $tawkWidgetId && $shouldShowTawk)
            <script type="text/javascript">
                var Tawk_API = Tawk_API || {}, Tawk_LoadStart = new Date();
                @auth
                // Authenticated pages show a fixed bottom tab bar on mobile
                // (~64px + safe area). Lift the widget above it — customStyle
                // must be set before the embed script loads to take effect.
                Tawk_API.customStyle = {
                    visibility: {
                        desktop: { position: 'br', xOffset: 20, yOffset: 20 },
                        mobile: { position: 'br', xOffset: 12, yOffset: 84 }
                    }
                };
                @endauth
                (function() {
                    var s1 = document.createElement('script');
                    var s0 = document.getElementsByTagName('script')[0];
                    s1.async = true;
                    s1.src = 'https://embed.tawk.to/{{ $tawkPropertyId }}/{{ $tawkWidgetId }}';
                    s1.charset = 'UTF-8';
                    s1.setAttribute('crossorigin', '*');
                    s0.parentNode.insertBefore(s1, s0);
                })();
            </script>
        @endif
    </head>
    <body class="font-sans antialiased">
        @inertia
    </body>
</html>

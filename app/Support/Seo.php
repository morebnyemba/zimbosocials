<?php

namespace App\Support;

use App\Models\AdvertBooking;
use App\Services\ReferralService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

/**
 * Server-rendered page meta (title, description, canonical, Open Graph,
 * Twitter) for the first HTML response.
 *
 * Link previews (WhatsApp, Facebook, LinkedIn, X) and most crawlers never run
 * JavaScript, so the client-side SeoHead alone left every shared link with
 * the same generic card. This resolves the same copy SeoHead uses (shared
 * translation keys), keyed by route name. Tags are rendered with the
 * `inertia` attribute so SeoHead replaces them once the app boots.
 */
class Seo
{
    public const SITE = 'Zimbo Socials';

    public const IMAGE_DEFAULT = 'images/og/default.jpg';

    public const IMAGE_ADVERTS = 'images/og/advertising.jpg';

    public const IMAGE_COURSES = 'images/og/courses.jpg';

    /** Public, indexable pages. Also drives /sitemap.xml. */
    public const PUBLIC_ROUTES = [
        'marketing.home', 'marketing.advertising', 'advertise.index', 'courses.index',
        'marketing.services', 'marketing.contact', 'marketing.about', 'marketing.help',
        'marketing.referral-program', 'marketing.privacy', 'marketing.terms',
    ];

    /**
     * @param  array  $page  Inertia page object (component, props, url).
     * @return array{title:string,description:string,url:string,image:string,image_alt:string,type:string,robots:string}
     */
    public static function forRequest(Request $request, array $page = []): array
    {
        $route = $request->route()?->getName();
        $props = $page['props'] ?? [];

        [$title, $description, $image, $type, $index] = match ($route) {
            'marketing.home', 'home' => [__('messages.home_seo_title'), __('messages.home_seo_description'), self::IMAGE_DEFAULT, 'website', true],
            'marketing.advertising' => [
                __('messages.ads_seo_title'),
                __('messages.ads_seo_description', ['price' => self::fromPrice()]),
                self::IMAGE_ADVERTS, 'website', true,
            ],
            'advertise.index' => [__('messages.advertise_title'), __('messages.advertise_subtitle'), self::IMAGE_ADVERTS, 'website', true],
            'courses.index' => [__('messages.courses_title'), __('messages.courses_subtitle'), self::IMAGE_COURSES, 'website', true],
            'courses.show' => [
                (string) data_get($props, 'course.title', __('messages.courses_title')),
                (string) (data_get($props, 'course.summary') ?: data_get($props, 'course.description') ?: __('messages.courses_subtitle')),
                self::IMAGE_COURSES, 'article', true,
            ],
            'marketing.services' => [__('messages.svc_seo_title'), __('messages.svc_seo_description'), self::IMAGE_DEFAULT, 'website', true],
            'marketing.contact' => [__('messages.contact_seo_title'), __('messages.contact_seo_description'), self::IMAGE_DEFAULT, 'website', true],
            'marketing.about' => [__('messages.about_seo_title'), __('messages.about_seo_description'), self::IMAGE_DEFAULT, 'website', true],
            'marketing.help' => [__('messages.help_seo_title'), __('messages.help_seo_description'), self::IMAGE_DEFAULT, 'website', true],
            'marketing.referral-program' => [
                __('messages.ref_seo_title'),
                __('messages.ref_seo_description', self::referralParams($props)),
                'images/og-referral.jpg', 'website', true,
            ],
            'marketing.privacy' => ['Privacy Policy', 'Read how Zimbo Socials collects, uses, and protects personal and account data.', self::IMAGE_DEFAULT, 'website', true],
            'marketing.terms' => ['Terms of Service', 'Review Zimbo Socials terms of service, user obligations, and legal framework under Zimbabwean law.', self::IMAGE_DEFAULT, 'website', true],
            // Anything else (dashboard, admin, auth, checkout) — generic card, not indexed.
            default => [self::SITE, __('messages.home_seo_description'), self::IMAGE_DEFAULT, 'website', false],
        };

        // Same rule as the client title callback in app.tsx.
        $title = trim($title);
        $fullTitle = Str::contains($title, self::SITE) ? $title : "{$title} - ".self::SITE;

        return [
            'title' => $fullTitle,
            'og_title' => $fullTitle,
            'description' => Str::limit(trim(preg_replace('/\s+/', ' ', strip_tags($description))), 300, '…'),
            // Canonical never carries the query string (?package=, utm_*, fbclid…).
            'url' => self::absolute($request->path() === '/' ? '/' : '/'.$request->path()),
            'image' => self::absolute($image),
            'image_alt' => $fullTitle,
            'type' => $type,
            'robots' => $index
                ? 'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1'
                : 'noindex, nofollow',
        ];
    }

    public static function absolute(string $path): string
    {
        // Previews require https; the app sits behind a TLS-terminating proxy.
        $url = app()->isProduction() ? secure_url($path) : url($path);

        // The home page is canonically "https://host/", not "https://host".
        return trim($path, '/') === '' ? $url.'/' : $url;
    }

    private static function fromPrice(): string
    {
        $prices = collect(array_keys(AdvertBooking::packages()))
            ->map(fn (string $key) => AdvertBooking::priceFor($key));

        return number_format((float) ($prices->min() ?? 0), 0);
    }

    private static function referralParams(array $props): array
    {
        $rates = $props['rates'] ?? app(ReferralService::class)->programRates();

        return [
            'reward' => self::money($rates['first_deposit_reward'] ?? 0),
            'commission' => self::money($rates['order_commission_percent'] ?? 0),
            'months' => (string) ($rates['lifetime_months'] ?? 0),
        ];
    }

    private static function money(float|int|string $n): string
    {
        $n = (float) $n;

        return fmod($n, 1.0) === 0.0 ? (string) (int) $n : number_format($n, 2);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Support\Seo;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Link previews (WhatsApp, Facebook, X) and crawlers don't run JS: each
 * public page's first HTML response must carry its own title, description,
 * canonical and Open Graph image.
 */
class SeoMetaTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->withoutVite();
    }

    /** route => [expected title fragment, expected description fragment, og image] */
    public static function pages(): array
    {
        return [
            'home' => ['marketing.home', 'Sponsored Facebook &amp; Instagram adverts in Zimbabwe - Zimbo Socials', 'Put your business in front of real people', Seo::IMAGE_DEFAULT],
            'advertising' => ['marketing.advertising', 'Advert packages: Facebook &amp; Instagram ads in Zimbabwe', 'advert packages from $30', Seo::IMAGE_ADVERTS],
            'advertise' => ['advertise.index', 'Sponsored Adverts - Zimbo Socials', 'We run your campaign on Facebook', Seo::IMAGE_ADVERTS],
            'courses' => ['courses.index', 'Courses - Zimbo Socials', 'Practical, step-by-step lessons', Seo::IMAGE_COURSES],
            'services' => ['marketing.services', 'Social media account services - Zimbo Socials', 'ordered from your Zimbo Socials wallet', Seo::IMAGE_DEFAULT],
            'contact' => ['marketing.contact', 'Contact Zimbo Socials', 'Talk to Zimbo Socials on WhatsApp', Seo::IMAGE_DEFAULT],
            'about' => ['marketing.about', 'About Zimbo Socials', 'Zimbabwean team that designs and runs', Seo::IMAGE_DEFAULT],
            'help' => ['marketing.help', 'Help Center - Zimbo Socials', 'Answers about adverts, payments', Seo::IMAGE_DEFAULT],
            'referral' => ['marketing.referral-program', 'Refer and earn - Zimbo Socials', 'for every friend who joins and deposits', 'images/og-referral.jpg'],
            'privacy' => ['marketing.privacy', 'Privacy Policy - Zimbo Socials', 'collects, uses, and protects', Seo::IMAGE_DEFAULT],
            'terms' => ['marketing.terms', 'Terms of Service - Zimbo Socials', 'terms of service, user obligations', Seo::IMAGE_DEFAULT],
        ];
    }

    #[\PHPUnit\Framework\Attributes\DataProvider('pages')]
    public function test_public_page_serves_its_own_meta_in_the_html(string $route, string $title, string $description, string $image): void
    {
        $html = $this->get(route($route))->assertOk()->getContent();
        $url = Seo::absolute(route($route, [], false));

        $this->assertStringContainsString("<title inertia>{$title}", $html);
        $this->assertMatchesRegularExpression('/<meta inertia="description" name="description" content="[^"]*'.preg_quote($description, '/').'/', $html);
        $this->assertMatchesRegularExpression('/<meta inertia="og:title" property="og:title" content="[^"]*'.preg_quote($title, '/').'/', $html);
        $this->assertMatchesRegularExpression('/<meta inertia="og:description" property="og:description" content="[^"]*'.preg_quote($description, '/').'/', $html);
        $this->assertStringContainsString('<link inertia="canonical" rel="canonical" href="'.$url.'">', $html);
        $this->assertStringContainsString('<meta inertia="og:url" property="og:url" content="'.$url.'">', $html);
        $this->assertStringContainsString('<meta inertia="og:image" property="og:image" content="'.url($image).'">', $html);
        $this->assertStringContainsString('<meta inertia="twitter:image" name="twitter:image" content="'.url($image).'">', $html);
        $this->assertStringContainsString('content="index, follow', $html);
        $this->assertFileExists(public_path($image));

        // The old referral-era copy is gone.
        $head = strstr($html, '</head>', true);
        $this->assertStringNotContainsString('Invite Friends, Earn Rewards', $head);
        $this->assertStringNotContainsString('get monetization', $head);
    }

    public function test_course_page_uses_the_course_title_and_summary(): void
    {
        Course::create(['slug' => 'grow-page', 'title' => 'Grow your <Facebook> page', 'summary' => 'Ten lessons on "real" reach.', 'price' => 25, 'is_published' => true]);

        $html = $this->get(route('courses.show', 'grow-page'))->assertOk()->getContent();

        $this->assertStringContainsString('<title inertia>Grow your &lt;Facebook&gt; page - Zimbo Socials</title>', $html);
        $this->assertStringContainsString('<meta inertia="description" name="description" content="Ten lessons on &quot;real&quot; reach.">', $html);
        $this->assertStringContainsString('<meta inertia="og:type" property="og:type" content="article">', $html);
        $this->assertStringContainsString(url(Seo::IMAGE_COURSES), $html);
    }

    public function test_canonical_drops_query_strings(): void
    {
        $html = $this->get(route('advertise.index', ['package' => 'month1', 'utm_source' => 'fb', 'fbclid' => 'x']))->assertOk()->getContent();

        $this->assertStringContainsString('<link inertia="canonical" rel="canonical" href="'.url('/advertise').'">', $html);
        $this->assertStringNotContainsString('fbclid', strstr($html, '</head>', true));
    }

    public function test_private_pages_are_not_indexed(): void
    {
        $html = $this->get(route('login'))->assertOk()->getContent();

        $this->assertStringContainsString('<meta inertia="robots" name="robots" content="noindex, nofollow">', $html);
        $this->assertStringContainsString(url(Seo::IMAGE_DEFAULT), $html);
    }

    public function test_sitemap_lists_public_pages_and_only_published_courses(): void
    {
        Course::create(['slug' => 'live-course', 'title' => 'Live', 'price' => 0, 'is_published' => true]);
        Course::create(['slug' => 'draft-course', 'title' => 'Draft', 'price' => 0, 'is_published' => false]);

        $res = $this->get('/sitemap.xml')->assertOk();
        $this->assertStringStartsWith('application/xml', $res->headers->get('Content-Type'));
        $xml = simplexml_load_string($res->getContent());
        $this->assertNotFalse($xml);

        $locs = [];
        foreach ($xml->url as $u) {
            $locs[] = (string) $u->loc;
        }
        foreach (Seo::PUBLIC_ROUTES as $name) {
            $this->assertContains(Seo::absolute(route($name, [], false)), $locs, $name);
        }
        $this->assertContains(url('/courses/live-course'), $locs);
        $this->assertNotContains(url('/courses/draft-course'), $locs);
        $this->assertNotContains(url('/login'), $locs);
    }

    public function test_robots_points_at_the_sitemap_and_blocks_private_areas(): void
    {
        $robots = file_get_contents(public_path('robots.txt'));

        $this->assertStringContainsString('Sitemap: https://zimbosocials.co.zw/sitemap.xml', $robots);
        foreach (['/admin', '/mcp/', '/oauth/', '/advertise/checkout/'] as $path) {
            $this->assertMatchesRegularExpression('#^Disallow: '.preg_quote($path, '#').'$#m', $robots);
        }
        // Public pages must stay crawlable.
        $this->assertDoesNotMatchRegularExpression('#^Disallow: /\s*$#m', $robots);
        $this->assertDoesNotMatchRegularExpression('#^Disallow: /(advertising|courses|advertise)\s*$#m', $robots);
    }
}

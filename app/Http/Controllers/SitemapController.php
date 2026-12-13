<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Support\Seo;
use Illuminate\Http\Response;

/** /sitemap.xml: the public marketing pages plus every published course. */
class SitemapController extends Controller
{
    public function __invoke(): Response
    {
        $urls = collect(Seo::PUBLIC_ROUTES)
            ->map(fn (string $name) => ['loc' => Seo::absolute(route($name, [], false)), 'lastmod' => null]);

        Course::published()->orderBy('sort_order')->orderBy('id')->get(['slug', 'updated_at'])
            ->each(fn (Course $c) => $urls->push([
                'loc' => Seo::absolute(route('courses.show', $c, false)),
                'lastmod' => $c->updated_at?->toAtomString(),
            ]));

        $xml = '<?xml version="1.0" encoding="UTF-8"?>'."\n"
            .'<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'."\n"
            .$urls->map(fn (array $u) => '  <url><loc>'.e($u['loc']).'</loc>'
                .($u['lastmod'] ? '<lastmod>'.$u['lastmod'].'</lastmod>' : '').'</url>')->implode("\n")
            ."\n</urlset>\n";

        return response($xml, 200, [
            'Content-Type' => 'application/xml; charset=UTF-8',
            'Cache-Control' => 'public, max-age=3600',
        ]);
    }
}

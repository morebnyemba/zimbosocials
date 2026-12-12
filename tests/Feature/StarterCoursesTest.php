<?php

namespace Tests\Feature;

use App\Models\Course;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/** The two $25 starter courses ship as unpublished drafts with full lessons. */
class StarterCoursesTest extends TestCase
{
    use RefreshDatabase;

    public function test_starter_courses_are_seeded_as_drafts(): void
    {
        foreach (['social-media-marketing', 'ai-video-making'] as $slug) {
            $course = Course::where('slug', $slug)->firstOrFail();
            $this->assertFalse($course->is_published);
            $this->assertEquals(25.0, (float) $course->price);
            $this->assertGreaterThanOrEqual(10, $course->lessons()->count());
            $this->assertSame(1, $course->lessons()->where('is_preview', true)->count());
            $this->assertTrue($course->lessons->every(fn ($l) => strlen((string) $l->body) > 500));
        }

        $this->assertStringNotContainsString('3-day', Course::where('slug', 'ai-video-making')->first()->lessons->pluck('body')->implode(' '));

        // Drafts stay off the public catalogue.
        $this->get(route('courses.index'))->assertOk()->assertDontSee('ai-video-making');
    }
}

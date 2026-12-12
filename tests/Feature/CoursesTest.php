<?php

namespace Tests\Feature;

use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\CourseLesson;
use App\Models\Transaction;
use App\Models\User;
use App\Services\CourseService;
use App\Services\TranslationService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class CoursesTest extends TestCase
{
    use RefreshDatabase;

    private function course(array $attrs = [], int $lessons = 3): Course
    {
        $course = Course::create(array_merge([
            'slug' => 'monetise-facebook',
            'title' => 'Monetise your Facebook page',
            'price' => 15,
            'is_published' => true,
        ], $attrs));

        for ($i = 1; $i <= $lessons; $i++) {
            $course->lessons()->create(['title' => "Lesson {$i}", 'body' => 'Text', 'position' => $i, 'is_preview' => $i === 1]);
        }

        return $course;
    }

    private function customer(float $balance = 50): User
    {
        return User::factory()->create(['balance' => $balance, 'is_active' => true]);
    }

    public function test_guests_can_browse_the_catalogue_and_course_page(): void
    {
        $course = $this->course();
        $this->course(['slug' => 'draft', 'is_published' => false]);

        $this->get(route('courses.index'))->assertOk()
            ->assertInertia(fn (AssertableInertia $p) => $p->component('Courses/Index')->has('courses', 1));

        $this->get(route('courses.show', $course->slug))->assertOk()
            ->assertInertia(fn (AssertableInertia $p) => $p->component('Courses/Show')->has('lessons', 3)->where('enrollment', null));

        $this->get(route('courses.show', 'draft'))->assertNotFound();
    }

    public function test_enrolling_in_a_paid_course_charges_the_wallet_once(): void
    {
        $course = $this->course();
        $user = $this->customer(50);

        $this->actingAs($user)->post(route('courses.enroll', $course->slug))
            ->assertRedirect(route('courses.lesson', [$course->slug, $course->lessons->first()->id]));

        // A double-submit must neither charge nor enrol twice.
        $this->actingAs($user)->post(route('courses.enroll', $course->slug));

        $this->assertSame(35.0, (float) $user->fresh()->balance);
        $this->assertSame(1, CourseEnrollment::where('user_id', $user->id)->count());
        $this->assertSame(1, Transaction::where('user_id', $user->id)->where('type', 'order_charge')->count());
        $this->assertSame(15.0, (float) CourseEnrollment::first()->price_paid);
    }

    public function test_insufficient_balance_enrols_nothing_and_charges_nothing(): void
    {
        $course = $this->course();
        $user = $this->customer(5);

        $this->actingAs($user)->post(route('courses.enroll', $course->slug))
            ->assertSessionHasErrors('balance');

        $this->assertSame(5.0, (float) $user->fresh()->balance);
        $this->assertSame(0, CourseEnrollment::count());
    }

    public function test_free_course_enrols_without_a_transaction(): void
    {
        $course = $this->course(['price' => 0]);
        $user = $this->customer(0);

        $this->actingAs($user)->post(route('courses.enroll', $course->slug))->assertRedirect();

        $this->assertSame(1, CourseEnrollment::count());
        $this->assertSame(0, Transaction::count());
    }

    public function test_cannot_enrol_in_an_unpublished_course(): void
    {
        $course = $this->course(['is_published' => false]);

        $this->actingAs($this->customer())->post(route('courses.enroll', $course->slug))->assertNotFound();
        $this->assertSame(0, CourseEnrollment::count());
    }

    public function test_locked_lessons_need_enrolment_but_previews_do_not(): void
    {
        $course = $this->course();
        [$preview, $locked] = $course->lessons->take(2)->all();
        $user = $this->customer();

        $this->actingAs($user)->get(route('courses.lesson', [$course->slug, $preview->id]))->assertOk();
        $this->actingAs($user)->get(route('courses.lesson', [$course->slug, $locked->id]))
            ->assertRedirect(route('courses.show', $course->slug));
    }

    public function test_a_lesson_from_another_course_is_not_reachable_through_this_one(): void
    {
        $course = $this->course();
        $other = $this->course(['slug' => 'other'], 1);
        $user = $this->customer();
        app(CourseService::class)->enroll($user, $course);

        $this->actingAs($user)
            ->get(route('courses.lesson', [$course->slug, $other->lessons->first()->id]))
            ->assertNotFound();
    }

    public function test_completing_every_lesson_completes_the_course(): void
    {
        $course = $this->course(['price' => 0], 2);
        $user = $this->customer();
        app(CourseService::class)->enroll($user, $course);

        foreach ($course->lessons as $lesson) {
            $this->actingAs($user)->post(route('courses.lesson.complete', [$course->slug, $lesson->id]));
            // Completing twice is harmless.
            $this->actingAs($user)->post(route('courses.lesson.complete', [$course->slug, $lesson->id]));
        }

        $enrollment = CourseEnrollment::first();
        $this->assertNotNull($enrollment->completed_at);
        $this->assertSame(2, $enrollment->progress()->count());
    }

    public function test_completing_without_enrolment_is_forbidden(): void
    {
        $course = $this->course();

        $this->actingAs($this->customer())
            ->post(route('courses.lesson.complete', [$course->slug, $course->lessons->first()->id]))
            ->assertForbidden();
    }

    public function test_admin_creates_a_course_and_adds_lessons(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);

        $this->actingAs($admin)->post(route('admin.courses.store'), ['title' => 'TikTok Creator Rewards', 'price' => 20])
            ->assertRedirect();
        $course = Course::where('title', 'TikTok Creator Rewards')->firstOrFail();
        $this->assertSame('tiktok-creator-rewards', $course->slug);
        $this->assertFalse($course->is_published);

        $this->actingAs($admin)->post(route('admin.courses.lessons.store', $course->id), [
            'title' => 'Intro', 'video_url' => 'https://youtu.be/dQw4w9WgXcQ',
        ])->assertSessionHasNoErrors();

        // Only https media: a plain http link would be blocked as mixed content.
        $this->actingAs($admin)->post(route('admin.courses.lessons.store', $course->id), [
            'title' => 'Bad', 'video_url' => 'http://example.com/v.mp4',
        ])->assertSessionHasErrors('video_url');

        $this->assertSame(1, $course->lessons()->count());
    }

    public function test_customers_cannot_reach_course_admin(): void
    {
        $this->actingAs($this->customer())->get(route('admin.courses.index'))->assertForbidden();
    }

    public function test_a_course_with_students_cannot_be_deleted(): void
    {
        $admin = User::factory()->create(['role' => 'admin', 'is_active' => true]);
        $course = $this->course(['price' => 0]);
        app(CourseService::class)->enroll($this->customer(), $course);

        $this->actingAs($admin)->delete(route('admin.courses.destroy', $course->id))->assertSessionHasErrors('course');
        $this->assertNotNull($course->fresh());
    }

    public function test_only_youtube_and_vimeo_are_embedded_in_an_iframe(): void
    {
        $l = new CourseLesson;

        $l->video_url = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
        $this->assertSame('https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ', $l->videoEmbedUrl());

        $l->video_url = 'https://vimeo.com/123456789';
        $this->assertSame('https://player.vimeo.com/video/123456789', $l->videoEmbedUrl());

        $l->video_url = 'https://evil.example/youtube.com/watch?v=dQw4w9WgXcQ';
        $this->assertNull($l->videoEmbedUrl());
    }

    public function test_missing_shona_strings_fall_back_to_english_not_the_raw_key(): void
    {
        // A key that exists only in English must still read in English.
        app('translator')->addLines(['messages.zz_english_only' => 'English only'], 'en');
        Cache::forget('translations:merged:sn');

        $messages = app(TranslationService::class)->messages('sn');

        $this->assertSame('English only', $messages['zz_english_only']);
        $this->assertSame('Zvidzidzo', $messages['courses_title']);
    }

    public function test_every_english_string_has_shona_and_ndebele_translations(): void
    {
        $en = require lang_path('en/messages.php');

        foreach (['sn', 'nd'] as $locale) {
            $missing = array_keys(array_diff_key($en, require lang_path("{$locale}/messages.php")));
            $this->assertSame([], $missing, "Missing {$locale} translations: ".implode(', ', array_slice($missing, 0, 20)));
        }
    }
}

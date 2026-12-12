<?php

namespace App\Http\Controllers;

use App\Exceptions\InsufficientBalanceException;
use App\Models\Course;
use App\Models\CourseLesson;
use App\Services\CourseService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Support\Facades\Auth;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Customer-facing courses. The catalogue and course pages are public (they
 * double as marketing landing pages); enrolling and lessons need an account.
 */
class CourseController extends Controller
{
    public function __construct(private readonly CourseService $courses) {}

    public function index(): Response
    {
        $user = Auth::user();

        $enrollments = $user
            ? $user->courseEnrollments()->get()->keyBy('course_id')
            : collect();

        $courses = Course::published()
            ->withCount('lessons')
            ->orderBy('sort_order')->orderBy('id')
            ->get()
            ->map(function (Course $course) use ($enrollments) {
                $enrollment = $enrollments->get($course->id);

                return $this->card($course) + [
                    'enrolled' => $enrollment !== null,
                    'progress' => $enrollment ? $this->courses->progress($enrollment) : null,
                ];
            });

        return Inertia::render('Courses/Index', ['courses' => $courses]);
    }

    public function show(Course $course): Response
    {
        abort_unless($course->is_published, 404);

        $user = Auth::user();
        $enrollment = $course->enrollmentFor($user);
        $done = $enrollment ? $enrollment->completedLessonIds() : [];

        return Inertia::render('Courses/Show', [
            'course' => $this->card($course->loadCount('lessons')) + [
                'description' => $course->description,
            ],
            'lessons' => $course->lessons->map(fn (CourseLesson $l) => [
                'id' => $l->id,
                'module_title' => $l->module_title,
                'title' => $l->title,
                'duration_minutes' => $l->duration_minutes,
                'is_preview' => $l->is_preview,
                'completed' => in_array($l->id, $done, true),
                'has_video' => (bool) $l->video_url,
                'has_audio' => (bool) $l->audio_url,
            ])->values(),
            'enrollment' => $enrollment ? [
                'progress' => $this->courses->progress($enrollment),
                'completed_at' => $enrollment->completed_at?->toIso8601String(),
            ] : null,
            'balance' => $user ? (float) $user->balance : null,
        ]);
    }

    public function enroll(Course $course): RedirectResponse
    {
        abort_unless($course->is_published, 404);

        try {
            $this->courses->enroll(Auth::user(), $course);
        } catch (InsufficientBalanceException $e) {
            return back()->withErrors([
                'balance' => 'Your wallet has $'.number_format($e->balance, 2).'. This course costs $'.number_format($e->required, 2).'. Top up and try again.',
            ]);
        }

        $first = $course->lessons()->first();

        return $first
            ? redirect()->route('courses.lesson', [$course, $first])->with('success', 'You\'re enrolled. Here\'s your first lesson.')
            : redirect()->route('courses.show', $course)->with('success', 'You\'re enrolled.');
    }

    public function lesson(Course $course, CourseLesson $lesson): Response|RedirectResponse
    {
        abort_unless($course->is_published && $lesson->course_id === $course->id, 404);

        $enrollment = $course->enrollmentFor(Auth::user());
        if (! $enrollment && ! $lesson->is_preview) {
            return redirect()->route('courses.show', $course)
                ->withErrors(['enroll' => 'Enrol to unlock this lesson.']);
        }

        $lessons = $course->lessons()->get(['id', 'title', 'module_title', 'position']);
        $index = $lessons->search(fn ($l) => $l->id === $lesson->id);
        $done = $enrollment ? $enrollment->completedLessonIds() : [];

        return Inertia::render('Courses/Lesson', [
            'course' => ['slug' => $course->slug, 'title' => $course->title],
            'lesson' => [
                'id' => $lesson->id,
                'title' => $lesson->title,
                'module_title' => $lesson->module_title,
                'body' => $lesson->body,
                'video_embed_url' => $lesson->videoEmbedUrl(),
                'video_url' => $lesson->videoEmbedUrl() ? null : $lesson->video_url,
                'audio_url' => $lesson->audio_url,
                'duration_minutes' => $lesson->duration_minutes,
                'completed' => in_array($lesson->id, $done, true),
            ],
            'outline' => $lessons->map(fn ($l) => [
                'id' => $l->id,
                'title' => $l->title,
                'module_title' => $l->module_title,
                'completed' => in_array($l->id, $done, true),
            ])->values(),
            'prevId' => $index > 0 ? $lessons[$index - 1]->id : null,
            'nextId' => $index !== false && $index < $lessons->count() - 1 ? $lessons[$index + 1]->id : null,
            'enrolled' => $enrollment !== null,
            'progress' => $enrollment ? $this->courses->progress($enrollment) : null,
        ]);
    }

    public function complete(Course $course, CourseLesson $lesson): RedirectResponse
    {
        abort_unless($lesson->course_id === $course->id, 404);

        $enrollment = $course->enrollmentFor(Auth::user());
        abort_unless($enrollment !== null, 403);

        $this->courses->completeLesson($enrollment, $lesson);

        $next = $course->lessons()->where(function ($q) use ($lesson) {
            $q->where('position', '>', $lesson->position)
                ->orWhere(fn ($q) => $q->where('position', $lesson->position)->where('id', '>', $lesson->id));
        })->first();

        return $next
            ? redirect()->route('courses.lesson', [$course, $next])
            : redirect()->route('courses.show', $course)->with('success', 'Course complete! 🎓');
    }

    private function card(Course $course): array
    {
        return [
            'id' => $course->id,
            'slug' => $course->slug,
            'title' => $course->title,
            'summary' => $course->summary,
            'cover_image' => $course->cover_image,
            'price' => (float) $course->price,
            'is_free' => $course->isFree(),
            'lessons_count' => (int) ($course->lessons_count ?? 0),
        ];
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\AuditLog;
use App\Models\Course;
use App\Models\CourseLesson;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/** Admin authoring for courses and their lessons. */
class AdminCourseController extends Controller
{
    public function index(): Response
    {
        $courses = Course::withCount(['lessons', 'enrollments'])
            ->withSum('enrollments as revenue', 'price_paid')
            ->orderBy('sort_order')->orderBy('id')
            ->get()
            ->map(fn (Course $c) => [
                'id' => $c->id,
                'slug' => $c->slug,
                'title' => $c->title,
                'price' => (float) $c->price,
                'is_published' => $c->is_published,
                'lessons_count' => $c->lessons_count,
                'enrollments_count' => $c->enrollments_count,
                'completed_count' => $c->enrollments()->whereNotNull('completed_at')->count(),
                'revenue' => (float) ($c->revenue ?? 0),
            ]);

        return Inertia::render('Admin/Courses/Index', ['courses' => $courses]);
    }

    public function store(Request $request): RedirectResponse
    {
        $data = $this->validateCourse($request);
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? null, $data['title']);

        $course = Course::create($data);
        AuditLog::log('course.created', Auth::id(), Course::class, $course->id, [], ['title' => $course->title]);

        return redirect()->route('admin.courses.edit', $course->id)->with('success', 'Course created. Add its lessons below.');
    }

    public function edit(int $course): Response
    {
        $course = Course::with('lessons')->findOrFail($course);

        return Inertia::render('Admin/Courses/Edit', [
            'course' => $course->only(['id', 'slug', 'title', 'summary', 'description', 'cover_image', 'price', 'is_published', 'sort_order']),
            'lessons' => $course->lessons->map(fn (CourseLesson $l) => $l->only([
                'id', 'module_title', 'title', 'body', 'video_url', 'audio_url', 'duration_minutes', 'position', 'is_preview',
            ]))->values(),
        ]);
    }

    public function update(Request $request, int $course): RedirectResponse
    {
        $course = Course::findOrFail($course);
        $data = $this->validateCourse($request, $course);
        $data['slug'] = $this->uniqueSlug($data['slug'] ?? $course->slug, $data['title'], $course->id);

        $before = $course->only(['price', 'is_published']);
        $course->update($data);
        AuditLog::log('course.updated', Auth::id(), Course::class, $course->id, $before, $course->only(['price', 'is_published']));

        return back()->with('success', 'Course saved.');
    }

    public function destroy(int $course): RedirectResponse
    {
        $course = Course::withCount('enrollments')->findOrFail($course);

        // Paid students keep access to what they bought: unpublish instead.
        if ($course->enrollments_count > 0) {
            return back()->withErrors(['course' => 'This course has students. Unpublish it instead of deleting it.']);
        }

        AuditLog::log('course.deleted', Auth::id(), Course::class, $course->id, ['title' => $course->title], []);
        $course->delete();

        return redirect()->route('admin.courses.index')->with('success', 'Course deleted.');
    }

    public function storeLesson(Request $request, int $course): RedirectResponse
    {
        $course = Course::findOrFail($course);
        $data = $this->validateLesson($request);
        $data['position'] ??= (int) $course->lessons()->max('position') + 1;

        $course->lessons()->create($data);

        return back()->with('success', 'Lesson added.');
    }

    public function updateLesson(Request $request, int $course, int $lesson): RedirectResponse
    {
        $lesson = CourseLesson::where('course_id', $course)->findOrFail($lesson);
        $lesson->update($this->validateLesson($request));

        return back()->with('success', 'Lesson saved.');
    }

    public function destroyLesson(int $course, int $lesson): RedirectResponse
    {
        CourseLesson::where('course_id', $course)->findOrFail($lesson)->delete();

        return back()->with('success', 'Lesson removed.');
    }

    private function validateCourse(Request $request, ?Course $course = null): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:255'],
            'slug' => ['nullable', 'string', 'max:120', 'alpha_dash', Rule::unique('courses', 'slug')->ignore($course?->id)],
            'summary' => ['nullable', 'string', 'max:500'],
            'description' => ['nullable', 'string', 'max:20000'],
            'cover_image' => ['nullable', 'url:https', 'max:500'],
            'price' => ['required', 'numeric', 'min:0', 'max:10000'],
            'is_published' => ['boolean'],
            'sort_order' => ['nullable', 'integer', 'min:0'],
        ]);
        $data['is_published'] = (bool) ($data['is_published'] ?? false);
        $data['sort_order'] = (int) ($data['sort_order'] ?? 0);

        return $data;
    }

    private function validateLesson(Request $request): array
    {
        $data = $request->validate([
            'module_title' => ['nullable', 'string', 'max:255'],
            'title' => ['required', 'string', 'max:255'],
            'body' => ['nullable', 'string', 'max:100000'],
            // https only: the player embeds these on an https page.
            'video_url' => ['nullable', 'url:https', 'max:500'],
            'audio_url' => ['nullable', 'url:https', 'max:500'],
            'duration_minutes' => ['nullable', 'integer', 'min:1', 'max:600'],
            'position' => ['nullable', 'integer', 'min:0'],
            'is_preview' => ['boolean'],
        ]);
        $data['is_preview'] = (bool) ($data['is_preview'] ?? false);

        return $data;
    }

    private function uniqueSlug(?string $wanted, string $title, ?int $ignoreId = null): string
    {
        $base = Str::slug($wanted ?: $title) ?: 'course';
        $slug = $base;
        $i = 2;
        while (Course::where('slug', $slug)->when($ignoreId, fn ($q) => $q->where('id', '!=', $ignoreId))->exists()) {
            $slug = $base.'-'.$i++;
        }

        return $slug;
    }
}

<?php

namespace App\Services;

use App\Exceptions\InsufficientBalanceException;
use App\Models\Course;
use App\Models\CourseEnrollment;
use App\Models\CourseLesson;
use App\Models\CourseLessonProgress;
use App\Models\User;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Enrolment and progress for courses. The single place a course is paid for,
 * so the web, and later the WhatsApp lesson flow, charge the same way.
 */
class CourseService
{
    /**
     * Enrol a user, charging the wallet for a paid course.
     *
     * Idempotent: enrolling twice returns the existing enrolment and never
     * charges again. The user row is locked for the balance check and debit,
     * and the unique (user_id, course_id) index settles a double-submit race.
     *
     * @throws InsufficientBalanceException
     */
    public function enroll(User $user, Course $course): CourseEnrollment
    {
        if (! $course->is_published) {
            throw new \DomainException('This course is not available.');
        }

        $existing = $course->enrollmentFor($user);
        if ($existing) {
            return $existing;
        }

        $price = (float) $course->price;

        try {
            $enrollment = DB::transaction(function () use ($user, $course, $price): CourseEnrollment {
                $locked = User::lockForUpdate()->findOrFail($user->id);

                // Re-check under the lock: a parallel request may have enrolled
                // (and charged) between the check above and here.
                $already = CourseEnrollment::where('user_id', $locked->id)->where('course_id', $course->id)->first();
                if ($already) {
                    return $already;
                }

                if ($price > 0 && (float) $locked->balance < $price) {
                    throw new InsufficientBalanceException(
                        'Insufficient balance for this course.',
                        (float) $locked->balance,
                        $price,
                    );
                }

                $enrollment = CourseEnrollment::create([
                    'user_id' => $locked->id,
                    'course_id' => $course->id,
                    'price_paid' => $price,
                ]);

                if ($price > 0 && ! $locked->deductBalance($price, null, "Course: {$course->title}")) {
                    throw new \RuntimeException('Course charge failed inside transaction.');
                }

                return $enrollment;
            });
        } catch (UniqueConstraintViolationException) {
            // Lost a race with an identical request; that one charged.
            return CourseEnrollment::where('user_id', $user->id)->where('course_id', $course->id)->firstOrFail();
        }

        if ($enrollment->wasRecentlyCreated) {
            $this->announce($user, $course, $enrollment);
        }

        return $enrollment;
    }

    /** Mark a lesson done; completes the enrolment when it was the last one. */
    public function completeLesson(CourseEnrollment $enrollment, CourseLesson $lesson): void
    {
        if ($lesson->course_id !== $enrollment->course_id) {
            throw new \DomainException('Lesson does not belong to this course.');
        }

        try {
            CourseLessonProgress::firstOrCreate(
                ['course_enrollment_id' => $enrollment->id, 'course_lesson_id' => $lesson->id],
                ['completed_at' => now()],
            );
        } catch (UniqueConstraintViolationException) {
            // Double click: already recorded.
        }

        if ($enrollment->completed_at !== null) {
            return;
        }

        $total = CourseLesson::where('course_id', $enrollment->course_id)->count();
        $done = $enrollment->progress()->count();

        if ($total > 0 && $done >= $total) {
            $enrollment->update(['completed_at' => now()]);

            NotificationService::notify(
                $enrollment->user_id,
                'course_completed',
                'Course completed 🎓',
                "You finished \"{$enrollment->course->title}\". Ready to put it into practice? A 1-week sponsored advert is the fastest next step.",
                ['course_id' => $enrollment->course_id],
            );
        }
    }

    /** @return array{done:int,total:int,percent:int} */
    public function progress(CourseEnrollment $enrollment): array
    {
        $total = CourseLesson::where('course_id', $enrollment->course_id)->count();
        $done = $enrollment->progress()->count();

        return [
            'done' => $done,
            'total' => $total,
            'percent' => $total > 0 ? (int) floor(min(100, $done / $total * 100)) : 0,
        ];
    }

    private function announce(User $user, Course $course, CourseEnrollment $enrollment): void
    {
        try {
            NotificationService::notify(
                $user->id,
                'course_enrolled',
                'You\'re enrolled 🎉',
                "Welcome to \"{$course->title}\". Your first lesson is ready.",
                ['course_id' => $course->id],
            );

            if ((float) $enrollment->price_paid > 0) {
                NotificationService::notifyAdmins(
                    'admin_course_enrollment',
                    'New course sale',
                    "{$user->name} paid {$enrollment->price_paid} for \"{$course->title}\".",
                    ['course_id' => $course->id, 'user_id' => $user->id],
                );
            }
        } catch (\Throwable $e) {
            // The enrolment and charge are committed; a notification failure
            // must not turn into an error page that invites a second attempt.
            Log::warning('Course enrolment notification failed', ['enrollment_id' => $enrollment->id, 'message' => $e->getMessage()]);
        }
    }
}

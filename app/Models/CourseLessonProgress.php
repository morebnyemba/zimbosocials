<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CourseLessonProgress extends Model
{
    protected $table = 'course_lesson_progress';

    protected $fillable = ['course_enrollment_id', 'course_lesson_id', 'completed_at'];

    protected $casts = ['completed_at' => 'datetime'];

    public function enrollment(): BelongsTo
    {
        return $this->belongsTo(CourseEnrollment::class, 'course_enrollment_id');
    }
}

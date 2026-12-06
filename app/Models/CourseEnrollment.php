<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CourseEnrollment extends Model
{
    protected $fillable = ['user_id', 'course_id', 'price_paid', 'completed_at'];

    protected $casts = [
        'price_paid' => 'decimal:2',
        'completed_at' => 'datetime',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function progress(): HasMany
    {
        return $this->hasMany(CourseLessonProgress::class);
    }

    /** @return array<int, int> ids of lessons this enrollment has completed */
    public function completedLessonIds(): array
    {
        return $this->progress()->pluck('course_lesson_id')->map(fn ($id) => (int) $id)->all();
    }
}

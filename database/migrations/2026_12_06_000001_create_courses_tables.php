<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Courses ("Monetisation Academy"): a course is an ordered list of lessons,
 * optionally grouped under a module heading. Modules are a label on the lesson
 * rather than their own table: they only ever group and order, so a table
 * would add joins without adding behaviour.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('courses', function (Blueprint $table): void {
            $table->id();
            $table->string('slug', 120)->unique();
            $table->string('title');
            $table->string('summary', 500)->nullable();
            $table->text('description')->nullable();
            $table->string('cover_image', 500)->nullable();
            $table->decimal('price', 10, 2)->default(0);   // 0 = free
            $table->boolean('is_published')->default(false);
            $table->unsignedInteger('sort_order')->default(0);
            $table->timestamps();

            $table->index(['is_published', 'sort_order']);
        });

        Schema::create('course_lessons', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->string('module_title')->nullable();
            $table->string('title');
            $table->longText('body')->nullable();
            $table->string('video_url', 500)->nullable();
            $table->string('audio_url', 500)->nullable();
            $table->unsignedSmallInteger('duration_minutes')->nullable();
            $table->unsignedInteger('position')->default(0);
            $table->boolean('is_preview')->default(false); // readable before enrolling
            $table->timestamps();

            $table->index(['course_id', 'position']);
        });

        Schema::create('course_enrollments', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->decimal('price_paid', 10, 2)->default(0);
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            // Also the double-charge guard: a second enrol for the same course
            // fails on this index inside the payment transaction.
            $table->unique(['user_id', 'course_id']);
        });

        Schema::create('course_lesson_progress', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('course_enrollment_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_lesson_id')->constrained()->cascadeOnDelete();
            $table->timestamp('completed_at');
            $table->timestamps();

            $table->unique(['course_enrollment_id', 'course_lesson_id'], 'course_progress_unique');
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_lesson_progress');
        Schema::dropIfExists('course_enrollments');
        Schema::dropIfExists('course_lessons');
        Schema::dropIfExists('courses');
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

/**
 * Seeds the two starter courses ($25 each) with full lesson content.
 *
 * A data migration rather than a seeder so it lands in production on the next
 * deploy. Courses go in UNPUBLISHED for a review pass in the admin before they
 * are sold. Idempotent by slug: a course that already exists (e.g. edited in
 * the admin) is never touched. Plain query builder, not models, so later model
 * changes can't break this migration.
 */
return new class extends Migration
{
    private const FILES = ['social-media-marketing', 'ai-video-making'];

    public function up(): void
    {
        foreach (self::FILES as $file) {
            $course = require database_path("data/courses/{$file}.php");

            if (DB::table('courses')->where('slug', $course['slug'])->exists()) {
                continue;
            }

            DB::transaction(function () use ($course): void {
                $now = now();
                $courseId = DB::table('courses')->insertGetId([
                    'slug' => $course['slug'],
                    'title' => $course['title'],
                    'summary' => $course['summary'],
                    'description' => $course['description'],
                    'cover_image' => null,
                    'price' => $course['price'],
                    'is_published' => false,
                    'sort_order' => $course['sort_order'],
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);

                foreach ($course['lessons'] as $i => $lesson) {
                    DB::table('course_lessons')->insert([
                        'course_id' => $courseId,
                        'module_title' => $lesson['module_title'],
                        'title' => $lesson['title'],
                        'body' => trim($lesson['body']),
                        'video_url' => null,
                        'audio_url' => null,
                        'duration_minutes' => $lesson['duration_minutes'],
                        'position' => $i + 1,
                        'is_preview' => $lesson['is_preview'] ?? false,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            });
        }
    }

    public function down(): void
    {
        foreach (self::FILES as $file) {
            $slug = (require database_path("data/courses/{$file}.php"))['slug'];
            $id = DB::table('courses')->where('slug', $slug)->value('id');

            // Never delete a course someone has paid for.
            if ($id && ! DB::table('course_enrollments')->where('course_id', $id)->exists()) {
                DB::table('courses')->where('id', $id)->delete();
            }
        }
    }
};

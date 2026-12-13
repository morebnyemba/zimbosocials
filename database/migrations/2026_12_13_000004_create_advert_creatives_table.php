<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * The AI video pipeline for advert bookings that include a video.
 *
 * One row is one CONCEPT at one VERSION: Gemini drafts the script and shot
 * list, an admin approves it, Claude (in a claude.ai chat, through the
 * ZimboSocials Studio connector) produces and edits the video, and an admin
 * reviews the result. The finished file lives on the private disk only — it
 * is never handed to the customer by this pipeline.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('advert_creatives', function (Blueprint $table) {
            $table->id();
            $table->foreignId('advert_booking_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('concept')->default(1);
            $table->unsignedSmallInteger('version')->default(1);
            $table->string('status', 32)->default('drafting')->index();

            $table->json('script')->nullable();
            $table->text('guidance')->nullable();
            $table->string('draft_model', 64)->nullable();
            $table->text('draft_error')->nullable();

            $table->foreignId('approved_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('approved_at')->nullable();

            $table->foreignId('claimed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('claimed_at')->nullable();

            $table->string('video_path')->nullable();
            $table->string('video_mime', 64)->nullable();
            $table->unsignedBigInteger('video_bytes')->nullable();
            $table->text('source_url')->nullable();
            $table->text('flow_url')->nullable();
            $table->unsignedInteger('credits_used')->nullable();
            $table->text('producer_notes')->nullable();
            $table->text('problem')->nullable();
            $table->timestamp('submitted_at')->nullable();

            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('review_notes')->nullable();

            $table->timestamps();

            $table->unique(['advert_booking_id', 'concept', 'version']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('advert_creatives');
    }
};

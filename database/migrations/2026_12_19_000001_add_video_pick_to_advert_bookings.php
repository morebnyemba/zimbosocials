<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Plans with more than one video concept (1 month: "pick from 2") let the
 * customer choose which approved script we produce. These track that choice:
 * when we asked, whether the WhatsApp message actually went out (it can't
 * outside the 24h service window), and who chose (customer or team).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->timestamp('video_pick_requested_at')->nullable();
            $table->timestamp('video_pick_sent_at')->nullable();
            $table->timestamp('video_picked_at')->nullable();
            $table->string('video_picked_via', 16)->nullable(); // whatsapp | web | team
        });
    }

    public function down(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->dropColumn(['video_pick_requested_at', 'video_pick_sent_at', 'video_picked_at', 'video_picked_via']);
        });
    }
};

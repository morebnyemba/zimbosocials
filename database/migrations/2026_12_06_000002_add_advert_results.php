<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Campaign results for sponsored adverts. Each row is a snapshot at a point in
 * time (mid-campaign update, final report), so progress can be shown over the
 * run and a later Meta Marketing API sync can append rows with
 * source = 'meta_api' without changing the shape.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->timestamp('started_at')->nullable()->after('status');
            $table->timestamp('ends_at')->nullable()->after('started_at');
            // For the future automatic sync: the campaign in our ad account.
            $table->string('meta_campaign_id', 64)->nullable()->after('ends_at');
        });

        Schema::create('advert_results', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('advert_booking_id')->constrained()->cascadeOnDelete();
            $table->unsignedInteger('reach')->nullable();
            $table->unsignedInteger('impressions')->nullable();
            $table->unsignedInteger('clicks')->nullable();
            $table->unsignedInteger('messages')->nullable();    // conversations started
            // Ad budget actually spent. Admin-only: the package price includes
            // the budget, so price minus spend is our margin on the booking.
            $table->decimal('spend', 10, 2)->nullable();
            $table->text('notes')->nullable();                   // shown to the customer
            $table->string('source', 16)->default('manual');     // manual | meta_api
            $table->foreignId('recorded_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('captured_at');
            $table->timestamps();

            $table->index(['advert_booking_id', 'captured_at']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('advert_results');
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->dropColumn(['started_at', 'ends_at', 'meta_campaign_id']);
        });
    }
};

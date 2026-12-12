<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Guest checkout: a booking can now exist before it is paid for. It is created
 * as 'awaiting_payment' alongside the Paynow deposit that funds it, and becomes
 * 'pending_setup' once that deposit is credited (see AdvertCheckoutService).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->foreignId('payment_transaction_id')->nullable()->after('payment_charges')
                ->constrained('transactions')->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table): void {
            $table->dropConstrainedForeignId('payment_transaction_id');
        });
    }
};

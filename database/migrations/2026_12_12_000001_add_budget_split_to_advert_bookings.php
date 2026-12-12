<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Records how each advert payment splits: the total Meta ad budget (including
 * any extra daily budget the customer added), the payment charges passed on
 * at cost (DSTW, card, tax), and the total fee (payment charges + our
 * management fee). The team sets the campaign budget from ad_budget, so it has to be
 * stored at booking time rather than recomputed from a config that changes.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table) {
            $table->decimal('ad_budget', 10, 2)->nullable()->after('total');
            $table->decimal('extra_budget_per_day', 10, 2)->default(0)->after('ad_budget');
            $table->decimal('fee', 10, 2)->nullable()->after('extra_budget_per_day');
            $table->decimal('payment_charges', 10, 2)->nullable()->after('fee');
        });
    }

    public function down(): void
    {
        Schema::table('advert_bookings', function (Blueprint $table) {
            $table->dropColumn(['ad_budget', 'extra_budget_per_day', 'fee', 'payment_charges']);
        });
    }
};

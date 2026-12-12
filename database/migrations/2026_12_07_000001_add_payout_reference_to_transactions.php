<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Proof that a manual withdrawal was actually paid: the EcoCash/bank/InnBucks
 * reference the admin sent the money with. Indexed so a disputed payout can
 * be looked up by the code on the marketer's SMS.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->string('payout_reference', 120)->nullable()->after('reference');
            $table->index('payout_reference');
        });
    }

    public function down(): void
    {
        Schema::table('transactions', function (Blueprint $table) {
            $table->dropIndex(['payout_reference']);
            $table->dropColumn('payout_reference');
        });
    }
};

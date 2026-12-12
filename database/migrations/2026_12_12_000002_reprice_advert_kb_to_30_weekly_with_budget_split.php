<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Adverts repriced to a $30/week anchor ($7 / $16 / $30 / $100), each split
 * into ad budget (paid to Meta, at least $2 a day) and management &
 * transaction charges, with an optional extra daily budget. The assistant quotes the
 * "Sponsored adverts" KB entry verbatim, so its package list must match.
 *
 * Replaces the whole package block rather than single prices, so it also
 * adds the budget split and the add-budget offer.
 */
return new class extends Migration
{
    private const TITLE = 'Sponsored adverts';

    public const BLOCK = "Pick the run that suits you. Our pricing is fully transparent: every price shows what goes to Meta as *ad budget* (at least \$2 a day), what goes on *payment charges* (DSTW 15.5%, card fee and tax, passed on at cost) and what we keep as *our management fee*:\n• *\$7* — 1 day: \$3 ad budget + \$1.97 payment charges + \$2.03 our fee. A quick test, we boost a post you have\n• *\$16* — 3 days: \$6 ad budget (\$2/day) + \$2.64 payment charges + \$7.36 our fee. 🎬 *Includes an AI video advert*, most people start here\n• *\$30* — 1 week: \$15 ad budget (\$2.14/day) + \$4.35 payment charges + \$10.65 our fee. 🎬 Video + a progress update partway through\n• *\$100* — 1 month: \$60 ad budget (\$2/day) + \$12.90 payment charges + \$27.10 our fee. 🎬 Video (pick from 2 concepts) + priority setup + a progress update + a wrap-up summary\n\nWant more reach? Add +\$1, +\$2, +\$3, +\$5 or +\$10 a day of extra ad budget to any package. Each extra \$1 costs \$1.30, with DSTW, card and management charges included. You see the exact new total before you pay.";

    public function up(): void
    {
        if (! Schema::hasTable('whatsapp_knowledge_base')) {
            return;
        }

        $row = DB::table('whatsapp_knowledge_base')->where('title', self::TITLE)->first();
        if (! $row || ! is_string($row->answer)) {
            return;
        }

        // Callback, not a replacement string: the block's "$7" would read as a backreference.
        $answer = preg_replace_callback('/Pick the run that suits you.*?(?=\n\nJust pick)/su', fn () => self::BLOCK, $row->answer, 1, $count);
        if (! $count) {
            return; // edited by hand since; leave it for an admin
        }

        DB::table('whatsapp_knowledge_base')->where('id', $row->id)->update([
            'answer' => $answer,
            'keywords' => preg_replace('/\b6 14 25( 42)? (65|80)\b/', '7 16 30 100 budget per day extra budget', (string) $row->keywords),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // No-op: prices only move forward.
    }
};

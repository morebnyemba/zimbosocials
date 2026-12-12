<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * The 1-day ($7) and 3-day ($16) plans were retired: only 1 week ($30) and
 * 1 month ($100) are sold. The assistant quotes the "Sponsored adverts" KB
 * entry verbatim, so the package block must drop the retired lines.
 */
return new class extends Migration
{
    private const TITLE = 'Sponsored adverts';

    public const BLOCK = "Pick the run that suits you. Our pricing is fully transparent: every price shows what goes to Meta as *ad budget* (at least \$2 a day), what goes on *payment charges* (DSTW 15.5%, card fee and tax, passed on at cost) and what we keep as *our management fee*:\n• *\$30* — 1 week: \$15 ad budget (\$2.14/day) + \$4.35 payment charges + \$10.65 our fee. 🎬 *Includes an AI video advert* + a progress update partway through. Most people start here\n• *\$100* — 1 month: \$60 ad budget (\$2/day) + \$12.90 payment charges + \$27.10 our fee. 🎬 Video (pick from 2 concepts) + priority setup + a progress update + a wrap-up summary\n\nWant more reach? Add +\$1, +\$2, +\$3, +\$5 or +\$10 a day of extra ad budget to either package. Each extra \$1 costs \$1.30, with DSTW, card and management charges included. You see the exact new total before you pay.";

    public function up(): void
    {
        if (! Schema::hasTable('whatsapp_knowledge_base')) {
            return;
        }

        $row = DB::table('whatsapp_knowledge_base')->where('title', self::TITLE)->first();
        if (! $row || ! is_string($row->answer)) {
            return;
        }

        // Callback, not a replacement string: "$30" would read as a backreference.
        $answer = preg_replace_callback('/Pick the run that suits you.*?(?=\n\nJust pick)/su', fn () => self::BLOCK, $row->answer, 1, $count);
        if (! $count) {
            return; // edited by hand since; leave it for an admin
        }

        DB::table('whatsapp_knowledge_base')->where('id', $row->id)->update([
            'answer' => $answer,
            'keywords' => str_replace('day 3 days week month package 7 16 30 100', 'week month package 30 100', (string) $row->keywords),
            'updated_at' => now(),
        ]);
    }

    public function down(): void
    {
        // No-op: re-add a plan to config and write a new KB migration instead.
    }
};

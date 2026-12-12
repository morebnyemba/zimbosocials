<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** The assistant quotes the KB verbatim, so retired plans must not be in it. */
class AdvertKbWeekMonthOnlyTest extends TestCase
{
    use RefreshDatabase;

    public function test_kb_lists_only_the_week_and_month(): void
    {
        $answer = (string) DB::table('whatsapp_knowledge_base')->where('title', 'Sponsored adverts')->value('answer');

        $this->assertStringContainsString('*$30* — 1 week', $answer);
        $this->assertStringContainsString('*$100* — 1 month', $answer);
        $this->assertStringNotContainsString('*$7*', $answer);
        $this->assertStringNotContainsString('*$16*', $answer);
        $this->assertStringContainsString('Just pick', $answer);
    }
}

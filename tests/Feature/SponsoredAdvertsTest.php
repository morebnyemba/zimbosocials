<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\WhatsAppAccount;
use App\Models\WhatsAppKnowledge;
use App\Models\WhatsAppMessage;
use App\WhatsApp\Intent\KnowledgeBase;
use App\WhatsApp\Routing\MessageRouter;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

/**
 * Sponsored adverts are a first-class offering: the very first thing a new
 * contact hears mentions them, and the weekly packages are grounded in the
 * knowledge base so the assistant never has to invent a price.
 */
class SponsoredAdvertsTest extends TestCase
{
    use RefreshDatabase;

    private const PHONE = '263779998888';

    private function msg(string $text): array
    {
        return [
            'from' => self::PHONE,
            'wa_message_id' => 'wamid.'.uniqid('', true),
            'type' => 'text',
            'text' => $text,
            'interactive_id' => null,
            'name' => 'Tarisai',
            'timestamp' => time(),
            'raw' => [],
        ];
    }

    public function test_the_advert_packages_are_seeded_by_migration(): void
    {
        $entry = WhatsAppKnowledge::where('title', 'Sponsored adverts')->first();

        $this->assertNotNull($entry, 'the sponsored adverts KB entry should ship with the migration');
        // Assert against the live config rather than hardcoded figures — this
        // broke on every reprice otherwise (three times in one session).
        foreach (config('adverts.packages') as $key => $pkg) {
            $this->assertStringContainsString((string) (int) $pkg['price'], (string) $entry->answer);

            // Transparency: the KB must state each package's real split, so a
            // change to funding costs or budgets can't leave it quoting stale
            // payment charges or management fees.
            $q = AdvertBooking::quote($key);
            $this->assertStringContainsString('$'.number_format($q['payment_charges'], 2).' payment charges', (string) $entry->answer, $key);
            $this->assertStringContainsString('$'.number_format($q['management_fee'], 2).' our fee', (string) $entry->answer, $key);
        }
        $perDollar = '$'.number_format(1 + (float) config('adverts.extra_budget.fee_rate'), 2);
        $this->assertStringContainsString("Each extra \$1 costs {$perDollar}", (string) $entry->answer);
        $this->assertTrue((bool) $entry->status);
    }

    public function test_advert_questions_find_the_packages_in_the_knowledge_base(): void
    {
        $kb = app(KnowledgeBase::class);

        foreach (['sponsored adverts', 'how much to advertise on facebook', 'I want more customers ads'] as $query) {
            $hits = $kb->search($query, 3);
            $titles = collect($hits)->pluck('title')->all();
            $this->assertContains('Sponsored adverts', $titles, "KB should surface adverts for: {$query}");
        }
    }

    public function test_first_contact_greeting_mentions_sponsored_adverts(): void
    {
        // Brand-new number sending a plain greeting → deterministic intro.
        app(MessageRouter::class)->handle($this->msg('hi'), 'Tarisai');

        $out = WhatsAppMessage::where('wa_phone', self::PHONE)
            ->where('direction', 'out')->latest('id')->first();

        $this->assertNotNull($out);
        $this->assertStringContainsStringIgnoringCase('sponsored advert', (string) $out->body);
    }

    public function test_trust_and_delivery_entries_are_seeded(): void
    {
        foreach (['Are we legit', 'Order not delivered'] as $title) {
            $this->assertNotNull(
                WhatsAppKnowledge::where('title', $title)->first(),
                "the '{$title}' KB entry should ship with the migration"
            );
        }
    }

    public function test_legitimacy_worries_find_the_trust_answer(): void
    {
        $kb = app(KnowledgeBase::class);

        foreach (['is this legit', 'are you scammers', 'tanzwa nekubirwa'] as $query) {
            $titles = collect($kb->search($query, 3))->pluck('title')->all();
            $this->assertContains('Are we legit', $titles, "KB should reassure for: {$query}");
        }
    }

    public function test_undelivered_order_complaints_find_the_delivery_answer(): void
    {
        $kb = app(KnowledgeBase::class);

        foreach (['my order has not arrived', 'i paid but got nothing', 'where is my order'] as $query) {
            $titles = collect($kb->search($query, 3))->pluck('title')->all();
            $this->assertContains('Order not delivered', $titles, "KB should answer for: {$query}");
        }
    }

    /**
     * The welcome is deliberately SHORT now. The free-advice line and the list
     * of languages used to live here, but a company paragraph on message one is
     * what makes people stop replying — that detail is saved for when they ask.
     */
    public function test_first_contact_stays_brief(): void
    {
        app(MessageRouter::class)->handle($this->msg('hi'), 'Tarisai');

        $body = (string) WhatsAppMessage::where('wa_phone', self::PHONE)
            ->where('direction', 'out')->latest('id')->first()?->body;

        $this->assertStringNotContainsString('Ndebele', $body, 'the languages blurb belongs in a later reply, not the welcome');
        $this->assertLessThan(400, mb_strlen($body), 'the welcome should stay short');

        // Still says who answered and invites them straight into business.
        $this->assertStringContainsString(config('app.name'), $body);
        $this->assertStringContainsString('Grow your page', $body);
    }

    public function test_first_contact_still_invites_growth_orders_too(): void
    {
        app(MessageRouter::class)->handle($this->msg('hello'), 'Tarisai');

        $out = WhatsAppMessage::where('wa_phone', self::PHONE)
            ->where('direction', 'out')->latest('id')->first();

        $body = (string) $out?->body;
        $this->assertStringContainsStringIgnoringCase('followers', $body);
        // And the contact really was treated as first contact.
        $this->assertTrue(WhatsAppAccount::where('wa_phone', self::PHONE)->exists());
    }
}

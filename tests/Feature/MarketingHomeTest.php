<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\Course;
use App\Models\Service;
use App\Models\User;
use App\Services\PublicProofService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class MarketingHomeTest extends TestCase
{
    use RefreshDatabase;

    private function service(string $category, int $i = 1): void
    {
        Service::create([
            'name' => "Service {$i}", 'name_sn' => "Service {$i}",
            'description' => 'D', 'description_sn' => 'D',
            'category' => $category, 'type' => 'default', 'rate' => 1.25,
            'min_qty' => 100, 'max_qty' => 10000, 'is_active' => true,
            'is_dripfeed' => false, 'is_refill' => false, 'display_order' => $i,
        ]);
    }

    public function test_homepage_leads_with_advert_packages_and_published_courses(): void
    {
        $this->service('instagram', 1);
        $this->service('tiktok', 2);
        $this->service('tiktok', 3);
        Course::create(['slug' => 'live', 'title' => 'Live', 'price' => 0, 'is_published' => true]);
        Course::create(['slug' => 'draft', 'title' => 'Draft', 'price' => 0, 'is_published' => false]);

        $this->get(route('marketing.home'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Marketing/Home')
                ->has('packages', 2)
                ->has('packages.0', fn ($p) => $p->hasAll(['key', 'label', 'days', 'price', 'includes_video', 'blurb', 'image', 'recommended', 'quote', 'quotes']))
                ->has('courses', 1)
                ->where('courses.0.slug', 'live')
                ->has('platforms', 2)
                ->where('proof', [])
                ->missing('activityServices')
                ->where('contact.whatsapp', config('marketing.whatsapp_number'))
            );
    }

    public function test_advertising_page_lists_packages_with_server_prices(): void
    {
        $this->get(route('marketing.advertising'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Marketing/Advertising')
                ->has('packages', 2)
                ->where('packages.0.price', fn ($price) => (float) $price === AdvertBooking::priceFor('week1'))
                ->where('proof', [])
            );
    }

    public function test_proof_figures_stay_hidden_until_they_clear_their_minimum(): void
    {
        config(['marketing.proof_min.course_students' => 2]);
        $course = Course::create(['slug' => 'c', 'title' => 'C', 'price' => 0, 'is_published' => true]);
        $users = User::factory()->count(2)->create();

        $course->enrollments()->create(['user_id' => $users[0]->id, 'price_paid' => 0]);
        Cache::forget('marketing:proof:v1');
        $this->assertArrayNotHasKey('course_students', app(PublicProofService::class)->figures());

        $course->enrollments()->create(['user_id' => $users[1]->id, 'price_paid' => 0]);
        Cache::forget('marketing:proof:v1');
        $this->assertSame(2, app(PublicProofService::class)->figures()['course_students']);
    }
}

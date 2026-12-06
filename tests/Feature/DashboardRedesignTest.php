<?php

namespace Tests\Feature;

use App\Models\AdvertBooking;
use App\Models\Course;
use App\Models\CourseLesson;
use App\Models\User;
use App\Services\CourseService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Tests\TestCase;

class DashboardRedesignTest extends TestCase
{
    use RefreshDatabase;

    public function test_customer_dashboard_shows_their_adverts_without_spend_and_course_progress(): void
    {
        $user = User::factory()->create(['role' => 'user', 'account_type' => 'individual']);
        $other = User::factory()->create();

        $booking = AdvertBooking::create([
            'user_id' => $user->id, 'wa_phone' => '263771234567', 'package' => 'week1',
            'days' => 7, 'total' => 25, 'promoting' => 'my salon', 'status' => 'active',
        ]);
        $booking->results()->create(['reach' => 5000, 'clicks' => 120, 'spend' => 9.5, 'source' => 'manual', 'captured_at' => now()]);
        AdvertBooking::create([
            'user_id' => $other->id, 'wa_phone' => '263770000000', 'package' => 'day1',
            'days' => 1, 'total' => 6, 'status' => 'active',
        ]);

        $course = Course::create(['slug' => 'c1', 'title' => 'Course 1', 'price' => 0, 'is_published' => true]);
        $l1 = CourseLesson::create(['course_id' => $course->id, 'title' => 'L1', 'position' => 1]);
        CourseLesson::create(['course_id' => $course->id, 'title' => 'L2', 'position' => 2]);
        $enrollment = app(CourseService::class)->enroll($user, $course);
        app(CourseService::class)->completeLesson($enrollment, $l1);

        $this->actingAs($user)->get(route('dashboard'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Dashboard')
                ->has('campaigns', 1)
                ->where('campaigns.0.status', 'active')
                ->where('campaigns.0.results.reach', 5000)
                ->missing('campaigns.0.results.spend')
                ->has('learning', 1)
                ->where('learning.0.slug', 'c1')
                ->where('learning.0.done', 1)
                ->where('learning.0.total', 2)
                ->missing('myLeaderboardRanks')
            );
    }

    public function test_admin_dashboard_reports_advert_and_course_revenue_and_queues(): void
    {
        Cache::flush();
        $admin = User::factory()->create(['role' => 'admin']);
        $customer = User::factory()->create();
        AdvertBooking::create(['user_id' => $customer->id, 'wa_phone' => '1', 'package' => 'week1', 'days' => 7, 'total' => 25, 'status' => 'pending_setup']);
        AdvertBooking::create(['user_id' => $customer->id, 'wa_phone' => '1', 'package' => 'day3', 'days' => 3, 'total' => 14, 'status' => 'active']);
        AdvertBooking::create(['user_id' => $customer->id, 'wa_phone' => '1', 'package' => 'day1', 'days' => 1, 'total' => 6, 'status' => 'cancelled']);

        $this->actingAs($admin)->get(route('admin.dashboard'))
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->component('Admin/Dashboard')
                ->where('stats.pending_adverts', 1)
                ->where('stats.live_adverts', 1)
                ->where('stats.advert_month_revenue', fn ($v) => (float) $v === 39.0)
                ->where('stats.course_month_enrollments', 0)
            );
    }
}

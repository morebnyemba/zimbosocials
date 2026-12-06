<?php

namespace App\Services;

use App\Models\AdvertBooking;
use App\Models\AdvertResult;
use App\Models\CourseEnrollment;
use App\Models\Order;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;

/**
 * Social proof for the public site, computed from real records only.
 *
 * Replaces the old homepage "LIVE ORDERS" ticker (real service names paired
 * with random Zimbabwean first names), the hard-coded testimonials and the
 * fixed "Trusted by 5,000+ creators" line. Each figure is returned only once
 * it clears a minimum (config/marketing.php), so a young business never
 * advertises "3 campaigns run": the block simply doesn't show until the
 * number is worth showing.
 */
class PublicProofService
{
    /** @return array<string, int> only the figures that clear their minimum */
    public function figures(): array
    {
        return Cache::remember('marketing:proof:v1', now()->addMinutes(15), function (): array {
            $raw = [
                'orders_delivered' => Order::where('status', 'completed')->count(),
                'campaigns_run' => AdvertBooking::whereIn('status', ['active', 'completed'])->count(),
                'people_reached' => $this->peopleReached(),
                'course_students' => CourseEnrollment::count(),
            ];

            $min = (array) config('marketing.proof_min', []);

            return array_filter(
                $raw,
                fn (int $value, string $key) => $value > 0 && $value >= (int) ($min[$key] ?? PHP_INT_MAX),
                ARRAY_FILTER_USE_BOTH,
            );
        });
    }

    /**
     * Total reach across campaigns, counting each campaign once at its best
     * snapshot (snapshots are cumulative, so summing them would double count).
     */
    private function peopleReached(): int
    {
        $perBooking = AdvertResult::query()
            ->select('advert_booking_id', DB::raw('MAX(reach) as best'))
            ->whereNotNull('reach')
            ->groupBy('advert_booking_id');

        return (int) DB::query()->fromSub($perBooking, 'r')->sum('best');
    }
}

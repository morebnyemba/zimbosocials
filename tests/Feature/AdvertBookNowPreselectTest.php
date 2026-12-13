<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

/** "Book now" on a public plan card opens the web form with that plan already picked. */
class AdvertBookNowPreselectTest extends TestCase
{
    use RefreshDatabase;

    public function test_a_known_plan_and_extra_budget_are_preselected(): void
    {
        $this->get(route('advertise.index', ['package' => 'month1', 'extra' => 2]))
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page
                ->where('preselect.package', 'month1')
                ->where('preselect.extra', 2));
    }

    public function test_an_unknown_plan_or_bad_budget_is_ignored(): void
    {
        $this->get(route('advertise.index', ['package' => 'day1']))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('preselect', null));

        $this->get(route('advertise.index', ['package' => 'week1', 'extra' => 7.5]))
            ->assertInertia(fn (AssertableInertia $page) => $page->where('preselect.package', 'week1')->where('preselect.extra', 0));
    }
}

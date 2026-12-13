<?php

namespace App\Mcp\Tools;

use App\Models\AdvertCreative;
use App\Services\AdvertStudio;
use Laravel\Mcp\Request;
use Laravel\Mcp\Server\Tool;

/** Shared lookups for the Studio tools. The route already limits callers to admins. */
abstract class StudioTool extends Tool
{
    public function __construct(protected AdvertStudio $studio) {}

    protected function userId(Request $request): int
    {
        return (int) $request->user()?->getAuthIdentifier();
    }

    protected function job(Request $request): ?AdvertCreative
    {
        $id = (int) $request->get('job_id');

        return $id > 0
            ? AdvertCreative::with('booking')->where('status', '!=', 'superseded')->find($id)
            : null;
    }
}

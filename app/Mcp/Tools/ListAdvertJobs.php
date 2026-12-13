<?php

namespace App\Mcp\Tools;

use App\Models\AdvertCreative;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[IsReadOnly]
class ListAdvertJobs extends StudioTool
{
    protected string $name = 'list_advert_jobs';

    protected string $description = 'List advert video jobs waiting to be produced: approved scripts, videos sent back for changes, and jobs you already claimed.';

    public function handle(Request $request): Response
    {
        $jobs = $this->studio->openJobs($this->userId($request))->map(fn (AdvertCreative $c) => [
            'job_id' => $c->id,
            'advert_booking_id' => $c->advert_booking_id,
            'concept' => $c->concept,
            'version' => $c->version,
            'status' => $c->claimIsStale() ? 'approved (previous claim expired)' : $c->status,
            'title' => $c->script['title'] ?? null,
            'package' => $c->booking?->packageLabel(),
            'approved_at' => $c->approved_at?->toIso8601String(),
            'paid_at' => $c->booking?->created_at?->toIso8601String(),
        ])->values();

        return $jobs->isEmpty()
            ? Response::text('No advert video jobs are waiting. Drafts appear here once an admin approves them.')
            : Response::json(['jobs' => $jobs]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [];
    }
}

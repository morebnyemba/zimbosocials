<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Tools\Annotations\IsIdempotent;

#[IsIdempotent]
class ClaimAdvertJob extends StudioTool
{
    protected string $name = 'claim_advert_job';

    protected string $description = 'Claim an advert video job before generating anything, so nobody else produces it at the same time. Safe to call again on a job you already claimed.';

    public function handle(Request $request): Response
    {
        $request->validate(['job_id' => ['required', 'integer', 'min:1']]);

        $job = $this->job($request);
        if (! $job) {
            return Response::error('No job with that id. Use list_advert_jobs.');
        }

        $error = $this->studio->claim($job, $this->userId($request));

        return $error
            ? Response::error($error)
            : Response::text("Claimed job {$job->id}. It is yours for ".config('adverts.studio.claim_ttl_hours', 6)
                .' hours. Produce it, then call submit_advert_video (or report_advert_problem).');
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'job_id' => $schema->integer()->description('The job_id from list_advert_jobs.')->required(),
        ];
    }
}

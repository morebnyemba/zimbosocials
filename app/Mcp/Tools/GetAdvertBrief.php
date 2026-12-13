<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[IsReadOnly]
class GetAdvertBrief extends StudioTool
{
    protected string $name = 'get_advert_brief';

    protected string $description = 'Get the approved script, shot list, admin notes and production rules for one advert video job.';

    public function handle(Request $request): Response
    {
        $request->validate(['job_id' => ['required', 'integer', 'min:1']]);

        $job = $this->job($request);
        if (! $job || $job->script === null || in_array($job->status, ['drafting', 'draft_ready', 'draft_failed'], true)) {
            return Response::error('No approved job with that id. Use list_advert_jobs.');
        }

        return Response::json($this->studio->brief($job));
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'job_id' => $schema->integer()->description('The job_id from list_advert_jobs.')->required(),
        ];
    }
}

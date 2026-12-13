<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;

class ReportAdvertProblem extends StudioTool
{
    protected string $name = 'report_advert_problem';

    protected string $description = 'Give a claimed job back because it cannot be finished (a generation failed, the script cannot be produced as written, the brief is unsafe or unclear). Admins are told and can fix the script and re-approve it.';

    public function handle(Request $request): Response
    {
        $data = $request->validate([
            'job_id' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'min:5', 'max:2000'],
        ]);

        $job = $this->job($request);
        if (! $job) {
            return Response::error('No job with that id. Use list_advert_jobs.');
        }

        $error = $this->studio->reportProblem($job, $this->userId($request), $data['reason']);

        return $error ? Response::error($error) : Response::text("Job {$job->id} handed back to the admins with your reason.");
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'job_id' => $schema->integer()->description('The job you claimed.')->required(),
            'reason' => $schema->string()->description('What went wrong and what would unblock it.')->required(),
        ];
    }
}

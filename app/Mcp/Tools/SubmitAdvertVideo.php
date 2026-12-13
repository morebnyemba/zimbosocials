<?php

namespace App\Mcp\Tools;

use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;

class SubmitAdvertVideo extends StudioTool
{
    protected string $name = 'submit_advert_video';

    protected string $description = 'Hand in the finished video for a job you claimed. Give a direct https download link to the final video file (MP4, MOV or WebM) from ElevenLabs; the server downloads it right away, so the link only has to work for a minute. The video goes to an admin for review, never to the customer.';

    public function handle(Request $request): Response
    {
        $data = $request->validate([
            'job_id' => ['required', 'integer', 'min:1'],
            'video_url' => ['required', 'string', 'max:4000'],
            'flow_url' => ['nullable', 'string', 'max:4000'],
            'credits_used' => ['nullable', 'integer', 'min:0', 'max:10000000'],
            'notes' => ['nullable', 'string', 'max:4000'],
        ]);

        $job = $this->job($request);
        if (! $job) {
            return Response::error('No job with that id. Use list_advert_jobs.');
        }

        $error = $this->studio->submitFromUrl(
            $job,
            $this->userId($request),
            $data['video_url'],
            $data['flow_url'] ?? null,
            isset($data['credits_used']) ? (int) $data['credits_used'] : null,
            $data['notes'] ?? null,
        );

        return $error
            ? Response::error($error)
            : Response::text("Video saved for job {$job->id} and sent to an admin for review. Do not send it to anyone else.");
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'job_id' => $schema->integer()->description('The job you claimed.')->required(),
            'video_url' => $schema->string()->description('Direct https download link to the final video file.')->required(),
            'flow_url' => $schema->string()->description('Link to the ElevenLabs flow/canvas the video was made in, so an admin can open and tweak it.'),
            'credits_used' => $schema->integer()->description('ElevenLabs credits spent on this job, all attempts included.'),
            'notes' => $schema->string()->description('Anything the reviewer should know: deviations from the script, voice used, weak shots.'),
        ];
    }
}

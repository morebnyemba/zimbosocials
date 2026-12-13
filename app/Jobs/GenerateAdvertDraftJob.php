<?php

namespace App\Jobs;

use App\Models\AdvertCreative;
use App\Services\AdvertStudio;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;

/**
 * Ask Gemini for the script + shot list of a booking's video concepts.
 *
 * One try only: Gemini is billed per call, and a failed draft is cheap to
 * redo from the admin page ('Redraft'). writeDraft() only touches rows still
 * in 'drafting', so a duplicate dispatch can't overwrite a finished draft.
 */
class GenerateAdvertDraftJob implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public int $tries = 1;

    public int $timeout = 150;

    /** @param  list<int>  $creativeIds */
    public function __construct(public array $creativeIds) {}

    public function handle(AdvertStudio $studio): void
    {
        $studio->writeDraft($this->creativeIds);
    }

    public function failed(?\Throwable $e): void
    {
        AdvertCreative::whereIn('id', $this->creativeIds)->where('status', 'drafting')->update([
            'status' => 'draft_failed',
            'draft_error' => 'The draft job crashed: '.mb_substr((string) $e?->getMessage(), 0, 300),
        ]);
    }
}

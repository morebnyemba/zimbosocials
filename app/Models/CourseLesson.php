<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CourseLesson extends Model
{
    protected $fillable = [
        'course_id', 'module_title', 'title', 'body', 'video_url', 'audio_url',
        'duration_minutes', 'position', 'is_preview',
    ];

    protected $casts = [
        'duration_minutes' => 'integer',
        'position' => 'integer',
        'is_preview' => 'boolean',
    ];

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /**
     * An iframe-safe embed URL for the lesson video, or null when it isn't a
     * YouTube/Vimeo link (the player then falls back to a plain <video>).
     * Only these two hosts are ever put in an iframe, so an admin-pasted URL
     * can't frame an arbitrary site inside the dashboard.
     */
    public function videoEmbedUrl(): ?string
    {
        $url = (string) $this->video_url;
        if ($url === '') {
            return null;
        }

        if (preg_match('~^https://(?:www\.|m\.)?(?:youtube\.com/(?:watch\?(?:.*&)?v=|embed/|shorts/)|youtu\.be/)([A-Za-z0-9_-]{6,20})~', $url, $m)) {
            return 'https://www.youtube-nocookie.com/embed/'.$m[1];
        }

        if (preg_match('~^https://(?:www\.)?vimeo\.com/(\d{5,12})~', $url, $m)) {
            return 'https://player.vimeo.com/video/'.$m[1];
        }

        return null;
    }
}

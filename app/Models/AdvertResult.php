<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AdvertResult extends Model
{
    protected $fillable = [
        'advert_booking_id', 'reach', 'impressions', 'clicks', 'messages',
        'spend', 'notes', 'source', 'recorded_by', 'captured_at',
    ];

    protected $casts = [
        'reach' => 'integer',
        'impressions' => 'integer',
        'clicks' => 'integer',
        'messages' => 'integer',
        'spend' => 'decimal:2',
        'captured_at' => 'datetime',
    ];

    public function booking(): BelongsTo
    {
        return $this->belongsTo(AdvertBooking::class, 'advert_booking_id');
    }

    /** What the customer may see: never the spend (it reveals our margin). */
    public function forCustomer(): array
    {
        return [
            'reach' => $this->reach,
            'impressions' => $this->impressions,
            'clicks' => $this->clicks,
            'messages' => $this->messages,
            'notes' => $this->notes,
            'captured_at' => $this->captured_at?->toIso8601String(),
        ];
    }

    /** One-line WhatsApp summary of the numbers that are filled in. */
    public function summaryLine(): string
    {
        $parts = array_filter([
            $this->reach !== null ? number_format($this->reach).' people reached' : null,
            $this->clicks !== null ? number_format($this->clicks).' clicks' : null,
            $this->messages !== null ? number_format($this->messages).' messages' : null,
        ]);

        return $parts ? implode(' · ', $parts) : 'No numbers yet';
    }
}

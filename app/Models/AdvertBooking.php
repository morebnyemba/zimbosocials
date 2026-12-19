<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Support\Carbon;

/**
 * A paid sponsored-advert campaign booking. Priced flat per week and set up by
 * a human, so it lands as 'pending_setup' rather than going to the upstream
 * dispatcher like a catalogue order.
 */
class AdvertBooking extends Model
{
    /** Public promise: live within 2 days of payment (see the home FAQ). */
    public const SETUP_SLA_HOURS = 48;

    /** Warn the team this many hours in, while there is still time to act. */
    public const SETUP_WARN_HOURS = 36;

    protected $fillable = [
        'user_id', 'wa_phone', 'package', 'days', 'weeks', 'weekly_price',
        'total', 'promoting', 'target_link', 'target_audience', 'status', 'notes',
        'started_at', 'ends_at', 'meta_campaign_id',
        'ad_budget', 'extra_budget_per_day', 'fee', 'payment_charges',
        'payment_transaction_id',
        'video_pick_requested_at', 'video_pick_sent_at', 'video_picked_at', 'video_picked_via',
    ];

    /**
     * Statuses of a checkout that was started but never paid for. These are
     * not campaigns yet: they stay out of the customer's list, the team's
     * queue and every revenue figure.
     */
    public const UNPAID_STATUSES = ['awaiting_payment', 'payment_failed'];

    protected $casts = [
        'video_pick_requested_at' => 'datetime',
        'video_pick_sent_at' => 'datetime',
        'video_picked_at' => 'datetime',
        'days' => 'integer',
        'weeks' => 'integer',
        'weekly_price' => 'decimal:2',
        'total' => 'decimal:2',
        'started_at' => 'datetime',
        'ends_at' => 'datetime',
        'ad_budget' => 'decimal:2',
        'extra_budget_per_day' => 'decimal:2',
        'fee' => 'decimal:2',
        'payment_charges' => 'decimal:2',
    ];

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function paymentTransaction(): BelongsTo
    {
        return $this->belongsTo(Transaction::class, 'payment_transaction_id');
    }

    /** Only bookings that were actually paid for. */
    public function scopePaid($query)
    {
        return $query->whereNotIn('status', self::UNPAID_STATUSES);
    }

    public function results(): HasMany
    {
        return $this->hasMany(AdvertResult::class)->orderByDesc('captured_at');
    }

    public function latestResult(): HasOne
    {
        return $this->hasOne(AdvertResult::class)->latestOfMany('captured_at');
    }

    /** Every concept/version of the AI video (AdvertStudio). */
    public function creatives(): HasMany
    {
        return $this->hasMany(AdvertCreative::class)->orderBy('concept')->orderByDesc('version');
    }

    /**
     * A paid video booking gets its Gemini draft straight away, whichever
     * path paid for it (web checkout, wallet, WhatsApp, account help).
     */
    protected static function booted(): void
    {
        static::saved(function (AdvertBooking $booking): void {
            if ($booking->status !== 'pending_setup'
                || ! ($booking->wasRecentlyCreated || $booking->wasChanged('status'))) {
                return;
            }

            app(\App\Services\AdvertStudio::class)->autoDraft($booking);
        });
    }

    /** All configured packages, keyed by slug. */
    public static function packages(): array
    {
        return (array) config('adverts.packages', []);
    }

    /** A package that is on sale (offerable and quotable), or null. */
    public static function package(string $key): ?array
    {
        return self::packages()[$key] ?? null;
    }

    /**
     * What a booking was bought as: an on-sale package, else a retired one.
     * For describing existing bookings only, never for quoting or selling.
     */
    public static function definition(string $key): ?array
    {
        return self::package($key) ?? (((array) config('adverts.retired_packages', []))[$key] ?? null);
    }

    /** The "why advertise with us" intro graphic shown before the picker, or null if unset. */
    public static function overviewImage(): ?string
    {
        return self::imagePath('why_zimbosocials');
    }

    /**
     * Every branded advert image the AI can attach directly to a reply BY
     * NAME, keyed the same way flow_data.send_image's enum is generated (see
     * GeminiProvider::responseSchema()) — the model picks a name, never
     * analyses pixels, so this map is the single source of truth for both.
     *
     * @return array<string, string> name => path relative to public/
     */
    public static function imageLibrary(): array
    {
        $images = [];
        foreach (self::packages() as $key => $pkg) {
            if (! empty($pkg['image'])) {
                $images[$key] = (string) $pkg['image'];
            }
        }

        $named = [
            'why_zimbosocials' => (string) config('adverts.overview_image', ''),
            'plans_detail' => (string) config('adverts.plans_detail_image', ''),
        ];

        return array_merge($images, array_filter($named, fn ($v) => $v !== ''));
    }

    /** Resolve one image by name, or null if that name isn't in the library. */
    public static function imagePath(string $name): ?string
    {
        return self::imageLibrary()[$name] ?? null;
    }

    /**
     * The price for a package, honoring a temporary grandfather window: a
     * contact who already existed before a reprice keeps seeing the old
     * number for a short grace period, so a price change never yanks the rug
     * out from under someone mid-conversation. A brand new contact always
     * sees the current price. See config/adverts.php for the actual dates.
     */
    public static function priceFor(string $key, ?Carbon $contactSince = null): float
    {
        $pkg = self::package($key);
        if (! $pkg) {
            return 0.0;
        }

        $repricedAt = config('adverts.repriced_at');
        $graceDays = (int) config('adverts.reprice_grace_days', 0);

        if ($repricedAt && $graceDays > 0 && $contactSince !== null) {
            $cutover = Carbon::parse($repricedAt);
            if ($contactSince->lt($cutover) && now()->lt($cutover->copy()->addDays($graceDays))) {
                $old = config("adverts.previous_packages.{$key}.price");
                if ($old !== null) {
                    return (float) $old;
                }
            }
        }

        return (float) ($pkg['price'] ?? 0);
    }

    public function packageLabel(): string
    {
        return (string) (self::definition($this->package)['label'] ?? ucfirst($this->package));
    }

    /** Human duration for this booking ("3 days"), from the stored day count. */
    public function durationLabel(): string
    {
        $d = (int) ($this->days ?? 0);
        if ($d <= 0) {
            return $this->packageLabel();
        }

        return match (true) {
            $d % 30 === 0 => ($d / 30).' month'.($d > 30 ? 's' : ''),
            $d % 7 === 0 => ($d / 7).' week'.($d > 7 ? 's' : ''),
            default => $d.' day'.($d > 1 ? 's' : ''),
        };
    }

    /** Whether this booking's package includes a made-for-you video advert. */
    public function includesVideo(): bool
    {
        return (bool) (self::definition($this->package)['includes_video'] ?? false);
    }

    /** The package the AI should nudge people toward, if one is flagged. */
    public static function recommendedKey(): ?string
    {
        foreach (self::packages() as $key => $pkg) {
            if (! empty($pkg['recommended'])) {
                return $key;
            }
        }

        return null;
    }

    /** Per-day amounts a customer may add on top of a package's ad budget. */
    public static function extraBudgetOptions(): array
    {
        return array_values(array_map('floatval', (array) config('adverts.extra_budget.options_per_day', [])));
    }

    public static function isValidExtraBudget(float $perDay): bool
    {
        return $perDay == 0.0 || in_array($perDay, self::extraBudgetOptions(), true);
    }

    /**
     * The one place advert money is worked out, so the website, WhatsApp and
     * admin can never disagree.
     *
     *   base price  = package price (or the customer's grandfathered price)
     *   ad budget   = package ad_budget, paid to Meta in full
     *   fee         = base price - ad budget (management + transaction)
     *   extra       = extra per day x days, also paid to Meta in full
     *   extra fee   = extra x fee_rate
     *   total       = base price + extra + extra fee
     *
     * and, for transparency, the total fee splits into
     *   payment charges = fundingCost(total budget): DSTW, card, tax, at cost
     *   management fee  = what we keep (total - total budget - payment charges)
     *
     * $basePrice lets a flow re-quote against a price it already locked in, so
     * adding budget never silently changes the package price underneath.
     * Returns null for an unknown package or a per-day amount not on the menu.
     *
     * @return array{key:string,label:string,days:int,base_price:float,ad_budget:float,fee:float,extra_per_day:float,extra_budget:float,extra_fee:float,total_budget:float,budget_per_day:float,total_fee:float,payment_charges:float,management_fee:float,total:float}|null
     */
    public static function quote(string $key, float $extraPerDay = 0.0, ?Carbon $contactSince = null, ?float $basePrice = null): ?array
    {
        $pkg = self::package($key);
        if (! $pkg || ! self::isValidExtraBudget($extraPerDay)) {
            return null;
        }

        $days = max(1, (int) ($pkg['days'] ?? 1));
        $base = round($basePrice ?? self::priceFor($key, $contactSince), 2);
        // Never claim more ad budget than the customer actually paid.
        $budget = round(min((float) ($pkg['ad_budget'] ?? $base), $base), 2);
        $extra = round($extraPerDay * $days, 2);
        $extraFee = round($extra * (float) config('adverts.extra_budget.fee_rate', 0), 2);
        $totalBudget = round($budget + $extra, 2);
        $total = round($base + $extra + $extraFee, 2);
        $payment = self::fundingCost($totalBudget);

        return [
            'key' => $key,
            'label' => (string) $pkg['label'],
            'days' => $days,
            'base_price' => $base,
            'ad_budget' => $budget,
            'fee' => round($base - $budget, 2),
            'extra_per_day' => round($extraPerDay, 2),
            'extra_budget' => $extra,
            'extra_fee' => $extraFee,
            'total_budget' => $totalBudget,
            'budget_per_day' => round($totalBudget / $days, 2),
            'total_fee' => round($base - $budget + $extraFee, 2),
            'payment_charges' => $payment,
            'management_fee' => round($total - $totalBudget - $payment, 2),
            'total' => $total,
        ];
    }

    /**
     * A package's quote for every extra-budget option (0 first), so pages can
     * preview any choice without redoing the money maths in the browser.
     *
     * @return list<array>
     */
    public static function quoteOptions(string $key, ?Carbon $contactSince = null): array
    {
        return array_values(array_filter(array_map(
            fn (float $perDay) => self::quote($key, $perDay, $contactSince),
            [0.0, ...self::extraBudgetOptions()],
        )));
    }

    /** Our estimated cost of putting $budget into Meta (config adverts.funding_cost). */
    public static function fundingCost(float $budget): float
    {
        if ($budget <= 0) {
            return 0.0;
        }

        $c = (array) config('adverts.funding_cost', []);
        $cost = $budget * (float) ($c['dstw_rate'] ?? 0);
        if ($budget > (float) ($c['free_up_to'] ?? 0)) {
            $card = $budget * (float) ($c['card_rate'] ?? 0);
            $cap = (float) ($c['card_cap'] ?? 0);
            $cost += ($cap > 0 ? min($card, $cap) : $card) + $budget * (float) ($c['tax_rate'] ?? 0);
        }

        return round($cost + (float) ($c['per_payment'] ?? 0), 2);
    }

    /** The share of every funded dollar lost to DSTW, the card charge and tax (above the free band, below the cap). */
    public static function fundingRate(): float
    {
        $c = (array) config('adverts.funding_cost', []);

        return (float) ($c['dstw_rate'] ?? 0) + (float) ($c['card_rate'] ?? 0) + (float) ($c['tax_rate'] ?? 0);
    }

    /** What the team should set in Ads Manager for this booking, and roughly what funding it costs. */
    public function metaBudgetLine(): ?string
    {
        if ($this->ad_budget === null) {
            return null;
        }
        $days = max(1, (int) $this->days);
        $total = (float) $this->ad_budget;

        return sprintf('Meta budget $%.2f total (about $%.2f/day for %d day%s), about $%.2f to fund with charges',
            $total, $total / $days, $days, $days > 1 ? 's' : '', $total + self::fundingCost($total));
    }
}

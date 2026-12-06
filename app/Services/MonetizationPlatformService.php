<?php

namespace App\Services;

use App\Models\User;
use App\Services\PlatformMetrics\PlatformMetricsService;

/**
 * Tracks creator progress toward external platform monetization thresholds
 * (YouTube Partner Program, Facebook, TikTok Creator Rewards, ...).
 *
 * Progress counts the creator's REAL platform stats only. It used to add the
 * quantity of matching SMM orders (bought subscribers, watch hours, views) and
 * link straight to buying more to "close the gap". That is exactly what the
 * platforms' fake-engagement policies reject at monetisation review, so it led
 * customers to rejection rather than monetisation, and put our own Meta ad and
 * WhatsApp Business accounts at risk. The page now recommends legitimate next
 * steps (courses, sponsored adverts, account help) instead.
 */
class MonetizationPlatformService
{
    /**
     * @return array<string, mixed>
     */
    public static function getPlatformsForUser(User $user): array
    {
        $metricsService = app(PlatformMetricsService::class);
        $platforms = [];

        foreach (config('services.monetizer.platforms', []) as $key => $config) {
            $requirements = [];

            foreach ($config['requirements'] ?? [] as $reqKey => $reqConfig) {
                $current = isset($reqConfig['metric'])
                    ? $metricsService->get($user, $key, $reqConfig['metric'])
                    : 0;
                $target = $reqConfig['target'] ?? null;

                $requirements[$reqKey] = [
                    'key' => $reqKey,
                    'label' => $reqConfig['label'],
                    'target' => $target,
                    'current' => $current,
                    'tracked' => isset($reqConfig['metric']),
                    'progress' => $target > 0 ? min(100, round(($current / $target) * 100, 2)) : 0,
                    'gap' => $target !== null ? max(0, $target - $current) : null,
                ];
            }

            $platforms[$key] = [
                'key' => $key,
                'label' => $config['label'],
                'requirements' => $requirements,
            ];
        }

        return $platforms;
    }

    /**
     * Check whether the user has met all requirements for any configured platform.
     */
    public static function hasReachedAnyPlatformThreshold(User $user): bool
    {
        foreach (config('services.monetizer.platforms', []) as $key => $config) {
            if (self::isPlatformThresholdMet($user, $key, $config)) {
                return true;
            }
        }

        return false;
    }

    /**
     * @param  array<string, mixed>  $config
     */
    public static function isPlatformThresholdMet(User $user, string $platformKey, array $config): bool
    {
        $platforms = self::getPlatformsForUser($user);
        $platform = $platforms[$platformKey] ?? null;

        if (! $platform) {
            return false;
        }

        foreach ($platform['requirements'] as $requirement) {
            if ($requirement['target'] === null) {
                continue;
            }

            if ($requirement['current'] < $requirement['target']) {
                return false;
            }
        }

        return true;
    }
}

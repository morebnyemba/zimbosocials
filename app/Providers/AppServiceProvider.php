<?php

namespace App\Providers;

use App\Models\BusinessContract;
use App\Models\Setting;
use App\Policies\BusinessContractPolicy;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Vite;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // OAuth for MCP connectors (routes/ai.php): the consent screen comes
        // from laravel/mcp, and tokens are kept short-lived because they can
        // spend nothing on their own but can read briefs and file videos.
        // Keys live on the persistent storage_app volume; storage/ itself is
        // rebuilt with the image, which would sign every connector out.
        \Laravel\Passport\Passport::loadKeysFrom(storage_path('app/oauth'));
        \Laravel\Passport\Passport::authorizationView(fn (array $parameters) => view('mcp::authorize', $parameters));
        \Laravel\Passport\Passport::tokensExpireIn(now()->addDays(7));
        \Laravel\Passport\Passport::refreshTokensExpireIn(now()->addDays(30));

        Schema::defaultStringLength(191);
        Vite::prefetch(concurrency: 3);
        $this->registerRateLimiters();
        $this->registerPolicies();
        $this->loadSettings();
        $this->loadWhatsAppTemplates();
    }

    protected function registerPolicies(): void
    {
        Gate::policy(BusinessContract::class, BusinessContractPolicy::class);
    }

    protected function registerRateLimiters(): void
    {
        RateLimiter::for('paynow-init', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perMinute(12)->by('paynow:'.$key),
            ];
        });

        RateLimiter::for('wallet-proof-submit', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perMinute(10)->by('proof:'.$key),
            ];
        });

        RateLimiter::for('wallet-manual-deposit', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perMinute(10)->by('manual-deposit:'.$key),
            ];
        });

        RateLimiter::for('wallet-withdraw', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perMinute(3)->by('withdraw:'.$key),
            ];
        });

        RateLimiter::for('api-key', function (Request $request) {
            $apiKey = $request->bearerToken() ?? $request->ip();

            return [
                Limit::perMinute(60)->by('api:'.$apiKey),
            ];
        });

        RateLimiter::for('ai-drafts', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perMinute(10)->by('ai:'.$key),
            ];
        });

        // Regular-user-facing AI generation (referral share message) — tighter
        // than ai-drafts, which is scoped to a handful of admins/marketers.
        // This is reachable by every user, so cost control matters more.
        RateLimiter::for('referral-share-draft', function (Request $request) {
            $key = (string) ($request->user()?->id ?? $request->ip());

            return [
                Limit::perDay(5)->by('referral-share:'.$key),
            ];
        });
    }

    /**
     * Admin-edited WhatsApp templates (whatsapp_templates table) override the
     * defaults in config/whatsapp-templates.php, so every consumer — the send
     * job, fallback interpolation, the Meta sync — uses the edited versions.
     */
    protected function loadWhatsAppTemplates(): void
    {
        try {
            $templates = Cache::remember('wa:templates:config', 300, function () {
                if (! Schema::hasTable('whatsapp_templates')) {
                    return [];
                }

                return \App\Models\WhatsAppTemplate::where('is_active', true)
                    ->get()
                    ->mapWithKeys(fn ($t) => [$t->name => $t->toConfigShape()])
                    ->toArray();
            });

            if (! empty($templates)) {
                // The DB is authoritative once rows exist: a template deleted or
                // deactivated in Admin → WhatsApp → Templates is genuinely gone,
                // so the sync command won't resubmit it.
                //
                // NOTE: that also means it disappears from config, and a send
                // would silently degrade to free-form (undeliverable outside the
                // 24h window). Campaign sends therefore set requireTemplate and
                // pre-flight the template, so a deactivated one fails LOUDLY
                // instead of quietly reaching only recently-active contacts.
                config(['whatsapp-templates.templates' => $templates]);
            }
        } catch (\Throwable $e) {
            // Never let template loading break the app (e.g. mid-migration).
        }
    }

    protected function loadSettings(): void
    {
        try {
            // Cache settings as raw arrays for 5 minutes (Eloquent collections don't serialize reliably)
            $settingsArray = Cache::remember('app:boot_settings', 300, function () {
                if (! Schema::hasTable('settings')) {
                    return [];
                }

                return Setting::all(['key', 'value', 'group'])->toArray();
            });

            if (empty($settingsArray)) {
                return;
            }

            $mailKeyMap = [
                'host' => 'mail.mailers.smtp.host',
                'port' => 'mail.mailers.smtp.port',
                'username' => 'mail.mailers.smtp.username',
                'password' => 'mail.mailers.smtp.password',
                'encryption' => 'mail.mailers.smtp.encryption',
                'from_address' => 'mail.from.address',
                'from_name' => 'mail.from.name',
            ];

            $mail = [];

            foreach ($settingsArray as $setting) {
                if ($setting['group'] === 'mail' && isset($mailKeyMap[$setting['key']])) {
                    config([$mailKeyMap[$setting['key']] => $setting['value']]);
                    $mail[$setting['key']] = $setting['value'];
                }

                if ($setting['group'] === 'whatsapp') {
                    config(["services.whatsapp.{$setting['key']}" => $setting['value']]);
                }

                if ($setting['group'] === 'gemini') {
                    config(["services.gemini.{$setting['key']}" => $setting['value']]);
                }

                if ($setting['group'] === 'app') {
                    config(["app.{$setting['key']}" => $setting['value']]);
                }

                if ($setting['group'] === 'tawk') {
                    config(["services.tawk.{$setting['key']}" => $setting['value']]);
                }

                config(["settings.{$setting['key']}" => $setting['value']]);
            }

            // An SMTP host configured in the admin panel means "send real
            // mail" — force the smtp mailer even when .env still says
            // MAIL_MAILER=log (the stock default), which would otherwise
            // silently write every email to the log file forever.
            if (! empty($mail['host'])) {
                config(['mail.default' => 'smtp']);

                // Port 465 / 'ssl' is implicit TLS: Symfony needs scheme
                // 'smtps' for it, otherwise the handshake fails. 'tls'
                // (STARTTLS, port 587) works on the plain smtp scheme.
                $encryption = strtolower((string) ($mail['encryption'] ?? ''));
                if ($encryption === 'ssl' || (int) ($mail['port'] ?? 0) === 465) {
                    config(['mail.mailers.smtp.scheme' => 'smtps']);
                }
            }
        } catch (\Exception $e) {
            // Fail silently if DB not ready
        }
    }
}

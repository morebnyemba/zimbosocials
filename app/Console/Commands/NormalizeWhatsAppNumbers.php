<?php

namespace App\Console\Commands;

use App\Http\Controllers\AuthController;
use App\Models\AuditLog;
use App\Models\User;
use Illuminate\Console\Command;

/**
 * One-off repair: accounts registered before local-number normalisation have
 * numbers like 0771234567, which WhatsApp cannot deliver to. Rewrites them to
 * 263771234567 using the same rule as registration.
 *
 * Skips (and lists) any number that another account already holds in the
 * international form, since that is likely the same person twice and needs a
 * human decision. Dry run by default.
 *
 * Usage: php artisan users:normalize-whatsapp            (report only)
 *        php artisan users:normalize-whatsapp --apply    (write changes)
 */
class NormalizeWhatsAppNumbers extends Command
{
    protected $signature = 'users:normalize-whatsapp {--apply : Write the changes (default is a dry run)}';

    protected $description = 'Add the 263 country code to WhatsApp numbers saved in local format';

    public function handle(): int
    {
        $apply = (bool) $this->option('apply');
        $fixed = $conflicts = 0;

        User::query()
            ->whereNotNull('whatsapp_number')
            ->where(fn ($q) => $q->where('whatsapp_number', 'like', '0%')->orWhere('whatsapp_number', 'like', '7%'))
            ->orderBy('id')
            ->each(function (User $user) use ($apply, &$fixed, &$conflicts) {
                $old = (string) $user->whatsapp_number;
                $new = AuthController::normalizeWhatsAppNumber($old);
                if ($new === $old) {
                    return;
                }

                $clash = User::where('id', '!=', $user->id)->where('whatsapp_number', $new)->value('id');
                if ($clash) {
                    $conflicts++;
                    $this->warn("SKIP user #{$user->id} {$old} → {$new}: already used by user #{$clash}");

                    return;
                }

                $fixed++;
                $this->line(($apply ? 'FIX ' : 'WOULD FIX ')."user #{$user->id} {$old} → {$new}");

                if ($apply) {
                    $changes = ['whatsapp_number' => $new];
                    if ($user->phone === $old) {
                        $changes['phone'] = $new;
                    }
                    $user->forceFill($changes)->saveQuietly();
                    AuditLog::log('user.whatsapp_normalized', null, User::class, $user->id, ['whatsapp_number' => $old], ['whatsapp_number' => $new]);
                }
            });

        $this->info(($apply ? 'Fixed' : 'Would fix')." {$fixed}; skipped {$conflicts} with a duplicate.".($apply || $fixed === 0 ? '' : ' Re-run with --apply to save.'));

        return self::SUCCESS;
    }
}

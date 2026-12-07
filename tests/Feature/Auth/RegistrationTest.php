<?php

namespace Tests\Feature\Auth;

use App\Http\Controllers\AuthController;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_screen_can_be_rendered(): void
    {
        $response = $this->get('/register');

        $response->assertStatus(200);
    }

    public function test_new_users_can_register(): void
    {
        $response = $this->post('/register', [
            'name' => 'Test User',
            'username' => 'test_user',
            'email' => 'test@example.com',
            'whatsapp_number' => '263771234567',
            'password' => 'password',
            'password_confirmation' => 'password',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
    }

    public function test_new_user_can_register_with_referral_code(): void
    {
        $referrer = User::factory()->create([
            'referral_code' => 'ZIMREFTEST1',
        ]);

        $response = $this->post('/register', [
            'name' => 'Referred User',
            'username' => 'referred_user',
            'email' => 'referred@example.com',
            'whatsapp_number' => '263771234568',
            'password' => 'password',
            'password_confirmation' => 'password',
            'referral_code' => 'ZIMREFTEST1',
        ]);

        $response->assertRedirect(route('dashboard', absolute: false));

        $this->assertDatabaseHas('users', [
            'email' => 'referred@example.com',
            'referred_by' => $referrer->getKey(),
        ]);
    }

    public function test_local_whatsapp_number_formats_are_stored_internationally(): void
    {
        foreach (['077 123 4500' => '263771234500', '+263 78 123 4501' => '263781234501', '00263771234502' => '263771234502', '771234503' => '263771234503'] as $typed => $stored) {
            $this->assertSame($stored, AuthController::normalizeWhatsAppNumber($typed));
        }

        $this->post('/register', [
            'name' => 'Local Format', 'username' => 'local_fmt', 'email' => 'local@example.com',
            'whatsapp_number' => '0771234599', 'password' => 'password', 'password_confirmation' => 'password',
            'locale' => 'en',
        ])->assertRedirect();

        $this->assertDatabaseHas('users', ['email' => 'local@example.com', 'whatsapp_number' => '263771234599', 'locale' => 'en']);
    }

    public function test_unknown_locale_is_rejected(): void
    {
        $this->post('/register', [
            'name' => 'Bad Locale', 'username' => 'bad_locale', 'email' => 'bad@example.com',
            'whatsapp_number' => '263771234598', 'password' => 'password', 'password_confirmation' => 'password',
            'locale' => '../../etc',
        ])->assertSessionHasErrors('locale');

        $this->assertGuest();
    }

    public function test_self_registered_marketer_waits_for_review(): void
    {
        $this->post('/register', [
            'name' => 'New Marketer', 'username' => 'new_marketer', 'email' => 'mkt@example.com',
            'whatsapp_number' => '263771234597', 'password' => 'password', 'password_confirmation' => 'password',
            'role' => 'marketer', 'account_type' => 'marketer',
        ])->assertRedirect();

        $this->assertDatabaseHas('users', ['email' => 'mkt@example.com', 'role' => 'marketer', 'marketer_status' => 'pending']);
    }

    public function test_normalize_command_fixes_local_numbers_and_skips_duplicates(): void
    {
        $local = User::factory()->create(['whatsapp_number' => '0771111111', 'phone' => '0771111111']);
        $dupe = User::factory()->create(['whatsapp_number' => '0772222222']);
        User::factory()->create(['whatsapp_number' => '263772222222']);

        $this->artisan('users:normalize-whatsapp')->assertSuccessful();
        $this->assertSame('0771111111', $local->fresh()->whatsapp_number); // dry run writes nothing

        $this->artisan('users:normalize-whatsapp --apply')->assertSuccessful();
        $this->assertSame('263771111111', $local->fresh()->whatsapp_number);
        $this->assertSame('263771111111', $local->fresh()->phone);
        $this->assertSame('0772222222', $dupe->fresh()->whatsapp_number);
    }
}

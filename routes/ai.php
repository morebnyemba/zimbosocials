<?php

use App\Mcp\Servers\StudioServer;
use Illuminate\Support\Facades\Route;
use Laravel\Mcp\Facades\Mcp;

/*
| MCP servers (laravel/mcp).
|
| ZimboSocials Studio is added in claude.ai as a custom connector pointing at
| https://<host>/mcp/studio. claude.ai discovers the OAuth endpoints below,
| registers itself (redirects limited to config('mcp.redirect_domains')),
| and sends the admin through Passport's /oauth/authorize page while logged
| in to the site. Only admin accounts get past the 'admin' middleware.
*/

// Client registration is open by design (RFC 7591), so throttle it.
Route::middleware('throttle:20,1')->group(fn () => Mcp::oauthRoutes());

Mcp::web('/mcp/studio', StudioServer::class)
    ->middleware(['auth:api', 'admin', 'throttle:120,1']);

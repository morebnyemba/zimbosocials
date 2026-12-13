<?php

return [
    /*
    |--------------------------------------------------------------------------
    | Sponsored advert packages
    |--------------------------------------------------------------------------
    | Managed ad campaigns run by the team on Facebook / Instagram. Each package
    | is a FLAT price for a FIXED duration (in days) — so the menu spans a cheap
    | one-day test right up to a full month, and there's no "how many weeks?"
    | maths for the customer.
    |
    | 'includes_video' => the package price includes our team PRODUCING a short
    | video advert for them. Only the 1-day test stays boost-only (we run
    | whatever they already have); everything from 3 days up gets a made-for-you
    | video — moved down from "1 week+" when prices rose, so the jump from the
    | cheapest test tier buys real, visible extra value. Flip the flag on any
    | tier to change what's promised.
    |
    | Keep the "Sponsored adverts" knowledge-base entry in step with these
    | prices/inclusions — the assistant quotes the KB when it explains packages.
    | 'recommended' marks the default the AI should nudge people toward.
    |
    | 'image' => the branded plans-card graphic for that package, relative to
    | public/ (served as a plain static file, then sent as a WhatsApp image
    | message from AdvertiseFlow::confirmPrompt() once the customer has
    | picked). The cards are RENDERED FROM THIS FILE by
    | `node scripts/advert-cards/render.cjs` — re-run it after any change to
    | a price, ad budget or extra-budget option, or the images will lie.
    */
    'packages' => [
        // 2026-12-12 (later): the 1-day ($7) and 3-day ($16) plans were
        // retired to keep only the two plans worth the AI video and manual
        // payment work; they live on in 'retired_packages' below so past
        // bookings still show their label. Re-add one here to sell it again.
        //
        // Repriced 2026-12-12 to a $30/week anchor. Each price splits into ad
        // budget (the money actually paid to Meta) and management and
        // transaction charges, with at least 'min_budget_per_day' of ad
        // budget every day (month1 is lifted to $60 to meet it). Most people
        // buy the 1- and 3-day plans, where the fixed DSTW + card cost
        // bites hardest, so those carry a bigger charge share ($4 of $7,
        // $10 of $16) at the same price. 'ad_budget' is the TOTAL Meta spend for the
        // run; the per-day figure customers see is ad_budget / days. The
        // budget line is what the team must set in Ads Manager, so keep it
        // honest: lowering it without lowering the price changes the promise.
        //
        // History: repriced 2026-08-01 back down to a $25/week anchor (was briefly $30).
        // month1 repriced 2026-09-15 ($65 → $80). Benefits escalate with price,
        // not just reach — see each blurb. Note the daily AD budget falls as
        // the run lengthens ($3.50, $2.67, $2.14, $1.67/day): longer runs buy
        // duration and extras, and the add-budget upsell covers more per day.
        //
        // 'week2' (2 weeks / $42) was removed 2026-09 — no plans-card image
        // was made for it. Re-add here (and in previous_packages below, and
        // an image) if a two-week tier comes back.
        'week1' => [
            'label' => '1 week',
            'days' => 7,
            'price' => 30.00,
            'ad_budget' => 15.00,
            'includes_video' => true,
            'blurb' => 'A full week of reach — custom video advert, plus a progress update from our team partway through. Most people start here.',
            'recommended' => true,
            'image' => 'images/adverts/cards/week1.jpg',
        ],
        'month1' => [
            'label' => '1 month',
            'days' => 30,
            'price' => 100.00,
            'ad_budget' => 60.00,
            'includes_video' => true,
            // The blurb promises a pick of 2 concepts; the AI studio drafts and
            // produces that many (AdvertCreative::conceptsFor()).
            'video_concepts' => 2,
            'blurb' => 'Maximum reach — custom video advert (pick from 2 concepts), priority setup, a progress update partway through, and a wrap-up performance summary. Best for launches and busy seasons.',
            'image' => 'images/adverts/cards/month1.jpg',
        ],
    ],

    /*
    | No longer sold (not offered, not quotable). Kept so bookings made on
    | them still resolve their label and video entitlement in admin and
    | customer views. See AdvertBooking::definition().
    */
    'retired_packages' => [
        'day1' => [
            'label' => '1 day',
            'days' => 1,
            'price' => 7.00,
            'ad_budget' => 3.00,
            'includes_video' => false,
            'blurb' => 'A quick test run — we boost a post you already have.',
            'image' => 'images/adverts/cards/day1.jpg',
        ],
        'day3' => [
            'label' => '3 days',
            'days' => 3,
            'price' => 16.00,
            'ad_budget' => 6.00,
            'includes_video' => true,
            'blurb' => 'Long enough to see real enquiries — includes a custom AI video advert too. Most people start here.',
            'image' => 'images/adverts/cards/day3.jpg',
        ],
    ],

    /*
    |--------------------------------------------------------------------------
    | Price-change grandfathering
    |--------------------------------------------------------------------------
    | A contact who already existed before 'repriced_at' keeps seeing the price
    | they'd have been quoted before, for 'reprice_grace_days' afterwards — a
    | price change should never be a surprise to someone mid-conversation. A
    | brand new contact created after 'repriced_at' always sees the current
    | price above. See AdvertBooking::priceFor().
    |
    | These are the prices in effect immediately before the CURRENT
    | 'repriced_at'. A grandfathered price keeps the same ad budget; only the
    | management share is smaller for that customer.
    */
    'previous_packages' => [
        'week1' => ['price' => 25.00],
        'month1' => ['price' => 80.00],
    ],
    'repriced_at' => '2026-12-12 00:00:00',
    'reprice_grace_days' => 7,

    /*
    |--------------------------------------------------------------------------
    | Extra daily budget (upsell)
    |--------------------------------------------------------------------------
    | A customer can add ad budget per day on top of any package. The extra
    | goes to Meta in full, plus 'fee_rate' on top for management and payment
    | charges, so the price rises with the budget. Only the listed per-day
    | amounts are accepted (keeps WhatsApp list replies and validation simple).
    | See AdvertBooking::quote().
    */
    // Floor for every package's ad_budget / days. Enforced by
    // AdvertiseWebBookingTest: a package below it fails the suite, not a customer.
    'min_budget_per_day' => 2.00,

    /*
    | What it costs US to put ad budget into Meta, paid by EcoCash Mastercard
    | (EcoCash regulated tariff, "EIP Payments / Mastercard", USD):
    |   - DSTW (digital services tax on foreign services): 15.5%, always;
    |   - service charge: 1.5% (max $20), only above $5;
    |   - tax (IMTT): 2%, only above $5.
    | Plus 'per_payment': a fixed cost seen on every payment that the tariff
    | doesn't explain ($1 funded cost $3). $1.50 is the middle of observed
    | figures, NOT confirmed: compare an EcoCash SMS with the Meta receipt
    | and set it exactly. Treated as one payment per booking.
    | Customers see this whole amount as "payment charges", at cost, separate
    | from our management fee (AdvertBooking::quote()).
    | Used for the team's "fund about $X" line and by AdvertiseWebBookingTest,
    | which fails if any package nets under $2 after funding, or if the
    | extra-budget charge doesn't cover the funding share.
    */
    'funding_cost' => [
        'dstw_rate' => 0.155,
        'card_rate' => 0.015,
        'card_cap' => 20.00,
        'tax_rate' => 0.02,
        'free_up_to' => 5.00, // card charge and tax apply only above this
        'per_payment' => 1.50,
    ],

    /*
    | Web checkout. Manual methods (the admin's manual payment details:
    | send money, upload proof, admin approves) are always offered. Paynow
    | (automatic confirmation, but Paynow's collection fee comes off every
    | payment) is off unless ADVERT_CHECKOUT_GATEWAY=true.
    */
    'checkout' => [
        'gateway' => (bool) env('ADVERT_CHECKOUT_GATEWAY', false),
    ],

    /*
    | AI video studio. Paid video bookings get a Gemini-drafted script and
    | shot list; once an admin approves it, Claude picks it up through the
    | ZimboSocials Studio connector (routes/ai.php), produces and edits the
    | video with ElevenLabs, and submits it back for admin review.
    |
    | 'auto_draft'           draft as soon as a video booking is paid.
    | 'claim_ttl_hours'      a claimed job nobody submitted is reopened after this.
    | 'video_hosts'          the ONLY hosts our server will download a submitted
    |                        video from (exact host or a subdomain of it), so the
    |                        connector can't be used to make us fetch arbitrary URLs.
    | 'max_video_mb'         hard cap on a downloaded or uploaded video.
    */
    'studio' => [
        'auto_draft' => (bool) env('ADVERT_STUDIO_AUTO_DRAFT', true),
        'claim_ttl_hours' => (int) env('ADVERT_STUDIO_CLAIM_TTL_HOURS', 6),
        'video_hosts' => array_values(array_filter(array_map('trim', explode(',', (string) env(
            'ADVERT_STUDIO_VIDEO_HOSTS',
            'elevenlabs.io,storage.googleapis.com'
        ))))),
        'max_video_mb' => (int) env('ADVERT_STUDIO_MAX_VIDEO_MB', 200),
        'disk' => env('ADVERT_STUDIO_DISK', 'local'),
    ],

    'extra_budget' => [
        // Must stay at least 10 points above the 19% funding rate, or extra
        // budget stops paying (each +$1 costs us ~$1.19 to fund).
        // Shown to customers as a per-dollar price ("each $1 costs $1.30").
        'fee_rate' => 0.30,
        'options_per_day' => [1, 2, 3, 5, 10],
    ],

    /*
    |--------------------------------------------------------------------------
    | Intro image
    |--------------------------------------------------------------------------
    | Sent by AdvertiseFlow::packageMenu() BEFORE the picker: all four plans
    | with each one's ad budget and daily budget, plus the add-budget offer.
    | 'plans_detail_image' is the full sheet: every plan's inclusions and a
    | table of totals for each extra-budget option. Both are rendered by
    | scripts/advert-cards/render.cjs; the AI can also send them by name.
    */
    'overview_image' => 'images/adverts/cards/overview.jpg',
    'plans_detail_image' => 'images/adverts/cards/plans-detail.jpg',

    /*
    |--------------------------------------------------------------------------
    | Named image library (for the AI to attach directly, outside any flow)
    |--------------------------------------------------------------------------
    | AdvertBooking::imageLibrary() builds the full name => path map the AI's
    | flow_data.send_image enum is generated from (see GeminiProvider::
    | responseSchema()) — day1/day3/week1/month1 from each package's own
    | 'image' above, plus 'why_zimbosocials' and 'plans_detail' from the two
    | keys above. The AI picks by NAME ONLY (it never analyses image pixels)
    | and MessageRouter resolves the name to a path when sending.
    */
];

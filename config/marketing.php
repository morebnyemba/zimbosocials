<?php

return [
    /*
    | Public WhatsApp number for "Chat on WhatsApp" links on the public site:
    | the assistant's business number, in international format, digits only.
    */
    'whatsapp_number' => preg_replace('/\D+/', '', (string) env('MARKETING_WHATSAPP_NUMBER', '263710954504')),

    /*
    | A real figure appears on the public site only once it reaches this
    | minimum. Below it the figure is hidden rather than shown small.
    */
    'proof_min' => [
        'orders_delivered' => (int) env('PROOF_MIN_ORDERS', 100),
        'campaigns_run' => (int) env('PROOF_MIN_CAMPAIGNS', 10),
        'people_reached' => (int) env('PROOF_MIN_REACH', 10000),
        'course_students' => (int) env('PROOF_MIN_STUDENTS', 25),
    ],
];

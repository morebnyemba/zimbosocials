#!/usr/bin/env node
/**
 * Renders the advert price cards sent on WhatsApp and shown on the site,
 * straight from config/adverts.php, so a price on an image can never drift
 * from the price charged. Re-run after any price or budget change:
 *
 *   node scripts/advert-cards/render.cjs
 *
 * Writes public/images/adverts/cards/{week1,month1,overview,plans-detail} (one card per package on sale).jpg
 * (JPEG: Meta's Cloud API only takes JPEG/PNG for image messages).
 * Needs PHP (to read the config) and Playwright's Chromium.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const outDir = path.join(root, 'public/images/adverts/cards');

const php = `echo json_encode([
  'pk' => collect(App\\Models\\AdvertBooking::packages())->map(fn ($p, $k) => App\\Models\\AdvertBooking::quote($k) + [
      'video' => ! empty($p['includes_video']), 'recommended' => ! empty($p['recommended']),
      'options' => App\\Models\\AdvertBooking::quoteOptions($k),
  ]),
  'opts' => App\\Models\\AdvertBooking::extraBudgetOptions(),
  'rate' => (float) config('adverts.extra_budget.fee_rate'),
  'wa' => config('marketing.whatsapp_number'),
]);`;
const raw = execFileSync('php', ['artisan', 'tinker', `--execute=${php}`], { cwd: root }).toString();
const data = JSON.parse(raw.slice(raw.indexOf('{')));
const pkgs = Object.values(data.pk);

// What each plan includes. Keep in step with the package blurbs in
// config/adverts.php and the KB answer; never promise more than they do.
const FEATURES = {
  day1: ['We boost a post you already have', 'Targeted local audience', 'Setup & monitoring by our team'],
  day3: ['Custom AI video advert', 'Targeted local audience', 'Setup & monitoring by our team'],
  week1: ['Custom AI video advert', 'Targeted local audience', 'Setup & monitoring by our team', 'Progress update partway through'],
  month1: ['AI video advert: pick from 2 concepts', 'Priority setup', 'Progress update partway through', 'Wrap-up performance summary'],
};
const TAGLINE = { day1: 'Quick test', day3: 'Most people start here', week1: 'Most people start here', month1: 'Maximum reach' };

const $ = (n) => '$' + Number(n).toFixed(2);
const $0 = (n) => '$' + (Number.isInteger(n) ? n : Number(n).toFixed(2));
const r2 = (n) => Math.round((n + Number.EPSILON) * 100) / 100;
// Quotes come from AdvertBooking::quoteOptions(): no money maths here.
const withExtra = (q, perDay) => {
  const o = q.options.find((x) => x.extra_per_day === perDay);
  return { total: o.total, budget: o.total_budget, perDay: o.budget_per_day };
};
const waDisplay = '+' + String(data.wa).replace(/^(\d{3})(\d{3})(\d{3})(\d+)$/, '$1 $2 $3 $4');
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public/images/zimbosocials.png')).toString('base64');
const check = `<svg viewBox="0 0 20 20" width="26" height="26"><circle cx="10" cy="10" r="10" fill="#0B3E09"/><path d="M5.5 10.5l3 3 6-6.5" stroke="#F5B800" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const plan = (k) => `Plan ${Object.keys(data.pk).indexOf(k) + 1}`;

const css = `
* { box-sizing: border-box; margin: 0; padding: 0; }
body { font-family: Inter, sans-serif; color: #072A06; background: #FBF6EC; }
.d { font-family: 'Inter Display', Inter, sans-serif; letter-spacing: -0.02em; }
.flag { display: flex; height: 12px; } .flag i { flex: 1; }
.flag i:nth-child(1) { background: #0B3E09 } .flag i:nth-child(2) { background: #F5B800 } .flag i:nth-child(3) { background: #D21034 } .flag i:nth-child(4) { background: #072A06 }
.head { display: flex; align-items: center; justify-content: space-between; padding: 40px 56px 0; }
.head img { height: 64px; }
.head span { font-weight: 700; font-size: 20px; text-transform: uppercase; letter-spacing: .12em; color: #DC7112; }
.split { height: 18px; border-radius: 99px; overflow: hidden; display: flex; background: #e4dccb; }
.split b { background: #DC7112; }
.foot { display: flex; align-items: center; justify-content: space-between; background: #072A06; color: #fff; padding: 26px 56px; }
.foot .wa { display: flex; align-items: center; gap: 16px; font-weight: 800; font-size: 34px; }
.foot .wa small { display: block; font-size: 16px; font-weight: 600; color: #F5B800; text-transform: uppercase; letter-spacing: .1em; }
.foot .site { font-size: 22px; opacity: .8; }
.wai { width: 56px; height: 56px; border-radius: 50%; background: #25D366; display: grid; place-items: center; }
`;
const waIcon = `<span class="wai"><svg viewBox="0 0 24 24" width="32" height="32" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm5.3 14.1c-.2.6-1.3 1.2-1.8 1.2-.5.1-1 .2-3.3-.7-2.8-1.1-4.5-3.9-4.7-4.1-.1-.2-1.1-1.5-1.1-2.8s.7-2 1-2.3c.2-.3.5-.3.7-.3h.5c.2 0 .4 0 .6.5l.8 2c.1.2.1.4 0 .5l-.3.5-.4.4c-.1.1-.3.3-.1.6.2.3.7 1.2 1.6 1.9 1.1 1 2 1.3 2.3 1.4.3.1.5.1.6-.1l.9-1c.2-.3.4-.2.6-.1l1.9.9c.3.1.5.2.5.3.1.2.1.7-.1 1.3z"/></svg></span>`;
const foot = `<div class="foot"><div class="wa">${waIcon}<div><small>Book on WhatsApp</small>${waDisplay}</div></div><div class="site">zimbosocials.co.zw</div></div>`;
const page = (w, h, body) => `<!doctype html><html><head><meta charset="utf-8"><style>${css} html,body{width:${w}px;height:${h}px;overflow:hidden}</style></head><body><div style="display:flex;flex-direction:column;height:${h}px">${body}</div></body></html>`;

function card(q) {
  const share = Math.round((q.ad_budget / q.total) * 100);
  const ex = withExtra(q, data.opts.includes(2) ? 2 : data.opts[0]);
  const exPer = data.opts.includes(2) ? 2 : data.opts[0];
  return page(1080, 1080, `
  <div class="flag"><i></i><i></i><i></i><i></i></div>
  <div class="head"><img src="${logo}"><span>Sponsored adverts</span></div>
  <div style="flex:1;padding:20px 56px 40px;display:grid;grid-template-columns:1fr 430px;gap:40px;align-items:center">
    <div>
      <p style="font-weight:700;font-size:24px;color:#DC7112;text-transform:uppercase;letter-spacing:.1em">${plan(q.key)} · ${TAGLINE[q.key]}</p>
      <p class="d" style="font-size:96px;font-weight:900;line-height:1;margin-top:10px;text-transform:uppercase">${q.label}</p>
      <p class="d" style="font-size:150px;font-weight:900;line-height:1;margin-top:18px">${$0(q.total)}<span style="font-size:32px;font-weight:700;letter-spacing:0;margin-left:10px">USD</span></p>
      <p style="font-size:24px;margin-top:6px;color:#3f4a3e">Facebook &amp; Instagram, run for you</p>
      <ul style="list-style:none;margin-top:30px;display:grid;gap:16px">
        ${FEATURES[q.key].map((f) => `<li style="display:flex;gap:14px;align-items:center;font-size:26px;font-weight:600">${check}${f}</li>`).join('')}
      </ul>
    </div>
    <div style="display:flex;flex-direction:column;gap:20px">
      <div style="background:#fff;border-radius:28px;padding:30px;box-shadow:0 20px 50px -30px rgba(7,42,6,.5)">
        <p style="font-weight:700;font-size:20px;text-transform:uppercase;letter-spacing:.1em;color:#6b7280">Where your ${$0(q.total)} goes</p>
        <div class="split" style="margin-top:18px"><b style="width:${share}%"></b><b style="width:${Math.round((q.payment_charges / q.total) * 100)}%;background:#0ea5e9"></b></div>
        <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:21px;font-weight:700"><span style="color:#DC7112">●</span> Ad budget (to Meta)</span><span style="font-size:26px;font-weight:800">${$(q.ad_budget)}</span></div>
        <p style="font-size:18px;color:#4b5563;margin:2px 0 0 24px">${$(q.budget_per_day)} a day × ${q.days} day${q.days > 1 ? 's' : ''}</p>
        <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:21px;font-weight:700"><span style="color:#0ea5e9">●</span> Payment charges</span><span style="font-size:26px;font-weight:800">${$(q.payment_charges)}</span></div>
        <p style="font-size:18px;color:#4b5563;margin:2px 0 0 24px">DSTW 15.5%, card &amp; tax, at cost</p>
        <div style="margin-top:16px;display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:21px;font-weight:700"><span style="color:#9ca3af">●</span> Our management fee</span><span style="font-size:26px;font-weight:800">${$(q.management_fee)}</span></div>
        <p style="font-size:18px;color:#4b5563;margin:2px 0 0 24px">Setup, targeting, creative, monitoring</p>
      </div>
      <div style="background:#072A06;color:#fff;border-radius:28px;padding:28px 30px">
        <p style="font-weight:800;font-size:26px;color:#F5B800">Want more reach?</p>
        <p style="font-size:21px;margin-top:8px;line-height:1.4;color:rgba(255,255,255,.85)">Add +$${data.opts[0]} to +$${data.opts[data.opts.length - 1]} a day of ad budget. Everything goes up with it.</p>
        <p style="font-size:21px;margin-top:14px;font-weight:700">+$${exPer}/day → ${$(ex.perDay)}/day budget<br>Total ${$(ex.total)}</p>
      </div>
    </div>
  </div>
  ${foot}`);
}

function overview() {
  return page(1080, 1350, `
  <div class="flag"><i></i><i></i><i></i><i></i></div>
  <div class="head"><img src="${logo}"><span>Sponsored adverts</span></div>
  <div style="padding:34px 56px 0">
    <p class="d" style="font-size:72px;font-weight:900;line-height:1.02">Your advert on Facebook<br>&amp; Instagram, done for you.</p>
    <p style="font-size:26px;margin-top:18px;color:#3f4a3e;line-height:1.4">Every plan includes at least <b style="color:#DC7112">$2 a day of ad budget, paid straight to Meta</b>. You see exactly what goes to Meta, what goes on payment charges, and what we keep.</p>
  </div>
  <div style="flex:1;padding:30px 56px 34px;display:grid;gap:16px">
    ${pkgs.map((q) => `
    <div style="display:grid;grid-template-columns:240px 1fr 190px;align-items:center;gap:24px;border-radius:26px;padding:22px 30px;${q.recommended ? 'background:#072A06;color:#fff' : 'background:#fff'}">
      <div><p style="font-weight:700;font-size:18px;text-transform:uppercase;letter-spacing:.1em;color:${q.recommended ? '#F5B800' : '#DC7112'}">${q.recommended ? 'Most popular' : plan(q.key)}</p><p class="d" style="font-size:48px;font-weight:900;text-transform:uppercase;line-height:1.05">${q.label}</p></div>
      <div style="font-size:21px;line-height:1.45"><b>${$(q.ad_budget)}</b> ad budget · <b>${$(q.budget_per_day)}/day</b><br><span style="opacity:.75">${$(q.payment_charges)} payment charges · ${$(q.management_fee)} our fee</span></div>
      <p class="d" style="font-size:72px;font-weight:900;text-align:right">${$0(q.total)}</p>
    </div>`).join('')}
    <div style="border:3px dashed #DC7112;border-radius:26px;padding:20px 30px;font-size:23px;line-height:1.45">
      <b style="color:#DC7112">Want more reach?</b> Add +$${data.opts.join(', +$')} a day of ad budget to any plan. Each extra $1 costs ${$(1 + data.rate)}, all charges included.
    </div>
  </div>
  ${foot}`);
}

function detail() {
  const examples = pkgs.map((q) => {
    const cells = data.opts.map((o) => { const e = withExtra(q, o); return `<td>${$(e.total)}<small>${$(e.perDay)}/day</small></td>`; }).join('');
    return `<tr><th>${q.label}</th><td>${$(q.total)}<small>${$(q.budget_per_day)}/day</small></td>${cells}</tr>`;
  }).join('');
  return page(1080, 1560, `
  <div class="flag"><i></i><i></i><i></i><i></i></div>
  <div class="head"><img src="${logo}"><span>All plans</span></div>
  <div style="padding:26px 56px 0;display:grid;grid-template-columns:1fr 1fr;gap:20px">
    ${pkgs.map((q) => `
    <div style="border-radius:28px;padding:28px;${q.recommended ? 'background:#072A06;color:#fff' : 'background:#fff'}">
      <p style="font-weight:700;font-size:18px;text-transform:uppercase;letter-spacing:.1em;color:${q.recommended ? '#F5B800' : '#DC7112'}">${plan(q.key)}${q.recommended ? ' · Most popular' : ''}</p>
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-top:6px"><p class="d" style="font-size:46px;font-weight:900;text-transform:uppercase">${q.label}</p><p class="d" style="font-size:64px;font-weight:900">${$0(q.total)}</p></div>
      <p style="font-size:21px;margin-top:8px"><b>${$(q.ad_budget)}</b> ad budget (<b>${$(q.budget_per_day)}/day</b>) + ${$(q.payment_charges)} payment charges (DSTW, card, tax) + ${$(q.management_fee)} our fee</p>
      <ul style="list-style:none;margin-top:16px;display:grid;gap:10px">${FEATURES[q.key].map((f) => `<li style="display:flex;gap:12px;align-items:center;font-size:21px;font-weight:600">${check}${f}</li>`).join('')}</ul>
    </div>`).join('')}
  </div>
  <div style="flex:1;padding:28px 56px 30px">
    <p class="d" style="font-size:40px;font-weight:900">Add more daily budget</p>
    <p style="font-size:21px;margin-top:6px;color:#3f4a3e">Each extra $1 of ad budget costs ${$(1 + data.rate)}, with DSTW, card and management charges included. Total to pay, and your new daily ad budget:</p>
    <style>table{width:100%;border-collapse:separate;border-spacing:0 8px;margin-top:12px;font-size:21px}th{text-align:left;font-weight:800;padding:12px 14px;text-transform:uppercase;font-size:19px}td{background:#fff;text-align:center;font-weight:800;padding:12px 6px}td small{display:block;font-weight:500;font-size:16px;color:#6b7280}thead th{text-align:center;font-size:17px;color:#DC7112}thead th:first-child{text-align:left}tr td:last-child{border-radius:0 14px 14px 0}</style>
    <table><thead><tr><th>Plan</th><th>As packaged</th>${data.opts.map((o) => `<th>+$${o}/day</th>`).join('')}</tr></thead><tbody>${examples}</tbody></table>
  </div>
  ${foot}`);
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const jobs = [...pkgs.map((q) => [q.key, 1080, 1080, card(q)]), ['overview', 1080, 1350, overview()], ["plans-detail", 1080, pkgs.length > 2 ? 1560 : 1000, detail()]];
  for (const [name, w, h, html] of jobs) {
    const pg = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    await pg.setContent(html, { waitUntil: 'load' });
    await pg.screenshot({ path: path.join(outDir, `${name}.jpg`), type: 'jpeg', quality: 88 });
    await pg.close();
    console.log('wrote', `public/images/adverts/cards/${name}.jpg`);
  }
  await browser.close();
})();

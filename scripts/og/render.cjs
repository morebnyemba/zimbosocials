#!/usr/bin/env node
/**
 * Renders the 1200×630 link-preview (Open Graph) images used by
 * App\Support\Seo and SeoHead:
 *
 *   node scripts/og/render.cjs
 *
 * Background photos: scripts/og/art/{name}.jpg (text-free, made with
 * ElevenLabs image generation). Missing art falls back to the illustrated
 * mock. All copy and the price are rendered here, never in the photo.
 *
 * Writes public/images/og/{default,advertising,courses}.jpg. The "from"
 * price is read from config/adverts.php, so re-run after a price change
 * (alongside scripts/advert-cards/render.cjs).
 * Needs PHP (to read the config) and Playwright's Chromium.
 */
const { execFileSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '../..');
const outDir = path.join(root, 'public/images/og');

const raw = execFileSync('php', ['artisan', 'tinker', `--execute=echo json_encode(['from' => collect(array_keys(App\\Models\\AdvertBooking::packages()))->map(fn ($k) => App\\Models\\AdvertBooking::priceFor($k))->min()]);`], { cwd: root }).toString();
const { from } = JSON.parse(raw.slice(raw.indexOf('{')));
const price = '$' + (Number.isInteger(from) ? from : Number(from).toFixed(2));
const logo = 'data:image/png;base64,' + fs.readFileSync(path.join(root, 'public/images/zimbosocials.png')).toString('base64');

const css = `
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body { width: 1200px; height: 630px; overflow: hidden; }
body { font-family: Inter, sans-serif; color: #072A06; background: #FBF6EC; display: flex; flex-direction: column; }
.d { font-family: 'Inter Display', Inter, sans-serif; letter-spacing: -0.03em; }
.flag { display: flex; height: 12px; } .flag i { flex: 1; }
.flag i:nth-child(1) { background: #0B3E09 } .flag i:nth-child(2) { background: #F5B800 } .flag i:nth-child(3) { background: #D21034 } .flag i:nth-child(4) { background: #072A06 }
.main { flex: 1; display: grid; grid-template-columns: 1fr 400px; gap: 48px; padding: 44px 64px 0; align-items: center; }
.logo { height: 56px; }
.kick { margin-top: 30px; font-weight: 800; font-size: 20px; text-transform: uppercase; letter-spacing: .14em; color: #DC7112; }
h1 { margin-top: 12px; font-size: 64px; font-weight: 900; line-height: 1.02; }
.sub { margin-top: 18px; font-size: 25px; line-height: 1.4; color: #3f4a3e; }
.pill { display: inline-flex; align-items: center; gap: 10px; margin-top: 26px; background: #072A06; color: #fff; border-radius: 99px; padding: 12px 26px; font-weight: 800; font-size: 24px; }
.pill b { color: #F5B800; }
.foot { display: flex; justify-content: space-between; align-items: center; background: #072A06; color: rgba(255,255,255,.9); padding: 18px 64px; font-size: 20px; font-weight: 600; margin-top: 36px; }
.foot span:last-child { color: #F5B800; font-weight: 800; }
.photo h1 { font-size: 58px; }
.card { background: #fff; border-radius: 28px; box-shadow: 0 30px 60px -30px rgba(7,42,6,.45); overflow: hidden; }
`;
const page = (body) => `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>
<div class="flag"><i></i><i></i><i></i><i></i></div>${body}
<div class="foot"><span>Facebook &amp; Instagram adverts · Courses</span><span>zimbosocials.co.zw</span></div></body></html>`;

// A stylised sponsored post: what the customer gets.
const adMock = (headline, cta) => `
<div class="card" style="transform: rotate(2deg)">
  <div style="display:flex;align-items:center;gap:12px;padding:18px 20px">
    <div style="width:44px;height:44px;border-radius:50%;background:#F5B800;display:grid;place-items:center;font-weight:900">Y</div>
    <div><p style="font-weight:800;font-size:17px">Your Business</p><p style="font-size:14px;color:#6b7280">Sponsored · Harare</p></div>
  </div>
  <div style="height:200px;background:linear-gradient(135deg,#0B3E09,#1f6b1a 55%,#DC7112);display:grid;place-items:center;position:relative">
    <div style="width:74px;height:74px;border-radius:50%;background:rgba(255,255,255,.92);display:grid;place-items:center">
      <svg width="30" height="30" viewBox="0 0 24 24"><path d="M8 5v14l11-7z" fill="#072A06"/></svg>
    </div>
    <span style="position:absolute;left:14px;bottom:12px;background:rgba(0,0,0,.55);color:#fff;font-size:13px;font-weight:700;padding:4px 10px;border-radius:99px">AI video advert</span>
  </div>
  <div style="display:flex;justify-content:space-between;align-items:center;padding:16px 20px;background:#f4f1ea">
    <p style="font-weight:800;font-size:18px;max-width:200px;line-height:1.25">${headline}</p>
    <span style="background:#0B3E09;color:#fff;font-weight:800;font-size:15px;padding:10px 16px;border-radius:10px">${cta}</span>
  </div>
</div>`;

const lessons = `
<div class="card" style="padding:26px 26px 22px">
  <p style="font-weight:800;font-size:15px;letter-spacing:.12em;text-transform:uppercase;color:#DC7112">Course</p>
  <p class="d" style="font-size:30px;font-weight:900;margin-top:6px;line-height:1.1">Grow a real audience</p>
  <div style="height:10px;border-radius:99px;background:#e4dccb;margin-top:16px;overflow:hidden"><div style="width:60%;height:100%;background:#DC7112"></div></div>
  <ul style="list-style:none;margin-top:18px;display:grid;gap:12px;font-size:18px;font-weight:600">
    ${['Find who buys from you', 'Posts that get shared', 'Turn followers into sales', 'Get paid for content']
      .map((l, i) => `<li style="display:flex;gap:12px;align-items:center"><span style="width:28px;height:28px;border-radius:50%;flex:none;display:grid;place-items:center;font-size:14px;font-weight:800;${i < 2 ? 'background:#0B3E09;color:#F5B800' : 'background:#efe9dc;color:#072A06'}">${i < 2 ? '✓' : i + 1}</span>${l}</li>`).join('')}
  </ul>
</div>`;

// AI artwork (ElevenLabs, text-free) lives in scripts/og/art/{name}.jpg.
// When present it replaces the illustrated mock on the right; all copy and
// prices stay rendered here so they never drift from config.
const artFile = (name) => path.join(__dirname, 'art', `${name}.jpg`);
const art = (name) => fs.existsSync(artFile(name))
  ? 'data:image/jpeg;base64,' + fs.readFileSync(artFile(name)).toString('base64') : null;
const photoPage = (img, copy) => page(`<div style="flex:1;position:relative;overflow:hidden">
  <img src="${img}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:right center">
  <div style="position:absolute;inset:0;background:linear-gradient(90deg,#FBF6EC 0%,#FBF6EC 38%,rgba(251,246,236,.85) 52%,rgba(251,246,236,0) 72%)"></div>
  <div class="photo" style="position:relative;padding:38px 64px 0;max-width:720px">${copy}</div>
</div>`).replace('<div class="foot">', '<div class="foot" style="margin-top:0">');

const copy = {
  default: `<img class="logo" src="${logo}">
    <p class="kick">Sponsored adverts in Zimbabwe</p>
    <h1 class="d">Put your business in front of real customers.</h1>
    <p class="sub">Facebook &amp; Instagram adverts with an AI video, run for you. Ad budget included.</p>
    <span class="pill">Plans from <b>${price}</b></span>`,
  advertising: `<img class="logo" src="${logo}">
    <p class="kick">Advert packages</p>
    <h1 class="d">Facebook &amp; Instagram adverts, done for you.</h1>
    <p class="sub">Targeting, setup, an AI video and a results report. See where every dollar goes.</p>
    <span class="pill">From <b>${price}</b> · ad budget included</span>`,
  courses: `<img class="logo" src="${logo}">
    <p class="kick">Zimbo Socials courses</p>
    <h1 class="d">Learn to grow on your own.</h1>
    <p class="sub">Practical, step-by-step lessons on growing a real audience and getting paid for your content.</p>
    <span class="pill">Learn at your own pace</span>`,
};

const images = {
  default: page(`<div class="main"><div>
    <img class="logo" src="${logo}">
    <p class="kick">Sponsored adverts in Zimbabwe</p>
    <h1 class="d">Put your business in front of real customers.</h1>
    <p class="sub">Facebook &amp; Instagram adverts with an AI video, run for you. Ad budget included.</p>
    <span class="pill">Plans from <b>${price}</b></span>
  </div>${adMock('Now open in your area', 'Learn more')}</div>`),
  advertising: page(`<div class="main"><div>
    <img class="logo" src="${logo}">
    <p class="kick">Advert packages</p>
    <h1 class="d">Facebook &amp; Instagram adverts, done for you.</h1>
    <p class="sub">Targeting, setup, an AI video and a results report. See where every dollar goes.</p>
    <span class="pill">From <b>${price}</b> · ad budget included</span>
  </div>${adMock('Order today, delivered tomorrow', 'Shop now')}</div>`),
  courses: page(`<div class="main"><div>
    <img class="logo" src="${logo}">
    <p class="kick">Zimbo Socials courses</p>
    <h1 class="d">Learn to grow on your own.</h1>
    <p class="sub">Practical, step-by-step lessons on growing a real audience and getting paid for your content.</p>
    <span class="pill">Learn at your own pace</span>
  </div>${lessons}</div>`),
};

for (const name of Object.keys(images)) {
  const img = art(name);
  if (img) images[name] = photoPage(img, copy[name]);
}

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
  for (const [name, html] of Object.entries(images)) {
    const p = await ctx.newPage();
    await p.setContent(html, { waitUntil: 'load' });
    const file = path.join(outDir, `${name}.jpg`);
    await p.screenshot({ path: file, type: 'jpeg', quality: 88 });
    await p.close();
    console.log(`${file} (${fs.statSync(file).size} bytes)`);
  }
  await browser.close();
})();

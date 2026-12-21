// Browser test of the Mini App inside a simulated Telegram client.
//
//   npm run build && npm run e2e
//
// Starts the local preview server (in-memory database, stubbed Bot API, demo orders), opens the app
// the way Telegram does (signed initData, theme colours, MainButton, BackButton) and walks through the
// customer and admin flows. Every screen is captured in the light and the dark theme in tests/screens/.
// Fails on any JavaScript error in the page. E2E_SCALE=2 makes retina screenshots.
import { spawn } from 'node:child_process';
import { mkdir, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const PORT = 4174;
const BASE = `http://localhost:${PORT}`;
const OUT = fileURLToPath(new URL('./screens/', import.meta.url));
const SCALE = Number(process.env.E2E_SCALE || 1);
const MB_H = 68; // height of the simulated Telegram bottom bar

const THEMES = {
  light: {
    bg_color: '#ffffff',
    secondary_bg_color: '#efeff4',
    section_bg_color: '#ffffff',
    text_color: '#000000',
    hint_color: '#8e8e93',
    link_color: '#007aff',
    button_color: '#007aff',
    button_text_color: '#ffffff',
    header_bg_color: '#f8f8f8',
    accent_text_color: '#007aff',
    section_header_text_color: '#6d6d72',
    subtitle_text_color: '#8e8e93',
    destructive_text_color: '#ff3b30',
    bottom_bar_bg_color: '#f2f2f2',
  },
  dark: {
    bg_color: '#000000',
    secondary_bg_color: '#1c1c1d',
    section_bg_color: '#2c2c2e',
    text_color: '#ffffff',
    hint_color: '#98989e',
    link_color: '#3e88f7',
    button_color: '#3e88f7',
    button_text_color: '#ffffff',
    header_bg_color: '#1a1a1a',
    accent_text_color: '#3e88f7',
    section_header_text_color: '#8d8e93',
    subtitle_text_color: '#98989e',
    destructive_text_color: '#eb5545',
    bottom_bar_bg_color: '#1d1d1d',
  },
};

/** A stand-in for telegram-web-app.js with the parts of the WebApp API the app uses. */
const telegramMock = ({ initData, user, startParam }) => `(() => {
  const THEMES = ${JSON.stringify(THEMES)};
  const H = ${MB_H};
  const log = (window.__tgLog = []);
  const events = {};
  const mbClicks = new Set();
  const bbClicks = new Set();
  let scheme = localStorage.getItem('__tg_scheme') || 'light';
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number);
    for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; };
  const MB = {
    text: '', color: '#2481cc', textColor: '#ffffff', isVisible: false, isActive: true, isProgressVisible: false, hasShineEffect: false,
    setParams(p) {
      if (p.text !== undefined) this.text = p.text;
      if (p.color !== undefined) this.color = p.color;
      if (p.text_color !== undefined) this.textColor = p.text_color;
      if (p.is_active !== undefined) this.isActive = p.is_active;
      if (p.is_visible !== undefined) this.isVisible = p.is_visible;
      if (p.has_shine_effect !== undefined) this.hasShineEffect = p.has_shine_effect;
      draw(); return this;
    },
    setText(t) { this.text = t; draw(); return this; },
    show() { this.isVisible = true; draw(); return this; },
    hide() { this.isVisible = false; draw(); return this; },
    enable() { this.isActive = true; draw(); return this; },
    disable() { this.isActive = false; draw(); return this; },
    showProgress() { this.isProgressVisible = true; draw(); return this; },
    hideProgress() { this.isProgressVisible = false; draw(); return this; },
    onClick(f) { mbClicks.add(f); return this; },
    offClick(f) { mbClicks.delete(f); return this; },
  };
  const BB = { isVisible: false, show() { this.isVisible = true; }, hide() { this.isVisible = false; },
    onClick(f) { bbClicks.add(f); return this; }, offClick(f) { bbClicks.delete(f); return this; } };
  let bottomBar = THEMES[scheme].bottom_bar_bg_color;
  function draw() {
    if (!document.body) return void document.addEventListener('DOMContentLoaded', draw, { once: true });
    let bar = document.getElementById('tg-mb');
    if (!bar) {
      const st = document.createElement('style');
      st.textContent = 'html.tg-mb{height:calc(100% - ' + H + 'px)!important}html.tg-mb .sh,html.tg-mb .toasts{bottom:' + H + 'px!important}' +
        '#tg-mb{position:fixed;left:0;right:0;bottom:0;height:' + H + 'px;padding:9px 12px;z-index:2147483647;display:none;box-sizing:border-box}' +
        '#tg-mb button{width:100%;height:100%;border:0;border-radius:12px;font:600 16px -apple-system,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:8px}' +
        '#tg-mb i{width:18px;height:18px;border:2px solid currentColor;border-right-color:transparent;border-radius:50%;animation:tgspin .7s linear infinite}' +
        '@keyframes tgspin{to{transform:rotate(360deg)}}';
      document.head.appendChild(st);
      bar = document.createElement('div');
      bar.id = 'tg-mb';
      bar.innerHTML = '<button type="button"></button>';
      bar.firstChild.addEventListener('click', () => { if (MB.isActive) mbClicks.forEach((f) => f()); });
      document.body.appendChild(bar);
    }
    const b = bar.firstChild;
    bar.style.display = MB.isVisible ? 'block' : 'none';
    bar.style.background = bottomBar;
    b.style.background = MB.color;
    b.style.color = MB.textColor;
    b.innerHTML = MB.isProgressVisible ? '<i></i>' : '';
    if (!MB.isProgressVisible) b.textContent = MB.text;
    document.documentElement.classList.toggle('tg-mb', MB.isVisible);
  }
  const WebApp = {
    initData: ${JSON.stringify(initData)},
    initDataUnsafe: { user: ${JSON.stringify(user)}, start_param: ${JSON.stringify(startParam || undefined)}, auth_date: Math.floor(Date.now() / 1000) },
    version: '8.0', platform: 'ios', isExpanded: true,
    viewportHeight: innerHeight, viewportStableHeight: innerHeight,
    get colorScheme() { return scheme; },
    get themeParams() { return THEMES[scheme]; },
    isVersionAtLeast: (v) => cmp('8.0', String(v)) >= 0,
    ready() {}, expand() {}, close() { log.push(['close']); },
    disableVerticalSwipes() {}, enableVerticalSwipes() {},
    enableClosingConfirmation() {}, disableClosingConfirmation() {},
    setHeaderColor(c) { log.push(['header', c]); }, setBackgroundColor(c) { log.push(['bg', c]); },
    setBottomBarColor(c) { bottomBar = c; draw(); },
    onEvent(e, f) { (events[e] ||= new Set()).add(f); }, offEvent(e, f) { events[e]?.delete(f); },
    MainButton: MB, BackButton: BB,
    HapticFeedback: { impactOccurred() {}, notificationOccurred() {}, selectionChanged() {} },
    showConfirm(m, cb) { log.push(['confirm', m]); setTimeout(() => cb(true), 30); },
    showAlert(m, cb) { log.push(['alert', m]); setTimeout(() => cb && cb(), 30); },
    showPopup(p, cb) { log.push(['popup', p]); setTimeout(() => cb && cb('ok'), 30); },
    openLink(u) { log.push(['openLink', u]); },
    openTelegramLink(u) { log.push(['openTelegramLink', u]); },
    openInvoice(u, cb) { log.push(['openInvoice', u]); setTimeout(() => cb && cb('cancelled'), 50); },
    requestContact(cb) { setTimeout(() => cb(true, { responseUnsafe: { contact: { phone_number: '998901234567' } } }), 30); },
    LocationManager: { isInited: true, isLocationAvailable: true, isAccessRequested: true, isAccessGranted: true,
      init(cb) { cb && cb(); }, getLocation(cb) { cb({ latitude: 41.3111, longitude: 69.2797 }); }, openSettings() {} },
  };
  window.Telegram = { WebApp };
  window.__tg = {
    back() { bbClicks.forEach((f) => f()); },
    mainButton: () => ({ visible: MB.isVisible, text: MB.text, active: MB.isActive, color: MB.color }),
    setScheme(s) { scheme = s; localStorage.setItem('__tg_scheme', s); bottomBar = THEMES[s].bottom_bar_bg_color; (events.themeChanged || []).forEach((f) => f()); draw(); },
  };
})();`;

// ───────── helpers ─────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const fail = (msg) => {
  throw new Error(msg);
};

const startServer = async () => {
  const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/local-server.ts'], {
    env: { ...process.env, PORT: String(PORT), LOCAL_DEMO: '1' },
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  for (let i = 0; i < 120; i++) {
    try {
      const r = await fetch(`${BASE}/api/health`);
      if (r.ok && (await r.json()).configured) return child;
    } catch {
      /* not up yet */
    }
    await sleep(250);
  }
  child.kill();
  fail('local server did not start');
};

const shots = [];
const errors = [];

const openApp = async (browser, { user = 'customer', lang = 'uz', telegram = true, path = '/', startParam } = {}) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SCALE, locale: 'uz-UZ', hasTouch: true });
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`[${user}] ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && !/Failed to load resource/.test(m.text()) && errors.push(`[${user}] console: ${m.text()}`));
  let script = '';
  if (telegram) {
    const initData = await (await fetch(`${BASE}/__dev/initdata?user=${user}&lang=${lang}${startParam ? `&start=${startParam}` : ''}`)).text();
    const params = new URLSearchParams(initData);
    script = telegramMock({ initData, user: JSON.parse(params.get('user')), startParam });
  }
  await page.route('https://telegram.org/**', (route) => route.fulfill({ contentType: 'text/javascript', body: script }));
  await page.goto(BASE + path);
  await page.waitForLoadState('networkidle');
  await sleep(400);
  return { context, page };
};

/** Saves the current screen in the light and in the dark theme. */
const snap = async (page, name, { full = false, telegram = true } = {}) => {
  await sleep(420);
  for (const scheme of ['light', 'dark']) {
    if (telegram) await page.evaluate((s) => window.__tg.setScheme(s), scheme);
    else await page.emulateMedia({ colorScheme: scheme });
    await sleep(140);
    const file = `${OUT}${name}-${scheme}.png`;
    await page.screenshot({ path: file, fullPage: full });
    shots.push(file);
  }
  if (telegram) await page.evaluate(() => window.__tg.setScheme('light'));
  else await page.emulateMedia({ colorScheme: 'light' });
};

const mainButton = (page) => page.evaluate(() => window.__tg.mainButton());
const pressMain = async (page, expectText) => {
  const mb = await mainButton(page);
  if (!mb.visible) fail(`main button is hidden (expected “${expectText}”)`);
  if (expectText && !mb.text.includes(expectText)) fail(`main button says “${mb.text}”, expected “${expectText}”`);
  if (!mb.active) fail(`main button “${mb.text}” is disabled`);
  await page.click('#tg-mb button');
  await sleep(450);
};
const back = async (page) => {
  await page.evaluate(() => window.__tg.back());
  await sleep(450);
};
const scrollPage = (page, y) =>
  page.evaluate((top) => {
    const pages = [...document.querySelectorAll('.pg')].filter((p) => !p.classList.contains('pg-hidden'));
    pages[pages.length - 1]?.scrollTo({ top, behavior: 'instant' });
  }, y);

// ───────── scenarios ─────────

const customerFlow = async (browser) => {
  const { context, page } = await openApp(browser, { user: 'customer' });
  const boot = await (await fetch(`${BASE}/api/bootstrap`)).json();
  const withOptions = boot.dishes.find((d) => d.visible && d.available && d.options.length > 0);
  const simple = boot.dishes.filter((d) => d.visible && d.available && d.options.length === 0 && d.price >= 30000);

  await page.waitForSelector('.home .dcard');
  if (!(await page.locator('.brand-name').textContent())?.includes('Lazzat')) fail('brand name missing');
  if ((await page.locator('.active-order').count()) < 1) fail('active order card missing on home');
  await snap(page, '01-home');

  await scrollPage(page, 640);
  await snap(page, '02-home-menu');

  // dish with options → sheet → add to cart through the MainButton
  await page.locator('.dcard', { hasText: withOptions.name.uz }).first().click();
  await page.waitForSelector('.sh .dish-title');
  await snap(page, '03-dish-sheet');
  await pressMain(page, 'Savatga');
  if ((await page.locator('.sh:not(.sh-exit)').count()) !== 0) fail('dish sheet did not close after adding');

  // two simple dishes with the inline add button
  await scrollPage(page, 0);
  for (const d of simple.slice(0, 2)) {
    await page.evaluate((id) => {
      const card = [...document.querySelectorAll('.dcard')].find((c) => c.querySelector('.dcard-name')?.textContent === id);
      card?.scrollIntoView({ block: 'center' });
    }, d.name.uz);
    await page.locator('.dcard', { hasText: d.name.uz }).first().locator('.add').click();
    await sleep(150);
  }
  const mb = await mainButton(page);
  if (!mb.text.startsWith('Savat')) fail(`home main button: ${mb.text}`);

  await pressMain(page, 'Savat');
  await page.waitForSelector('.cart-lines .cline');
  await sleep(500);
  await snap(page, '04-cart');

  await pressMain(page, 'Rasmiylashtirish');
  await page.waitForSelector('.pay-list');
  await page.fill('input[placeholder="Koʻcha, uy raqami"]', 'Yunusobod 4-kvartal, 12-uy');
  await page.fill('input[placeholder="Podyezd"]', '3');
  await page.fill('input[placeholder="Qavat"]', '5');
  await page.fill('input[placeholder="Xonadon"]', '45');
  await snap(page, '05-checkout');
  await scrollPage(page, 900);
  await snap(page, '06-checkout-bottom');

  await pressMain(page, 'Buyurtma berish');
  await page.waitForSelector('.success-badge', { timeout: 8000 });
  await sleep(900);
  await snap(page, '07-success');

  await page.locator('.success .btn').first().click();
  await sleep(500);
  await page.goto(`${BASE}/?p=orders`);
  await page.waitForSelector('.ocard');
  await snap(page, '08-orders');
  await page.locator('.ocard').first().click();
  await page.waitForSelector('.status-hero');
  await sleep(500);
  await snap(page, '09-order', { full: false });

  await page.goto(BASE + '/');
  await page.waitForSelector('.home-avatar');
  await page.click('.home-avatar');
  await page.waitForSelector('.profile-head');
  await snap(page, '10-profile');
  await page.locator('.bonus-card').click();
  await page.waitForSelector('.bonus-card-big');
  await sleep(400);
  await snap(page, '11-bonus');
  await back(page);
  await back(page);

  await page.click('.brand');
  await page.waitForSelector('.about-head');
  await snap(page, '12-about');
  await back(page);

  await page.click('.catbar-search');
  await page.waitForSelector('.search-bar input');
  await page.fill('.search-bar input', 'osh');
  await sleep(300);
  await snap(page, '13-search');
  await back(page);

  // the language switch re-renders the app in Russian
  await page.click('.home-avatar');
  await page.waitForSelector('.profile-head');
  await page.locator('.seg-item', { hasText: 'Русский' }).click();
  await sleep(300);
  if (!(await page.locator('.ph-title, .row-title').allTextContents()).some((x) => /Мои заказы/.test(x))) fail('language switch did not translate the profile');
  await snap(page, '14-profile-ru');
  await page.locator('.seg-item', { hasText: 'Oʻzbekcha' }).click();
  await context.close();
};

const rateFlow = async (browser) => {
  const auth = { authorization: `tma ${await (await fetch(`${BASE}/__dev/initdata?user=customer`)).text()}` };
  const { orders } = await (await fetch(`${BASE}/api/orders`, { headers: auth })).json();
  let unrated = null;
  for (const o of orders.filter((x) => x.status === 'done')) {
    const { order } = await (await fetch(`${BASE}/api/orders/${o.id}`, { headers: auth })).json();
    if (!order.rated) {
      unrated = order;
      break;
    }
  }
  if (!unrated) fail('no unrated finished order to test the rating screen');
  const { context, page } = await openApp(browser, { user: 'customer', path: `/?p=rate&id=${unrated.id}` });
  await page.waitForSelector('.rate-card');
  await page.locator('.rate-card').first().locator('.star-input button').nth(4).click();
  await sleep(200);
  await snap(page, '15-rate');
  await context.close();
};

const adminFlow = async (browser) => {
  const { context, page } = await openApp(browser, { user: 'owner', path: '/?p=admin' });
  await page.waitForSelector('.admin-tiles');
  await sleep(300);
  await snap(page, '20-admin');

  await page.locator('.admin-tile', { hasText: 'Statistika' }).click();
  await page.waitForSelector('.tiles .tile');
  await snap(page, '21-admin-stats-today');
  await page.locator('.seg-item', { hasText: '30' }).click();
  await page.waitForSelector('.chart svg path');
  await sleep(600);
  await snap(page, '22-admin-stats-30d');
  await scrollPage(page, 560);
  await snap(page, '23-admin-stats-more');
  await back(page);

  await page.locator('.admin-tile', { hasText: 'Buyurtmalar' }).click();
  await page.waitForSelector('.ocard-admin');
  await snap(page, '24-admin-orders');
  await page.locator('.ocard-admin.is-new').first().click();
  await page.waitForSelector('.cust');
  await sleep(400);
  await snap(page, '25-admin-order');
  await pressMain(page, '');
  await sleep(400);
  await back(page);
  await back(page);

  await page.locator('.admin-tile', { hasText: 'Menyu' }).click();
  await page.waitForSelector('.mrow');
  await snap(page, '26-admin-menu');
  await page.locator('.mrow').first().click();
  await page.waitForSelector('.photo-field');
  await sleep(300);
  await snap(page, '27-admin-dish');
  await back(page);
  await back(page);

  await page.locator('.admin-tile', { hasText: 'Aksiyalar' }).click();
  await page.waitForSelector('.mrow, .banner-admin');
  await snap(page, '28-admin-promos');
  await back(page);

  await page.locator('.admin-tile', { hasText: 'Sozlamalar' }).click();
  await page.waitForSelector('.swatches');
  await snap(page, '29-admin-settings');
  await back(page);

  await page.locator('.admin-tile', { hasText: 'Sharhlar' }).click();
  await page.waitForSelector('.page');
  await sleep(500);
  await snap(page, '30-admin-reviews');
  await context.close();
};

const browserFlow = async (browser) => {
  // the same link opened in a normal browser: read-only menu with an "open in Telegram" bar
  const { context, page } = await openApp(browser, { telegram: false });
  await page.waitForSelector('.browser-bar');
  await snap(page, '40-browser-home', { telegram: false });
  await page.goto(`${BASE}/setup?code=LOCAL-SETUP-CODE`);
  await page.waitForSelector('.setup-card');
  await sleep(500);
  await snap(page, '41-setup-done', { telegram: false });
  await page.goto(`${BASE}/setup?code=wrong`);
  await page.waitForSelector('.setup-error');
  await snap(page, '42-setup-wrong-code', { telegram: false });
  await context.close();
};

// ───────── run ─────────

await rm(OUT, { recursive: true, force: true });
await mkdir(OUT, { recursive: true });
const server = await startServer();
const browser = await chromium.launch();
let failed = null;
try {
  for (const [name, flow] of [
    ['customer', customerFlow],
    ['rating', rateFlow],
    ['admin', adminFlow],
    ['browser', browserFlow],
  ]) {
    const t = Date.now();
    await flow(browser);
    console.log(`✓ ${name} flow (${((Date.now() - t) / 1000).toFixed(1)}s)`);
  }
  if (errors.length) fail(`page errors:\n${errors.join('\n')}`);
} catch (e) {
  failed = e;
} finally {
  await browser.close();
  server.kill();
}
console.log(`${shots.length} screenshots in tests/screens/`);
if (failed) {
  console.error('✗', failed.message);
  process.exit(1);
}

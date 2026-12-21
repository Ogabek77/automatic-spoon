// Local preview of the whole app without Vercel, Neon or a real Telegram bot.
//
//   npm run build && npm run local        → http://localhost:3000
//
// The API runs on an in-memory Postgres (PGlite) and every Telegram Bot API call is answered by a stub,
// so nothing leaves this machine. By default the bot is "connected" and user 111 is the owner.
// Options (environment variables):
//   PORT=3000              port to listen on
//   LOCAL_AUTOSETUP=0      start unconfigured, to try the /setup page by hand
//   LOCAL_ALWAYS_OPEN=1    open 24/7, so ordering works at any time of day
//   LOCAL_DEMO=1           add a few weeks of demo orders and reviews (for the admin statistics)
// Dev-only helpers live under /__dev. This file is not part of the Vercel deployment.
import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import handler from '../api/index.js';
import { handle } from '../api/_lib/router.js';
import { db, setDb } from '../api/_lib/db.js';
import { setTelegramFetch } from '../api/_lib/tg.js';
import { signInitData } from '../api/_lib/auth.js';
import { createPgliteDb } from './pglite-db.js';

const PORT = Number(process.env.PORT || 3000);
const ORIGIN = `http://localhost:${PORT}`;
const BOT_TOKEN = '123456789:AAFakeLocalPreviewTokenOnly_abcdefghij';
process.env.SETUP_CODE ||= 'LOCAL-SETUP-CODE';
// Telegram only accepts https webhooks; the address is never called here because the Bot API is stubbed
process.env.PUBLIC_URL ||= 'https://lazzat-local.example';
const DIST = resolve(process.cwd(), 'dist');

export const USERS = {
  owner: { id: 111, first_name: 'Aziz', last_name: 'Karimov', username: 'aziz_lazzat', language_code: 'uz' },
  customer: { id: 222, first_name: 'Dilnoza', last_name: 'Rahimova', username: 'dilnoza_r', language_code: 'uz' },
  guest: { id: 333, first_name: 'Sardor', username: 'sardor', language_code: 'ru' },
} as const;
type UserKey = keyof typeof USERS;

const initDataFor = (key: UserKey, lang?: string, startParam?: string) => {
  const u = { ...USERS[key], ...(lang ? { language_code: lang } : {}) };
  const fields: Record<string, string> = {
    auth_date: String(Math.floor(Date.now() / 1000)),
    query_id: `AAE${u.id}`,
    user: JSON.stringify(u),
  };
  if (startParam) fields.start_param = startParam;
  return signInitData(fields, BOT_TOKEN);
};

// ───────── Telegram Bot API stub ─────────

let webhookSecret = '';
let msgId = 1;
const tgLog: { method: string; params: unknown }[] = [];
setTelegramFetch((async (url: string | URL, init?: RequestInit) => {
  const method = String(url).split('/').pop() || '';
  let params: any = {};
  try {
    params = typeof init?.body === 'string' ? JSON.parse(init.body) : {};
  } catch {
    params = {};
  }
  tgLog.push({ method, params });
  if (tgLog.length > 200) tgLog.shift();
  if (method === 'setWebhook') webhookSecret = params.secret_token || '';
  let result: unknown = true;
  if (method === 'getMe') result = { id: 123456789, is_bot: true, first_name: 'Lazzat', username: 'lazzat_local_bot' };
  else if (/^send|^copyMessage$/.test(method)) result = { message_id: ++msgId };
  else if (method === 'createInvoiceLink') result = 'https://t.me/$local_invoice';
  else if (method === 'getWebhookInfo') result = { url: `${process.env.PUBLIC_URL}/api/bot`, pending_update_count: 0 };
  if (process.env.LOCAL_LOG_TG) console.log('[tg]', method);
  return new Response(JSON.stringify({ ok: true, result }), { headers: { 'content-type': 'application/json' } });
}) as typeof fetch);

// ───────── database + optional demo data ─────────

const pg = await createPgliteDb();
setDb(pg);

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const url = new URL(path, ORIGIN);
  const res = await handle({ method, path: url.pathname, query: url.searchParams, headers, body, origin: ORIGIN });
  if (res.status >= 400) throw new Error(`${method} ${path} → ${res.status} ${JSON.stringify(res.body)}`);
  return res.body as any;
};
const as = (key: UserKey) => ({ authorization: `tma ${initDataFor(key)}` });

const autosetup = async () => {
  const r = await call('POST', '/api/setup', { code: process.env.SETUP_CODE, token: BOT_TOKEN });
  const claim = String(r.claimLink).split('own_')[1];
  const o = USERS.owner;
  await call('POST', '/api/bot', { message: { message_id: 1, from: o, chat: { id: o.id, type: 'private' }, text: `/start own_${claim}` } }, {
    'x-telegram-bot-api-secret-token': webhookSecret,
  });
};

const alwaysOpen = () => call('PATCH', '/api/admin/settings', { settings: { hours: { open: '00:00', close: '00:00', daysOff: [] } } }, as('owner'));

// deterministic pseudo-random numbers, so every run shows the same demo statistics
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
const pickOne = <T,>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];

const demoData = async () => {
  const boot = await call('GET', '/api/bootstrap');
  const dishes = (boot.dishes as any[]).filter((d) => d.visible && d.available && d.options.length === 0);
  const mains = dishes.filter((d) => d.price >= 35000);
  const extras = dishes.filter((d) => d.price < 35000);
  const names = ['Ali', 'Malika', 'Jasur', 'Nodira', 'Bekzod', 'Madina', 'Sherzod', 'Gulnoza'];
  const DAY = 86400_000;
  const tashkentMidnight = Math.floor((Date.now() + 5 * 3600_000) / DAY) * DAY - 5 * 3600_000;
  const ids: number[] = [];
  for (let i = 0; i < 46; i++) {
    const main = pickOne(mains);
    const items = [{ dishId: main.id, qty: 1 + Math.floor(rnd() * 2), options: {} }];
    let sum = main.price * items[0].qty;
    for (let k = Math.floor(rnd() * 3); k > 0 || sum < 60000; k--) {
      const x = pickOne(extras);
      items.push({ dishId: x.id, qty: 1, options: {} });
      sum += x.price;
    }
    const type = pickOne(['delivery', 'delivery', 'delivery', 'pickup', 'dinein'] as const);
    const user = i % 3 === 0 ? 'customer' : 'guest';
    const r = await call(
      'POST',
      '/api/orders',
      {
        items,
        type,
        payment: 'cash',
        name: pickOne(names),
        phone: `90 ${100 + i} 12 34`,
        address: { text: `Chilonzor ${1 + (i % 20)}-kvartal, ${10 + i}-uy` },
        tableNo: String(1 + (i % 12)),
        cutlery: 1,
      },
      as(user),
    );
    ids.push(r.order.id);
  }
  // spread the orders over the last 3 weeks, during opening hours, and finish most of them
  const d = db();
  for (let i = 0; i < ids.length; i++) {
    const daysAgo = i < 6 ? 0 : 1 + Math.floor(rnd() * 20);
    const minutes = (11 + Math.floor(rnd() * 11)) * 60 + Math.floor(rnd() * 60);
    let at = tashkentMidnight - daysAgo * DAY + minutes * 60_000;
    if (at > Date.now() - 20 * 60_000) at = Date.now() - (30 + i * 9) * 60_000;
    const status = i < 2 ? 'new' : i === 2 ? 'cooking' : i === 9 ? 'cancelled' : 'done';
    const t0 = new Date(at).toISOString();
    const steps = status === 'done' ? ['new', 'accepted', 'cooking', 'done'] : status === 'cooking' ? ['new', 'accepted', 'cooking'] : [status === 'cancelled' ? 'cancelled' : 'new'];
    const history = steps.map((st, k) => ({ status: st, at: new Date(at + k * 11 * 60_000).toISOString(), by: k ? 'admin:111' : 'customer' }));
    await d.q(`UPDATE orders SET status = $2, created_at = $3, updated_at = $3, history = $4::jsonb WHERE id = $1`, [ids[i], status, t0, JSON.stringify(history)]);
  }
  // a couple of reviews from the regular customer
  const mine = await call('GET', '/api/orders', undefined, as('customer'));
  const done = (mine.orders as any[]).filter((o) => o.status === 'done').slice(0, 4);
  const texts = ['Juda mazali, tez yetkazishdi!', 'Osh zoʻr, porsiya katta 👍', '', 'Hammasi yoqdi, rahmat!'];
  for (const [n, o] of done.entries()) {
    const full = await call('GET', `/api/orders/${o.id}`, undefined, as('customer'));
    const ratings = (full.order.items as any[]).map((it) => ({ dishId: it.dishId, rating: n === 2 ? 4 : 5, text: texts[n] }));
    await call('POST', `/api/orders/${o.id}/review`, { ratings }, as('customer')).catch(() => undefined);
  }
};

if (process.env.LOCAL_AUTOSETUP !== '0') {
  await autosetup();
  if (process.env.LOCAL_ALWAYS_OPEN === '1' || process.env.LOCAL_DEMO === '1') await alwaysOpen();
  if (process.env.LOCAL_DEMO === '1') await demoData();
}

// ───────── HTTP server: static files, API, dev helpers ─────────

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.woff2': 'font/woff2',
};

const serveStatic = async (pathname: string, res: http.ServerResponse) => {
  let file = resolve(DIST, `.${decodeURIComponent(pathname)}`);
  if (file !== DIST && !file.startsWith(DIST + sep)) {
    res.statusCode = 403;
    return res.end();
  }
  try {
    if ((await stat(file)).isDirectory()) file = join(file, 'index.html');
  } catch {
    file = join(DIST, 'index.html'); // client-side routes such as /setup
  }
  try {
    const body = await readFile(file);
    res.setHeader('content-type', TYPES[extname(file)] || 'application/octet-stream');
    res.setHeader('cache-control', file.includes(`${sep}assets${sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache');
    res.end(body);
  } catch {
    res.statusCode = 404;
    res.end('Build the app first: npm run build');
  }
};

const dev = (url: URL, res: http.ServerResponse) => {
  res.setHeader('cache-control', 'no-store');
  if (url.pathname === '/__dev/initdata') {
    const key = (url.searchParams.get('user') || 'customer') as UserKey;
    if (!USERS[key]) {
      res.statusCode = 400;
      return res.end('unknown user');
    }
    res.setHeader('content-type', 'text/plain; charset=utf-8');
    return res.end(initDataFor(key, url.searchParams.get('lang') || undefined, url.searchParams.get('start') || undefined));
  }
  if (url.pathname === '/__dev/telegram') {
    res.setHeader('content-type', 'application/json');
    return res.end(JSON.stringify(tgLog.slice(-50)));
  }
  res.statusCode = 404;
  res.end();
};

http
  .createServer(async (req, res) => {
    const url = new URL(req.url || '/', ORIGIN);
    try {
      if (url.pathname.startsWith('/__dev/')) return dev(url, res);
      if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
        req.headers['x-forwarded-proto'] = 'http';
        return await handler(req, res);
      }
      return await serveStatic(url.pathname, res);
    } catch (e) {
      console.error(e);
      res.statusCode = 500;
      res.end('Internal error');
    }
  })
  .listen(PORT, () => {
    console.log(`Lazzat local preview: ${ORIGIN}`);
    console.log(`Setup page:           ${ORIGIN}/setup?code=${encodeURIComponent(String(process.env.SETUP_CODE))}`);
  });

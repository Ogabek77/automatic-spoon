// End-to-end API tests against a real Postgres engine (PGlite) with a mocked Telegram API.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createPgliteDb } from '../scripts/pglite-db.js';
import { setDb, db } from '../api/_lib/db.js';
import { handle, type Req } from '../api/_lib/router.js';
import { setTelegramFetch } from '../api/_lib/tg.js';
import { signInitData } from '../api/_lib/auth.js';
import { clearCaches, getSecrets } from '../api/_lib/settings.js';
import { expirePending } from '../api/_lib/orders.js';
import { clearBootCache } from '../api/_lib/menu.js';

const BOT_TOKEN = '123456789:AAFakeTokenForTestsOnly_abcdefghijklmn';
process.env.SETUP_CODE = 'TEST-CODE-0001';
process.env.PUBLIC_URL = 'https://lazzat-kafe.vercel.app';

const calls: { method: string; params: any }[] = [];
let close: () => Promise<void>;

before(async () => {
  const pg = await createPgliteDb();
  close = pg.close;
  setDb(pg);
  setTelegramFetch((async (url: string | URL, init?: RequestInit) => {
    const method = String(url).split('/').pop()!;
    const params = init?.body ? JSON.parse(String(init.body)) : {};
    calls.push({ method, params });
    let result: any = true;
    if (method === 'getMe') result = { id: 123456789, is_bot: true, first_name: 'Lazzat', username: 'lazzat_test_bot' };
    if (method === 'sendMessage') result = { message_id: calls.length };
    if (method === 'createInvoiceLink') result = 'https://t.me/$invoice123';
    if (method === 'getWebhookInfo') result = { url: 'https://lazzat-kafe.vercel.app/api/bot' };
    return new Response(JSON.stringify({ ok: true, result }), { headers: { 'content-type': 'application/json' } });
  }) as typeof fetch);
});

after(async () => {
  await close?.();
});

const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
  const url = new URL(path, 'https://lazzat-kafe.vercel.app');
  const req: Req = { method, path: url.pathname, query: url.searchParams, headers, body, origin: 'https://lazzat-kafe.vercel.app' };
  const res = await handle(req);
  return { status: res.status, body: res.body as any };
};

const tma = (user: { id: number; first_name: string; language_code?: string }) => ({
  authorization:
    'tma ' +
    signInitData(
      {
        auth_date: String(Math.floor(Date.now() / 1000)),
        query_id: 'AAE' + user.id,
        user: JSON.stringify({ username: 'u' + user.id, language_code: 'uz', ...user }),
      },
      BOT_TOKEN,
    ),
});

const OWNER = { id: 111, first_name: 'Owner' };
const CUSTOMER = { id: 222, first_name: 'Ali' };
let webhookSecret = '';
const hook = (update: unknown) => call('POST', '/api/bot', update, { 'x-telegram-bot-api-secret-token': webhookSecret });

test('health and seeded bootstrap', async () => {
  const h = await call('GET', '/api/health');
  assert.equal(h.status, 200);
  const b = await call('GET', '/api/bootstrap');
  assert.equal(b.status, 200);
  assert.equal(b.body.configured, false);
  assert.equal(b.body.categories.length, 8);
  assert.ok(b.body.dishes.length >= 35);
  assert.equal(b.body.banners.length, 4);
  assert.equal(b.body.settings.name, 'Lazzat');
  assert.equal(b.body.settings.delivery.minOrder, 50000);
  assert.equal(b.body.settings.bonus.percent, 3);
  const setBanner = b.body.banners.find((x: any) => x.linkType === 'dish');
  assert.ok(Number(setBanner.linkValue) > 0, 'dish banner links to a real dish id');
});

test('setup is protected and connects the bot', async () => {
  assert.equal((await call('POST', '/api/setup', { code: 'nope', token: BOT_TOKEN })).status, 403);
  assert.equal((await call('POST', '/api/setup', { code: 'TEST-CODE-0001', token: 'bad' })).status, 400);
  const r = await call('POST', '/api/setup', { code: 'test-code-0001', token: BOT_TOKEN });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.bot.username, 'lazzat_test_bot');
  assert.match(r.body.claimLink, /^https:\/\/t\.me\/lazzat_test_bot\?start=own_/);
  const wh = calls.find((c) => c.method === 'setWebhook')!;
  assert.equal(wh.params.url, 'https://lazzat-kafe.vercel.app/api/bot');
  assert.ok(calls.some((c) => c.method === 'setChatMenuButton' && c.params.menu_button.web_app.url === 'https://lazzat-kafe.vercel.app/'));
  webhookSecret = wh.params.secret_token;
  assert.ok(webhookSecret.length >= 32);

  // owner claims the app through the bot
  const code = r.body.claimLink.split('own_')[1];
  assert.equal((await call('POST', '/api/bot', {}, { 'x-telegram-bot-api-secret-token': 'wrong' })).status, 401);
  await hook({ message: { message_id: 1, from: OWNER, chat: { id: OWNER.id, type: 'private' }, text: `/start own_${code}` } });
  const me = await call('POST', '/api/me', {}, tma(OWNER));
  assert.equal(me.status, 200);
  assert.equal(me.body.isOwner, true);
  assert.equal(me.body.isAdmin, true);
  const st = await call('GET', '/api/setup/status?code=TEST-CODE-0001');
  assert.equal(st.body.owner.id, OWNER.id);
  assert.equal(st.body.claimLink, '');
  // a reused claim link must not work for someone else
  await hook({ message: { message_id: 2, from: CUSTOMER, chat: { id: CUSTOMER.id, type: 'private' }, text: `/start own_${code}` } });
  const c = await call('POST', '/api/me', {}, tma(CUSTOMER));
  assert.equal(c.body.isAdmin, false);
});

test('auth rejects forged init data', async () => {
  const bad = { authorization: tma(CUSTOMER).authorization.replace(/hash=[a-f0-9]+/, 'hash=' + '0'.repeat(64)) };
  assert.equal((await call('POST', '/api/me', {}, bad)).status, 401);
  assert.equal((await call('GET', '/api/admin/stats', undefined, tma(CUSTOMER))).status, 403);
});

const dishId = async (uz: string) => Number((await db().q(`SELECT id FROM dishes WHERE name->>'uz' = $1`, [uz]))[0].id);

test('quote: options, minimum order, promo and delivery fee', async () => {
  const osh = await dishId('Toʻy oshi');
  const small = await call('POST', '/api/quote', { items: [{ dishId: osh, qty: 1, options: {} }], type: 'delivery' }, tma(CUSTOMER));
  assert.equal(small.status, 200);
  assert.equal(small.body.subtotal, 45000);
  assert.ok(small.body.problems.includes('min_order'));
  assert.equal(small.body.deliveryFee, 15000);

  const q = await call(
    'POST',
    '/api/quote',
    { items: [{ dishId: osh, qty: 2, options: { portion: ['big'], extra: ['qazi', 'egg'] } }], type: 'delivery', promo: 'salom15' },
    tma(CUSTOMER),
  );
  // (45000 + 20000 + 15000 + 5000) * 2 = 170000 → free delivery, 15% capped at 30000 → 25500
  assert.equal(q.body.subtotal, 170000);
  assert.equal(q.body.deliveryFee, 0);
  assert.equal(q.body.promo.ok, true);
  assert.equal(q.body.discount, 25500);
  assert.equal(q.body.total, 144500);
  assert.deepEqual(q.body.problems, []);
  assert.equal(q.body.items[0].options.length, 3);
});

let firstOrderId = 0;
test('cash order → admin notification → status flow → cashback', async () => {
  // the cafe works 10:00–23:00; open it around the clock so the tests pass at any time of day
  const open = await call('PATCH', '/api/admin/settings', { settings: { hours: { open: '00:00', close: '00:00', daysOff: [] } } }, tma(OWNER));
  assert.equal(open.status, 200, JSON.stringify(open.body));
  const osh = await dishId('Toʻy oshi');
  const tea = await dishId('Koʻk choy (choynak)');
  calls.length = 0;
  const r = await call(
    'POST',
    '/api/orders',
    {
      items: [
        { dishId: osh, qty: 2, options: {} },
        { dishId: tea, qty: 1, options: {} },
      ],
      type: 'delivery',
      payment: 'cash',
      promo: 'SALOM15',
      name: 'Ali',
      phone: '90 123 45 67',
      address: { text: 'Yunusobod 4-kvartal, 12-uy', entrance: '3', floor: '5', apartment: '45', lat: 41.36, lon: 69.28 },
      comment: 'Domofon ishlamaydi',
      cutlery: 2,
    },
    tma(CUSTOMER),
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const o = r.body.order;
  firstOrderId = o.id;
  assert.ok(o.id >= 1001);
  assert.equal(o.status, 'new');
  assert.equal(o.subtotal, 95000);
  assert.equal(o.discount, 14250);
  assert.equal(o.deliveryFee, 15000);
  assert.equal(o.total, 95750);
  assert.equal(o.customer.phone, '+998901234567');
  const meAfter = await call('POST', '/api/me', {}, tma(CUSTOMER));
  assert.equal(meAfter.body.phone, '+998901234567', 'phone is remembered for the next order');
  const adminMsg = calls.find((c) => c.method === 'sendMessage' && c.params.chat_id === OWNER.id);
  assert.ok(adminMsg, 'owner got the order');
  assert.match(adminMsg!.params.text, /Yangi buyurtma #\d+/);
  assert.ok(adminMsg!.params.reply_markup.inline_keyboard[0][0].callback_data.endsWith(':accepted'));
  assert.ok(calls.some((c) => c.method === 'sendLocation'));
  assert.ok(calls.some((c) => c.method === 'sendMessage' && c.params.chat_id === CUSTOMER.id));

  // promo is now used: second use must fail
  const again = await call('POST', '/api/quote', { items: [{ dishId: osh, qty: 2, options: {} }], type: 'delivery', promo: 'SALOM15' }, tma(CUSTOMER));
  assert.equal(again.body.promo.ok, false);

  // admin moves the order through the flow using the Telegram buttons and the panel
  calls.length = 0;
  await hook({ callback_query: { id: 'cq1', from: OWNER, data: `os:${o.id}:accepted` } });
  assert.ok(calls.some((c) => c.method === 'editMessageText'));
  assert.ok(calls.some((c) => c.method === 'answerCallbackQuery'));
  // a customer pressing admin buttons is refused
  await hook({ callback_query: { id: 'cq2', from: CUSTOMER, data: `os:${o.id}:done` } });
  for (const s of ['cooking', 'delivering']) {
    const st = await call('POST', `/api/admin/orders/${o.id}/status`, { status: s }, tma(OWNER));
    assert.equal(st.status, 200, JSON.stringify(st.body));
    assert.equal(st.body.order.status, s);
  }
  const before = (await call('POST', '/api/me', {}, tma(CUSTOMER))).body.bonus;
  const done = await call('POST', `/api/admin/orders/${o.id}/status`, { status: 'done' }, tma(OWNER));
  assert.equal(done.body.order.status, 'done');
  assert.equal(done.body.order.paymentStatus, 'paid');
  // 3% of (95750 - 15000)
  assert.equal(done.body.order.bonusEarned, 2422);
  const after = (await call('POST', '/api/me', {}, tma(CUSTOMER))).body.bonus;
  assert.equal(after - before, 2422);
  // finished orders cannot be changed again
  assert.equal((await call('POST', `/api/admin/orders/${o.id}/status`, { status: 'cancelled' }, tma(OWNER))).status, 409);
  const sold = await db().q(`SELECT sold FROM dishes WHERE id = $1`, [osh]);
  assert.equal(Number(sold[0].sold), 2);
});

test('reviews update dish rating once', async () => {
  const osh = await dishId('Toʻy oshi');
  const r = await call('POST', `/api/orders/${firstOrderId}/review`, { ratings: [{ dishId: osh, rating: 5, text: 'Zoʻr!' }] }, tma(CUSTOMER));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.saved, 1);
  assert.equal((await call('POST', `/api/orders/${firstOrderId}/review`, { ratings: [{ dishId: osh, rating: 1 }] }, tma(CUSTOMER))).status, 409);
  clearBootCache();
  const b = await call('GET', '/api/bootstrap');
  const d = b.body.dishes.find((x: any) => x.id === osh);
  assert.equal(d.rating, 5);
  assert.equal(d.ratingCount, 1);
  const list = await call('GET', `/api/dishes/${osh}/reviews`);
  assert.equal(list.body.reviews[0].text, 'Zoʻr!');
});

test('online payment (Click) with pre-checkout and successful payment', async () => {
  const s = await call(
    'PATCH',
    '/api/admin/settings',
    { clickToken: '398062629:TEST:999999999_F91D8F69C042267444B74CC0B3C747757EB0E065' },
    tma(OWNER),
  );
  assert.equal(s.status, 200, JSON.stringify(s.body));
  assert.equal(s.body.payments.click.set, true);
  assert.equal(s.body.payments.click.test, true);
  assert.ok(!JSON.stringify(s.body).includes('F91D8F69'), 'token is never returned');
  const lag = await dishId('Lagʻmon');
  calls.length = 0;
  const r = await call(
    'POST',
    '/api/orders',
    { items: [{ dishId: lag, qty: 2, options: {} }], type: 'pickup', payment: 'click', name: 'Ali', phone: '+998901234567' },
    tma(CUSTOMER),
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.order.status, 'pending_payment');
  assert.equal(r.body.invoiceLink, 'https://t.me/$invoice123');
  const inv = calls.find((c) => c.method === 'createInvoiceLink')!;
  assert.equal(inv.params.currency, 'UZS');
  assert.equal(inv.params.prices[0].amount, 76000 * 100);
  assert.ok(!calls.some((c) => c.method === 'sendMessage'), 'no admin message before payment');

  const id = r.body.order.id;
  calls.length = 0;
  await hook({ pre_checkout_query: { id: 'pcq', from: CUSTOMER, currency: 'UZS', total_amount: 7600000, invoice_payload: `order:${id}` } });
  const ans = calls.find((c) => c.method === 'answerPreCheckoutQuery')!;
  assert.equal(ans.params.ok, true);
  await hook({ pre_checkout_query: { id: 'pcq2', from: CUSTOMER, currency: 'UZS', total_amount: 100, invoice_payload: `order:${id}` } });
  assert.equal(calls.filter((c) => c.method === 'answerPreCheckoutQuery')[1].params.ok, false);

  await hook({
    message: {
      message_id: 9,
      from: CUSTOMER,
      chat: { id: CUSTOMER.id, type: 'private' },
      successful_payment: { currency: 'UZS', total_amount: 7600000, invoice_payload: `order:${id}`, telegram_payment_charge_id: 't1', provider_payment_charge_id: 'p1' },
    },
  });
  const o = await call('GET', `/api/orders/${id}`, undefined, tma(CUSTOMER));
  assert.equal(o.body.order.status, 'new');
  assert.equal(o.body.order.paymentStatus, 'paid');
  assert.ok(calls.some((c) => c.method === 'sendMessage' && c.params.chat_id === OWNER.id));
  // paid orders cannot be cancelled by the customer
  assert.equal((await call('POST', `/api/orders/${id}/cancel`, {}, tma(CUSTOMER))).status, 409);
});

test('bonus spending is refunded on cancel; pending payments expire', async () => {
  const set = await dishId('Shashlik seti (5 six)');
  const me = (await call('POST', '/api/me', {}, tma(CUSTOMER))).body;
  assert.ok(me.bonus > 0);
  const r = await call(
    'POST',
    '/api/orders',
    { items: [{ dishId: set, qty: 1, options: {} }], type: 'dinein', payment: 'cash', useBonus: true, name: 'Ali', tableNo: '7' },
    tma(CUSTOMER),
  );
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.order.bonusUsed, me.bonus);
  assert.equal((await call('POST', '/api/me', {}, tma(CUSTOMER))).body.bonus, 0);
  const c = await call('POST', `/api/orders/${r.body.order.id}/cancel`, {}, tma(CUSTOMER));
  assert.equal(c.body.order.status, 'cancelled');
  assert.equal((await call('POST', '/api/me', {}, tma(CUSTOMER))).body.bonus, me.bonus);

  const p = await call(
    'POST',
    '/api/orders',
    { items: [{ dishId: set, qty: 1, options: {} }], type: 'pickup', payment: 'click', useBonus: true, name: 'Ali', phone: '901234567' },
    tma(CUSTOMER),
  );
  assert.equal(p.body.order.status, 'pending_payment');
  await db().q(`UPDATE orders SET created_at = now() - interval '31 minutes' WHERE id = $1`, [p.body.order.id]);
  const expired = await expirePending(true);
  assert.equal(expired.length, 1);
  assert.equal((await call('POST', '/api/me', {}, tma(CUSTOMER))).body.bonus, me.bonus);
});

test('admin: menu CRUD, images, promos, stats, admins', async () => {
  const A = tma(OWNER);
  const cat = await call('POST', '/api/admin/categories', { name: { uz: 'Sho‘rvalar', ru: 'Супы' }, emoji: '🍲' }, A);
  assert.equal(cat.status, 200);
  const dish = await call(
    'POST',
    '/api/admin/dishes',
    {
      categoryId: cat.body.id,
      name: { uz: 'Mastava', ru: 'Мастава' },
      price: 30000,
      oldPrice: 35000,
      badges: ['new', 'bogus'],
      options: [{ name: { uz: 'Hajmi' }, type: 'single', required: true, options: [{ name: { uz: 'Kichik' }, price: 0 }, { name: { uz: 'Katta' }, price: 9000 }] }],
    },
    A,
  );
  assert.equal(dish.status, 200, JSON.stringify(dish.body));
  assert.deepEqual(dish.body.badges, ['new']);
  assert.equal(dish.body.options[0].options.length, 2);
  assert.equal((await call('DELETE', `/api/admin/categories/${cat.body.id}`, undefined, A)).status, 409);
  const off = await call('PATCH', `/api/admin/dishes/${dish.body.id}`, { available: false }, A);
  assert.equal(off.body.available, false);
  // unavailable dishes cannot be ordered
  const q = await call('POST', '/api/quote', { items: [{ dishId: dish.body.id, qty: 3, options: {} }], type: 'pickup' }, tma(CUSTOMER));
  assert.ok(q.body.problems.includes(`unavailable:${dish.body.id}`));

  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const up = await call('POST', '/api/admin/upload', { data: `data:image/png;base64,${png}` }, A);
  assert.equal(up.status, 200);
  const img = await handle({ method: 'GET', path: `/api/img/${up.body.id}`, query: new URLSearchParams(), headers: {}, body: undefined, origin: '' });
  assert.equal(img.status, 200);
  assert.equal(img.headers?.['content-type'], 'image/png');

  const promo = await call('POST', '/api/admin/promos', { code: 'yoz-20', type: 'percent', value: 20, minOrder: 0 }, A);
  assert.equal(promo.status, 200, JSON.stringify(promo.body));
  assert.equal(promo.body.code, 'YOZ-20');
  assert.equal((await call('POST', '/api/admin/promos', { code: 'YOZ-20', type: 'percent', value: 5 }, A)).status, 409);

  for (const range of ['today', '7d', '30d']) {
    const st = await call('GET', `/api/admin/stats?range=${range}`, undefined, A);
    assert.equal(st.status, 200, JSON.stringify(st.body));
    assert.ok(st.body.kpi.revenue > 0);
    assert.ok(st.body.top.length > 0);
  }

  const adm = await call('POST', '/api/admin/admins', { id: '333' }, A);
  assert.ok(adm.body.admins.some((a: any) => a.id === 333));
  const rm = await call('DELETE', '/api/admin/admins/333', undefined, A);
  assert.ok(!rm.body.admins.some((a: any) => a.id === 333));

  const orders = await call('GET', '/api/admin/orders?group=all', undefined, A);
  assert.ok(orders.body.orders.length >= 3);

  const settings = await call('PATCH', '/api/admin/settings', { settings: { name: 'Lazzat Plus', accent: '#E11D48', phone: '+998 90 000 00 00' } }, A);
  assert.equal(settings.body.settings.name, 'Lazzat Plus');
  clearCaches();
  assert.equal((await getSecrets()).botUsername, 'lazzat_test_bot');
});

import { timingSafeEqual } from 'node:crypto';
import * as A from './admin.js';
import { authenticate, getUser, requireAdmin, updateUserFields, upsertUser, type Ctx } from './auth.js';
import { handleUpdate } from './bot.js';
import { db, hasDb } from './db.js';
import { getBootstrap } from './menu.js';
import { appLink, notifyAdminsNewOrder, notifyCustomer, publicUrl, refreshAdminMessages } from './notify.js';
import {
  activeOrders,
  cancelOrder,
  createInvoiceLink,
  createOrder,
  dishReviews,
  getOrder,
  listUserOrders,
  quote,
  setStatus,
  submitReviews,
  summarize,
} from './orders.js';
import { ensureReady } from './schema.js';
import { getSecrets } from './settings.js';
import { connectBot, newClaim, setupStatus } from './setup.js';
import { getStats } from './stats.js';
import { HttpError, clampStr, iso, num } from './util.js';
import type { Me, OrderStatus } from './types.js';

export interface Req {
  method: string;
  path: string;
  query: URLSearchParams;
  headers: Record<string, string | undefined>;
  body: any;
  origin: string;
}

export interface Res {
  status: number;
  headers?: Record<string, string>;
  body?: unknown;
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}): Res => ({
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  body,
});

type Handler = (req: Req, p: Record<string, string>) => Promise<Res>;
const routes: { method: string; re: RegExp; keys: string[]; h: Handler }[] = [];
const on = (method: string, path: string, h: Handler) => {
  const keys: string[] = [];
  const re = new RegExp(
    '^' +
      path.replace(/:(\w+)/g, (_, k) => {
        keys.push(k);
        return '([^/]+)';
      }) +
      '/?$',
  );
  routes.push({ method, re, keys, h });
};

const ctxOf = (req: Req) => authenticate(req.headers['authorization']);
const userOf = async (req: Req) => {
  const ctx = await ctxOf(req);
  const u = (await getUser(ctx.user.id)) || (await upsertUser(ctx.user));
  return { ctx, user: u };
};
const adminOf = async (req: Req) => {
  const ctx = await ctxOf(req);
  return { ctx, admin: await requireAdmin(ctx) };
};

const meOf = async (ctx: Ctx): Promise<Me> => {
  const u = await upsertUser(ctx.user);
  const active = await activeOrders(u.id);
  const hasOrders = (await db().q(`SELECT 1 FROM orders WHERE user_id = $1 LIMIT 1`, [u.id])).length > 0;
  return {
    id: u.id,
    firstName: u.first_name,
    lastName: u.last_name,
    username: u.username,
    photoUrl: u.photo_url,
    lang: u.lang,
    phone: u.phone,
    bonus: u.bonus,
    favorites: u.favorites,
    addresses: u.addresses,
    isAdmin: u.is_admin,
    isOwner: u.is_owner,
    ordersCount: u.orders_count,
    activeOrders: active.map((o) => summarize(o, u.lang)),
    hasOrders,
  };
};

// ───────── public ─────────

on('GET', '/api/health', async () => {
  let dbOk = false;
  let s: Awaited<ReturnType<typeof getSecrets>> | null = null;
  if (hasDb()) {
    try {
      await ensureReady();
      s = await getSecrets();
      dbOk = true;
    } catch (e) {
      console.error('[health] database error', (e as Error).message);
    }
  }
  return json({ ok: dbOk, db: dbOk, configured: Boolean(s?.botToken), bot: s?.botUsername || null, time: new Date().toISOString() });
});

on('GET', '/api/bootstrap', async () =>
  json(await getBootstrap(), 200, { 'cache-control': 'public, max-age=0, s-maxage=10, stale-while-revalidate=300' }),
);

on('GET', '/api/img/:id', async (_req, p) => {
  const img = await A.getImage(p.id);
  if (!img) return json({ error: 'not_found' }, 404);
  return {
    status: 200,
    headers: { 'content-type': img.mime, 'cache-control': 'public, max-age=31536000, s-maxage=31536000, immutable' },
    body: img.body,
  };
});

on('GET', '/api/dishes/:id/reviews', async (_req, p) =>
  json({ reviews: await dishReviews(num(p.id)) }, 200, { 'cache-control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=300' }),
);

// ───────── telegram webhook ─────────

on('POST', '/api/bot', async (req) => {
  const { webhookSecret } = await getSecrets();
  const got = Buffer.from(String(req.headers['x-telegram-bot-api-secret-token'] || ''));
  const want = Buffer.from(String(webhookSecret || ''));
  if (!webhookSecret || got.length !== want.length || !timingSafeEqual(got, want)) return json({ ok: false }, 401);
  try {
    await handleUpdate(req.body || {});
  } catch (e) {
    console.error('[bot] update failed', e);
  }
  return json({ ok: true });
});

// ───────── setup (owner only, protected by SETUP_CODE) ─────────

on('GET', '/api/setup/status', async (req) => json(await setupStatus(req.query.get('code'))));
on('POST', '/api/setup', async (req) => json(await connectBot(req.body?.code, req.body?.token, req.origin)));
on('POST', '/api/setup/claim', async (req) => json(await newClaim(req.body?.code)));

// ───────── customer ─────────

on('POST', '/api/me', async (req) => json(await meOf(await ctxOf(req))));

on('PATCH', '/api/me', async (req) => {
  const { ctx } = await userOf(req);
  const b = req.body || {};
  await updateUserFields(ctx.user.id, {
    lang: b.lang === 'ru' || b.lang === 'uz' ? b.lang : undefined,
    phone: typeof b.phone === 'string' ? clampStr(b.phone, 20) : undefined,
    favorites: Array.isArray(b.favorites) ? b.favorites.map((x: unknown) => Math.trunc(num(x))).filter(Boolean).slice(0, 200) : undefined,
    addresses: Array.isArray(b.addresses) ? b.addresses.slice(0, 5) : undefined,
  });
  return json(await meOf(ctx));
});

on('POST', '/api/quote', async (req) => {
  const { user } = await userOf(req);
  return json(await quote(user, req.body || {}));
});

on('POST', '/api/orders', async (req) => {
  const { user } = await userOf(req);
  const order = await createOrder(user, req.body || {});
  if (order.status === 'new') {
    await notifyAdminsNewOrder(order);
    await notifyCustomer(order, 'new');
    return json({ order });
  }
  try {
    const invoiceLink = await createInvoiceLink(order, user.lang, (await publicUrl()) || req.origin);
    return json({ order, invoiceLink });
  } catch (e) {
    console.error('[pay] invoice failed', (e as Error).message);
    await cancelOrder(order.id, 'payment_error', 'system');
    throw new HttpError(502, 'payment_unavailable');
  }
});

on('GET', '/api/orders', async (req) => {
  const { user } = await userOf(req);
  const orders = await listUserOrders(user.id);
  return json({ orders: orders.map((o) => summarize(o, user.lang)) });
});

const ownOrder = async (req: Req, id: string) => {
  const { user } = await userOf(req);
  const order = await getOrder(num(id));
  if (!order || order.userId !== user.id) throw new HttpError(404, 'not_found');
  return { user, order };
};

on('GET', '/api/orders/:id', async (req, p) => json({ order: (await ownOrder(req, p.id)).order }));

on('POST', '/api/orders/:id/cancel', async (req, p) => {
  const { order } = await ownOrder(req, p.id);
  const can = order.status === 'pending_payment' || (order.status === 'new' && order.paymentStatus !== 'paid');
  if (!can) throw new HttpError(409, 'cannot_cancel');
  const updated = await cancelOrder(order.id, 'customer', 'customer');
  if (updated && order.status !== 'pending_payment') await refreshAdminMessages(updated);
  return json({ order: updated || order });
});

on('POST', '/api/orders/:id/pay', async (req, p) => {
  const { user, order } = await ownOrder(req, p.id);
  if (order.status !== 'pending_payment') throw new HttpError(409, 'not_pending');
  const method = req.body?.method;
  if (method === 'cash') {
    const rows = await db().q(
      `UPDATE orders SET payment_method = 'cash', status = 'new', updated_at = now(),
              history = history || jsonb_build_array(jsonb_build_object('status', 'new', 'at', now(), 'by', 'customer'))
       WHERE id = $1 AND status = 'pending_payment' RETURNING id`,
      [order.id],
    );
    if (!rows[0]) throw new HttpError(409, 'not_pending');
    const fresh = (await getOrder(order.id))!;
    await notifyAdminsNewOrder(fresh);
    await notifyCustomer(fresh, 'new');
    return json({ order: fresh });
  }
  if (method === 'click' || method === 'payme') {
    await db().q(`UPDATE orders SET payment_method = $2 WHERE id = $1`, [order.id, method]);
    order.paymentMethod = method;
  }
  const invoiceLink = await createInvoiceLink(order, user.lang, (await publicUrl()) || req.origin).catch(() => {
    throw new HttpError(502, 'payment_unavailable');
  });
  return json({ order, invoiceLink });
});

on('POST', '/api/orders/:id/review', async (req, p) => {
  const { user, order } = await ownOrder(req, p.id);
  const n = await submitReviews(user, order.id, req.body?.ratings || []);
  return json({ ok: true, saved: n });
});

on('GET', '/api/bonus', async (req) => {
  const { user } = await userOf(req);
  const log = await db().q(
    `SELECT id, amount, reason, order_id, created_at FROM bonus_log WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
    [user.id],
  );
  return json({
    balance: user.bonus,
    log: log.map((r) => ({ id: num(r.id), amount: num(r.amount), reason: r.reason, orderId: r.order_id ? num(r.order_id) : null, at: iso(r.created_at) })),
  });
});

// ───────── admin ─────────

on('GET', '/api/admin/stats', async (req) => {
  await adminOf(req);
  return json(await getStats(req.query.get('range') || 'today'));
});

on('GET', '/api/admin/orders', async (req) => {
  await adminOf(req);
  return json(await A.adminOrders(req.query.get('group') || 'active', num(req.query.get('before'))));
});

on('GET', '/api/admin/orders/:id', async (req, p) => {
  await adminOf(req);
  return json(await A.adminOrder(num(p.id)));
});

on('POST', '/api/admin/orders/:id/status', async (req, p) => {
  const { admin } = await adminOf(req);
  const status = String(req.body?.status || '') as OrderStatus;
  const allowed: OrderStatus[] = ['accepted', 'cooking', 'delivering', 'ready', 'done', 'cancelled'];
  if (!allowed.includes(status)) throw new HttpError(400, 'bad_status');
  const updated = await setStatus(num(p.id), status, `admin:${admin.id}`, clampStr(req.body?.reason, 200));
  if (!updated) throw new HttpError(409, 'status_conflict');
  await refreshAdminMessages(updated);
  await notifyCustomer(updated, updated.status);
  return json(await A.adminOrder(updated.id));
});

on('GET', '/api/admin/menu', async (req) => {
  await adminOf(req);
  return json(await A.adminMenu());
});

on('POST', '/api/admin/categories', async (req) => (await adminOf(req), json(await A.createCategory(req.body || {}))));
on('PATCH', '/api/admin/categories/:id', async (req, p) => (await adminOf(req), json(await A.updateCategory(num(p.id), req.body || {}))));
on('DELETE', '/api/admin/categories/:id', async (req, p) => (await adminOf(req), await A.deleteCategory(num(p.id)), json({ ok: true })));
on('POST', '/api/admin/reorder', async (req) => {
  await adminOf(req);
  const t = req.body?.table;
  if (!['categories', 'dishes', 'banners'].includes(t)) throw new HttpError(400, 'bad_table');
  await A.reorder(t, req.body?.ids);
  return json({ ok: true });
});

on('POST', '/api/admin/dishes', async (req) => (await adminOf(req), json(await A.createDish(req.body || {}))));
on('PATCH', '/api/admin/dishes/:id', async (req, p) => (await adminOf(req), json(await A.updateDish(num(p.id), req.body || {}))));
on('DELETE', '/api/admin/dishes/:id', async (req, p) => (await adminOf(req), await A.deleteDish(num(p.id)), json({ ok: true })));

on('POST', '/api/admin/upload', async (req) => (await adminOf(req), json(await A.uploadImage(req.body || {}))));

on('POST', '/api/admin/banners', async (req) => (await adminOf(req), json(await A.createBanner(req.body || {}))));
on('PATCH', '/api/admin/banners/:id', async (req, p) => (await adminOf(req), json(await A.updateBanner(num(p.id), req.body || {}))));
on('DELETE', '/api/admin/banners/:id', async (req, p) => (await adminOf(req), await A.deleteBanner(num(p.id)), json({ ok: true })));

on('GET', '/api/admin/promos', async (req) => (await adminOf(req), json({ promos: await A.listPromos() })));
on('POST', '/api/admin/promos', async (req) => (await adminOf(req), json(await A.savePromo(req.body || {}))));
on('PATCH', '/api/admin/promos/:code', async (req, p) => (await adminOf(req), json(await A.savePromo(req.body || {}, decodeURIComponent(p.code)))));
on('DELETE', '/api/admin/promos/:code', async (req, p) => (await adminOf(req), await A.deletePromo(decodeURIComponent(p.code)), json({ ok: true })));

on('GET', '/api/admin/reviews', async (req) => (await adminOf(req), json({ reviews: await A.listReviews() })));
on('PATCH', '/api/admin/reviews/:id', async (req, p) => (await adminOf(req), json({ ok: await A.setReviewVisible(num(p.id), Boolean(req.body?.visible)) })));

on('GET', '/api/admin/customers', async (req) => (await adminOf(req), json({ customers: await A.listCustomers(clampStr(req.query.get('q'), 40)) })));
on('POST', '/api/admin/customers/:id/bonus', async (req, p) => {
  const { admin } = await adminOf(req);
  await A.adjustBonus(num(p.id), num(req.body?.amount), admin.id);
  return json({ ok: true });
});

on('GET', '/api/admin/admins', async (req) => (await adminOf(req), json({ admins: await A.listAdmins() })));
on('POST', '/api/admin/admins', async (req) => (await adminOf(req), json({ admins: await A.addAdmin(req.body?.id) })));
on('DELETE', '/api/admin/admins/:id', async (req, p) => {
  const { admin } = await adminOf(req);
  return json({ admins: await A.removeAdmin(admin, num(p.id)) });
});

on('GET', '/api/admin/settings', async (req) => (await adminOf(req), json(await A.adminSettings())));
on('PATCH', '/api/admin/settings', async (req) => (await adminOf(req), json(await A.updateSettings(req.body || {}))));

on('POST', '/api/admin/broadcast', async (req) => {
  const { admin } = await adminOf(req);
  return json(await A.createBroadcast(admin.id, req.body || {}));
});
on('POST', '/api/admin/broadcast/:id/step', async (req, p) => (await adminOf(req), json(await A.broadcastStep(num(p.id)))));

on('GET', '/api/admin/link', async (req) => (await adminOf(req), json({ url: await appLink() })));

// ───────── dispatcher ─────────

export const handle = async (req: Req): Promise<Res> => {
  const path = req.path.replace(/\/+$/, '') || '/';
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = r.re.exec(path);
    if (!m) continue;
    const params: Record<string, string> = {};
    r.keys.forEach((k, i) => (params[k] = decodeURIComponent(m[i + 1])));
    try {
      if (path !== '/api/health') await ensureReady();
      return await r.h(req, params);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code }, e.status);
      console.error('[api]', req.method, path, e);
      return json({ error: 'server_error' }, 500);
    }
  }
  if (req.method === 'OPTIONS') return { status: 204 };
  return json({ error: 'not_found' }, 404);
};

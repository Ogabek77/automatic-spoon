import { db, J } from './db.js';
import type { DbUser } from './auth.js';
import { getSecrets, getSettings } from './settings.js';
import { tgCall } from './tg.js';
import { HttpError, clampStr, iso, isOpenAt, normalizePhone, num, pick } from './util.js';
import { mapDish } from './menu.js';
import type {
  Address,
  CartLine,
  Dish,
  Lang,
  Order,
  OrderItem,
  OrderStatus,
  OrderSummary,
  OrderType,
  PaymentMethod,
  Quote,
  Settings,
} from './types.js';

export const ACTIVE: OrderStatus[] = ['pending_payment', 'new', 'accepted', 'cooking', 'delivering', 'ready'];

export const mapOrder = (r: any): Order => ({
  id: num(r.id),
  userId: num(r.user_id),
  status: r.status,
  type: r.type,
  items: r.items || [],
  subtotal: num(r.subtotal),
  discount: num(r.discount),
  bonusUsed: num(r.bonus_used),
  deliveryFee: num(r.delivery_fee),
  total: num(r.total),
  promoCode: r.promo_code || null,
  paymentMethod: r.payment_method,
  paymentStatus: r.payment_status,
  customer: r.customer || { name: '', phone: '' },
  address: r.address || null,
  tableNo: r.table_no || null,
  comment: r.comment || '',
  cutlery: num(r.cutlery),
  scheduleAt: r.schedule_at ? iso(r.schedule_at) : null,
  bonusEarned: num(r.bonus_earned),
  rated: Boolean(r.rated),
  history: (r.history || []).map((h: any) => ({ ...h, at: iso(h.at) })),
  cancelReason: r.cancel_reason || '',
  createdAt: iso(r.created_at),
  updatedAt: iso(r.updated_at),
});

export const summarize = (o: Order, lang: Lang = 'uz'): OrderSummary => {
  const names = o.items.map((i) => pick(i.name, lang));
  const title = names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(', ');
  return {
    id: o.id,
    status: o.status,
    type: o.type,
    total: o.total,
    itemsCount: o.items.reduce((s, i) => s + i.qty, 0),
    createdAt: o.createdAt,
    title,
  };
};

// ───────────────────────── pricing ─────────────────────────

const loadDishes = async (ids: number[]): Promise<Map<number, Dish>> => {
  if (!ids.length) return new Map();
  const rows = await db().q(`SELECT * FROM dishes WHERE id = ANY($1::int[])`, [`{${ids.map((i) => Math.trunc(i)).join(',')}}`]);
  return new Map(rows.map((r) => [num(r.id), mapDish(r)]));
};

const priceLine = (dish: Dish, line: CartLine): OrderItem | null => {
  const qty = Math.max(1, Math.min(99, Math.trunc(num(line.qty, 1))));
  const chosen: OrderItem['options'] = [];
  let unit = dish.price;
  for (const g of dish.options || []) {
    const sel = (line.options?.[g.id] || []).filter((id) => g.options.some((o) => o.id === id));
    const limited = g.type === 'single' ? sel.slice(0, 1) : sel.slice(0, g.max || g.options.length);
    if (g.required && limited.length === 0) {
      // fall back to the first option for required single groups
      if (g.type === 'single' && g.options[0]) limited.push(g.options[0].id);
      else return null;
    }
    for (const id of limited) {
      const opt = g.options.find((o) => o.id === id)!;
      unit += num(opt.price);
      chosen.push({ group: g.name, name: opt.name, price: num(opt.price) });
    }
  }
  return {
    dishId: dish.id,
    name: dish.name,
    emoji: dish.emoji,
    hue: dish.hue,
    image: dish.image,
    price: unit,
    qty,
    options: chosen,
    total: unit * qty,
  };
};

export const deliveryFeeFor = (s: Settings, type: OrderType, subtotal: number) => {
  if (type !== 'delivery') return 0;
  if (s.delivery.freeFrom > 0 && subtotal >= s.delivery.freeFrom) return 0;
  return Math.max(0, num(s.delivery.fee));
};

export const minOrderFor = (s: Settings, type: OrderType) => Math.max(0, num(s[type]?.minOrder));

interface PromoCheck {
  ok: boolean;
  message: string;
  discount: number;
  code: string;
}

export const checkPromo = async (codeRaw: string, userId: number, subtotal: number): Promise<PromoCheck> => {
  const code = String(codeRaw || '').trim().toUpperCase();
  const fail = (message: string): PromoCheck => ({ ok: false, message, discount: 0, code });
  if (!code) return fail('promo_not_found');
  const rows = await db().q(
    `SELECT p.*,
            (SELECT count(*)::int FROM promo_uses u WHERE u.code = p.code AND u.user_id = $2) AS my_uses,
            (SELECT count(*)::int FROM orders o WHERE o.user_id = $2 AND o.status <> 'cancelled') AS my_orders
     FROM promos p WHERE p.code = $1`,
    [code, userId],
  );
  const p = rows[0];
  if (!p || !p.active) return fail('promo_not_found');
  if (p.expires_at && new Date(p.expires_at).getTime() < Date.now()) return fail('promo_expired');
  if (p.usage_limit !== null && num(p.used_count) >= num(p.usage_limit)) return fail('promo_limit');
  if (p.per_user_limit !== null && num(p.my_uses) >= num(p.per_user_limit)) return fail('promo_used');
  if (p.first_order_only && num(p.my_orders) > 0) return fail('promo_first_order');
  if (subtotal < num(p.min_order)) return { ...fail('promo_min_order'), discount: num(p.min_order) };
  let discount = p.type === 'percent' ? Math.floor((subtotal * num(p.value)) / 100) : num(p.value);
  if (p.max_discount !== null && p.max_discount !== undefined) discount = Math.min(discount, num(p.max_discount));
  discount = Math.max(0, Math.min(discount, subtotal));
  return { ok: true, message: 'promo_ok', discount, code };
};

export interface QuoteInput {
  items: CartLine[];
  type: OrderType;
  promo?: string;
  useBonus?: boolean;
}

export const quote = async (user: DbUser | null, input: QuoteInput): Promise<Quote> => {
  const settings = await getSettings();
  const type: OrderType = ['delivery', 'pickup', 'dinein'].includes(input.type) ? input.type : 'delivery';
  const lines = Array.isArray(input.items) ? input.items.slice(0, 60) : [];
  const dishes = await loadDishes([...new Set(lines.map((l) => num(l.dishId)).filter(Boolean))]);
  const problems: string[] = [];
  const items: OrderItem[] = [];
  for (const line of lines) {
    const d = dishes.get(num(line.dishId));
    if (!d || !d.visible || !d.available) {
      problems.push(`unavailable:${num(line.dishId)}`);
      continue;
    }
    const item = priceLine(d, line);
    if (item) items.push(item);
    else problems.push(`options:${d.id}`);
  }
  if (!items.length) problems.push('empty');
  const subtotal = items.reduce((s, i) => s + i.total, 0);
  const minOrder = minOrderFor(settings, type);
  if (subtotal < minOrder) problems.push('min_order');
  if (!settings[type]?.enabled) problems.push('type_disabled');

  let promo: Quote['promo'] = null;
  let discount = 0;
  if (input.promo && user) {
    const pc = await checkPromo(input.promo, user.id, subtotal);
    promo = pc;
    if (pc.ok) discount = pc.discount;
  }

  const bonusAvailable = user ? user.bonus : 0;
  let bonusUsed = 0;
  if (input.useBonus && settings.bonus.enabled && user) {
    const cap = Math.floor(((subtotal - discount) * num(settings.bonus.maxSpendPercent)) / 100);
    bonusUsed = Math.max(0, Math.min(bonusAvailable, cap));
  }
  const deliveryFee = deliveryFeeFor(settings, type, subtotal);
  const total = Math.max(0, subtotal - discount - bonusUsed + deliveryFee);
  const bonusEarn = settings.bonus.enabled ? Math.floor(((total - deliveryFee) * num(settings.bonus.percent)) / 100) : 0;
  return {
    items,
    subtotal,
    discount,
    bonusUsed,
    bonusAvailable,
    deliveryFee,
    total,
    promo,
    minOrder,
    freeFrom: type === 'delivery' ? num(settings.delivery.freeFrom) : 0,
    bonusEarn: Math.max(0, bonusEarn),
    problems,
  };
};

// ───────────────────────── create ─────────────────────────

export interface CreateInput extends QuoteInput {
  payment: PaymentMethod;
  name: string;
  phone: string;
  address?: Address | null;
  tableNo?: string;
  comment?: string;
  cutlery?: number;
  scheduleAt?: string | null;
}

const cleanAddress = (a: any): Address | null => {
  if (!a || typeof a !== 'object') return null;
  const lat = a.lat === null || a.lat === undefined || a.lat === '' ? null : num(a.lat, NaN);
  const lon = a.lon === null || a.lon === undefined || a.lon === '' ? null : num(a.lon, NaN);
  return {
    text: clampStr(a.text, 200),
    entrance: clampStr(a.entrance, 10),
    floor: clampStr(a.floor, 10),
    apartment: clampStr(a.apartment, 10),
    landmark: clampStr(a.landmark, 120),
    lat: lat !== null && Number.isFinite(lat) && Math.abs(lat) <= 90 ? lat : null,
    lon: lon !== null && Number.isFinite(lon) && Math.abs(lon) <= 180 ? lon : null,
  };
};

export const createOrder = async (user: DbUser, input: CreateInput) => {
  const settings = await getSettings();
  const secrets = await getSecrets();
  if (settings.ordersPaused) throw new HttpError(409, 'paused');

  await expirePending();
  const pendingCount = await db().q<{ n: number }>(
    `SELECT count(*)::int AS n FROM orders WHERE user_id = $1 AND status = 'pending_payment'`,
    [user.id],
  );
  if (num(pendingCount[0]?.n) >= 3) throw new HttpError(429, 'too_many_pending');

  const q = await quote(user, input);
  const blocking = q.problems.filter((p) => p === 'empty' || p === 'min_order' || p === 'type_disabled');
  if (blocking.length) throw new HttpError(400, blocking[0]);
  if (q.problems.some((p) => p.startsWith('unavailable:') || p.startsWith('options:')))
    throw new HttpError(409, 'cart_changed');
  if (input.promo && !q.promo?.ok) throw new HttpError(400, q.promo?.message || 'promo_not_found');

  // payment method
  const payment: PaymentMethod = ['cash', 'click', 'payme'].includes(input.payment) ? input.payment : 'cash';
  if (payment === 'cash' && !settings.payments.cash) throw new HttpError(400, 'payment_disabled');
  if (payment === 'click' && !(settings.payments.click && secrets.clickToken)) throw new HttpError(400, 'payment_disabled');
  if (payment === 'payme' && !(settings.payments.payme && secrets.paymeToken)) throw new HttpError(400, 'payment_disabled');

  // time
  let scheduleAt: string | null = null;
  if (input.scheduleAt) {
    const t = new Date(input.scheduleAt);
    const now = Date.now();
    if (Number.isNaN(t.getTime()) || t.getTime() < now + 10 * 60_000 || t.getTime() > now + 3 * 86400_000)
      throw new HttpError(400, 'bad_time');
    if (!isOpenAt(settings.hours, t)) throw new HttpError(400, 'bad_time');
    scheduleAt = t.toISOString();
  } else if (!isOpenAt(settings.hours)) {
    throw new HttpError(409, 'closed');
  }

  // customer
  const type = input.type;
  const name = clampStr(input.name, 64) || user.first_name || 'Mijoz';
  const phone = normalizePhone(input.phone);
  if (type !== 'dinein' && !phone) throw new HttpError(400, 'bad_phone');
  const address = type === 'delivery' ? cleanAddress(input.address) : null;
  if (type === 'delivery' && (!address || (address.text.length < 3 && address.lat === null))) throw new HttpError(400, 'bad_address');
  const tableNo = type === 'dinein' ? clampStr(input.tableNo, 8) : null;
  if (type === 'dinein' && !tableNo) throw new HttpError(400, 'bad_table');

  const status: OrderStatus = payment === 'cash' ? 'new' : 'pending_payment';
  const promoCode = q.promo?.ok ? q.promo.code : null;
  const rows = await db().q(
    `WITH spend AS (
       -- one UPDATE per users row: Postgres applies only one modification per row in a statement
       UPDATE users SET bonus = bonus - $2::int,
              phone = CASE WHEN $18::text <> '' THEN $18::text ELSE phone END
       WHERE id = $1::bigint AND bonus >= $2::int RETURNING id
     ), ins AS (
       INSERT INTO orders (user_id, status, type, items, subtotal, discount, bonus_used, delivery_fee, total, promo_code,
                           payment_method, customer, address, table_no, comment, cutlery, schedule_at, history)
       SELECT $1::bigint, $3::text, $4::text, $5::jsonb, $6::int, $7::int, $2::int, $8::int, $9::int, $10::text, $11::text,
              $12::jsonb, $13::jsonb, $14::text, $15::text, $16::int, $17::timestamptz,
              jsonb_build_array(jsonb_build_object('status', $3::text, 'at', now(), 'by', 'customer'))
       FROM spend
       RETURNING *
     ), pu AS (
       INSERT INTO promo_uses (code, user_id, order_id) SELECT $10::text, $1, id FROM ins WHERE $10::text IS NOT NULL
     ), pc AS (
       UPDATE promos SET used_count = used_count + 1 WHERE code = $10::text AND EXISTS (SELECT 1 FROM ins)
     ), bl AS (
       INSERT INTO bonus_log (user_id, amount, reason, order_id) SELECT $1, -$2::int, 'spend', id FROM ins WHERE $2::int > 0
     )
     SELECT * FROM ins`,
    [
      user.id,
      q.bonusUsed,
      status,
      type,
      J(q.items),
      q.subtotal,
      q.discount,
      q.deliveryFee,
      q.total,
      promoCode,
      payment,
      J({ name, phone, username: user.username || '' }),
      J(address),
      tableNo,
      clampStr(input.comment, 500),
      Math.max(0, Math.min(20, Math.trunc(num(input.cutlery)))),
      scheduleAt,
      phone,
    ],
  );
  if (!rows[0]) throw new HttpError(409, 'bonus_changed');
  const order = mapOrder(rows[0]);
  return order;
};

// ───────────────────────── payments ─────────────────────────

export const createInvoiceLink = async (order: Order, lang: Lang, publicUrl: string): Promise<string> => {
  const settings = await getSettings();
  const secrets = await getSecrets();
  const token = order.paymentMethod === 'click' ? secrets.clickToken : order.paymentMethod === 'payme' ? secrets.paymeToken : '';
  if (!token || !secrets.botToken) throw new HttpError(400, 'payment_disabled');
  const names = order.items.map((i) => `${pick(i.name, lang)} ×${i.qty}`).join(', ');
  const label = lang === 'ru' ? `Заказ №${order.id}` : `Buyurtma #${order.id}`;
  const params: Record<string, unknown> = {
    title: `${settings.name} · ${label}`.slice(0, 32),
    description: names.slice(0, 255) || label,
    payload: `order:${order.id}`,
    provider_token: token,
    currency: 'UZS',
    prices: [{ label, amount: order.total * 100 }],
  };
  if (settings.logo && publicUrl) {
    params.photo_url = `${publicUrl}/api/img/${settings.logo}`;
    params.photo_width = 512;
    params.photo_height = 512;
  }
  return tgCall<string>(secrets.botToken, 'createInvoiceLink', params);
};

export const markPaid = async (orderId: number, info: Record<string, unknown>) => {
  const rows = await db().q(
    `UPDATE orders SET payment_status = 'paid',
            status = CASE WHEN status IN ('pending_payment', 'cancelled') THEN 'new' ELSE status END,
            cancel_reason = '',
            payment_info = $2::jsonb, updated_at = now(),
            history = history || jsonb_build_array(jsonb_build_object('status', 'new', 'at', now(), 'by', 'payment'))
     WHERE id = $1 AND payment_status <> 'paid'
     RETURNING *`,
    [orderId, J(info)],
  );
  return rows[0] ? mapOrder(rows[0]) : null;
};

// ───────────────────────── status changes ─────────────────────────

const cancelSql = (where: string) => `
  WITH c AS (
    UPDATE orders SET status = 'cancelled', cancel_reason = $R1::text, updated_at = now(),
           payment_status = CASE WHEN payment_status = 'paid' THEN 'refund' ELSE payment_status END,
           history = history || jsonb_build_array(jsonb_build_object('status', 'cancelled', 'at', now(), 'by', $R2::text, 'note', $R1::text))
    WHERE ${where} AND status NOT IN ('done', 'cancelled')
    RETURNING *
  ), b AS (
    UPDATE users u SET bonus = u.bonus + x.s
    FROM (SELECT user_id, sum(bonus_used)::int AS s FROM c WHERE bonus_used > 0 GROUP BY user_id) x
    WHERE u.id = x.user_id
  ), bl AS (
    INSERT INTO bonus_log (user_id, amount, reason, order_id)
    SELECT user_id, bonus_used, 'refund', id FROM c WHERE bonus_used > 0
  ), p AS (
    UPDATE promos pr SET used_count = greatest(0, pr.used_count - x.n)
    FROM (SELECT promo_code, count(*)::int AS n FROM c WHERE promo_code IS NOT NULL GROUP BY promo_code) x
    WHERE pr.code = x.promo_code
  ), pu AS (
    DELETE FROM promo_uses WHERE order_id IN (SELECT id FROM c)
  )
  SELECT * FROM c`;

const bind = (sql: string, base: unknown[], reason: string, by: string) => {
  const params = [...base, reason, by];
  const r1 = `$${base.length + 1}`;
  const r2 = `$${base.length + 2}`;
  return { text: sql.replaceAll('$R1', r1).replaceAll('$R2', r2), params };
};

export const cancelOrder = async (id: number, reason: string, by: string) => {
  const { text, params } = bind(cancelSql('id = $1'), [id], clampStr(reason, 200), by);
  const rows = await db().q(text, params);
  return rows[0] ? mapOrder(rows[0]) : null;
};

let lastExpire = 0;
/** Cancels unpaid online orders older than 30 minutes (returns bonus/promo). */
export const expirePending = async (force = false) => {
  if (!force && Date.now() - lastExpire < 60_000) return [];
  lastExpire = Date.now();
  const { text, params } = bind(
    cancelSql(`status = 'pending_payment' AND created_at < now() - interval '30 minutes'`),
    [],
    'payment_timeout',
    'system',
  );
  return (await db().q(text, params)).map(mapOrder);
};

export const NEXT: Record<OrderType, OrderStatus[]> = {
  delivery: ['new', 'accepted', 'cooking', 'delivering', 'done'],
  pickup: ['new', 'accepted', 'cooking', 'ready', 'done'],
  dinein: ['new', 'accepted', 'cooking', 'ready', 'done'],
};

export const nextStatus = (o: Pick<Order, 'type' | 'status'>): OrderStatus | null => {
  const flow = NEXT[o.type] || NEXT.delivery;
  const i = flow.indexOf(o.status);
  return i >= 0 && i < flow.length - 1 ? flow[i + 1] : null;
};

export const setStatus = async (id: number, status: OrderStatus, by: string, reason = ''): Promise<Order | null> => {
  if (status === 'cancelled') return cancelOrder(id, reason, by);
  if (status === 'done') {
    const cur = await getOrder(id);
    if (!cur) return null;
    const settings = await getSettings();
    const earn = settings.bonus.enabled
      ? Math.max(0, Math.floor(((cur.total - cur.deliveryFee) * num(settings.bonus.percent)) / 100))
      : 0;
    const rows = await db().q(
      `WITH o AS (
         UPDATE orders SET status = 'done', updated_at = now(), bonus_earned = $3::int,
                payment_status = CASE WHEN payment_method = 'cash' THEN 'paid' ELSE payment_status END,
                history = history || jsonb_build_array(jsonb_build_object('status', 'done', 'at', now(), 'by', $2::text))
         WHERE id = $1 AND status NOT IN ('done', 'cancelled', 'pending_payment')
         RETURNING *
       ), u AS (
         UPDATE users SET bonus = users.bonus + o.bonus_earned, orders_count = users.orders_count + 1,
                total_spent = users.total_spent + o.total
         FROM o WHERE users.id = o.user_id
       ), bl AS (
         INSERT INTO bonus_log (user_id, amount, reason, order_id)
         SELECT user_id, bonus_earned, 'cashback', id FROM o WHERE bonus_earned > 0
       ), d AS (
         UPDATE dishes SET sold = dishes.sold + x.q
         FROM (SELECT (i->>'dishId')::int AS id, sum((i->>'qty')::int)::int AS q
               FROM o, jsonb_array_elements(o.items) i GROUP BY 1) x
         WHERE dishes.id = x.id
       )
       SELECT * FROM o`,
      [id, by, earn],
    );
    return rows[0] ? mapOrder(rows[0]) : null;
  }
  const rows = await db().q(
    `UPDATE orders SET status = $2, updated_at = now(),
            history = history || jsonb_build_array(jsonb_build_object('status', $2::text, 'at', now(), 'by', $3::text))
     WHERE id = $1 AND status NOT IN ('done', 'cancelled', 'pending_payment') AND status <> $2
     RETURNING *`,
    [id, status, by],
  );
  return rows[0] ? mapOrder(rows[0]) : null;
};

export const getOrder = async (id: number): Promise<Order | null> => {
  const rows = await db().q(`SELECT * FROM orders WHERE id = $1`, [id]);
  return rows[0] ? mapOrder(rows[0]) : null;
};

export const getAdminMsgs = async (id: number): Promise<{ chat_id: number; message_id: number }[]> => {
  const rows = await db().q(`SELECT admin_msgs FROM orders WHERE id = $1`, [id]);
  return rows[0]?.admin_msgs || [];
};

export const saveAdminMsgs = async (id: number, msgs: { chat_id: number; message_id: number }[]) => {
  await db().q(`UPDATE orders SET admin_msgs = $2::jsonb WHERE id = $1`, [id, J(msgs)]);
};

export const listUserOrders = async (userId: number) => {
  await expirePending();
  return (await db().q(`SELECT * FROM orders WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`, [userId])).map(mapOrder);
};

export const activeOrders = async (userId: number) =>
  (
    await db().q(
      `SELECT * FROM orders WHERE user_id = $1 AND status = ANY($2::text[]) ORDER BY created_at DESC LIMIT 5`,
      [userId, `{${ACTIVE.join(',')}}`],
    )
  ).map(mapOrder);

// ───────────────────────── reviews ─────────────────────────

export const submitReviews = async (
  user: DbUser,
  orderId: number,
  ratings: { dishId: number; rating: number; text?: string }[],
) => {
  const order = await getOrder(orderId);
  if (!order || order.userId !== user.id) throw new HttpError(404, 'not_found');
  if (order.status !== 'done') throw new HttpError(400, 'not_done');
  if (order.rated) throw new HttpError(409, 'already_rated');
  const allowed = new Set(order.items.map((i) => i.dishId));
  const seen = new Set<number>();
  const list = (Array.isArray(ratings) ? ratings : [])
    .map((r) => ({ dish_id: Math.trunc(num(r.dishId)), rating: Math.trunc(num(r.rating)), text: clampStr(r.text, 500) }))
    .filter((r) => allowed.has(r.dish_id) && r.rating >= 1 && r.rating <= 5 && !seen.has(r.dish_id) && seen.add(r.dish_id));
  if (!list.length) throw new HttpError(400, 'no_ratings');
  const userName = [user.first_name, user.last_name ? user.last_name.slice(0, 1) + '.' : ''].filter(Boolean).join(' ');
  const rows = await db().q<{ n: number }>(
    `WITH o AS (SELECT id, user_id FROM orders WHERE id = $1 AND user_id = $2 AND status = 'done' AND NOT rated),
     ins AS (
       INSERT INTO reviews (dish_id, order_id, user_id, user_name, rating, text)
       SELECT x.dish_id, o.id, o.user_id, $4, x.rating, coalesce(x.text, '')
       FROM o, jsonb_to_recordset($3::jsonb) AS x(dish_id int, rating int, text text)
       ON CONFLICT (order_id, dish_id) DO NOTHING
       RETURNING dish_id, rating
     ), d AS (
       UPDATE dishes SET rating_sum = dishes.rating_sum + x.s, rating_count = dishes.rating_count + x.c
       FROM (SELECT dish_id, sum(rating)::int AS s, count(*)::int AS c FROM ins GROUP BY dish_id) x
       WHERE dishes.id = x.dish_id
     ), r AS (
       UPDATE orders SET rated = true WHERE id IN (SELECT id FROM o)
     )
     SELECT count(*)::int AS n FROM ins`,
    [orderId, user.id, J(list), userName || 'Mijoz'],
  );
  return num(rows[0]?.n);
};

export const dishReviews = async (dishId: number) =>
  (
    await db().q(
      `SELECT id, dish_id, order_id, user_name, rating, text, created_at FROM reviews
       WHERE dish_id = $1 AND visible ORDER BY created_at DESC LIMIT 30`,
      [dishId],
    )
  ).map((r) => ({
    id: num(r.id),
    dishId: num(r.dish_id),
    orderId: num(r.order_id),
    userName: r.user_name,
    rating: num(r.rating),
    text: r.text,
    createdAt: iso(r.created_at),
  }));

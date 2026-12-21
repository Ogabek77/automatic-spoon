import { db, J } from './db.js';
import type { DbUser } from './auth.js';
import { clearBootCache, listBanners, listCategories, listDishes, mapBanner, mapCategory, mapDish } from './menu.js';
import { mapOrder, expirePending } from './orders.js';
import { bumpVersion, getSecrets, getSettings, isTestToken, saveSecrets, saveSettings } from './settings.js';
import { applyBotProfile } from './setup.js';
import { publicUrl } from './notify.js';
import { tgSafe, webAppButton } from './tg.js';
import { HttpError, clampStr, isHexColor, iso, num, randomId, sha256, sleep } from './util.js';
import type { Badge, L10n, OptionGroup, Settings } from './types.js';

const changed = async () => {
  clearBootCache();
  await bumpVersion();
};

const l10n = (v: any, max = 120, required = false): L10n => {
  const uz = clampStr(v?.uz, max);
  const ru = clampStr(v?.ru, max);
  if (required && !uz && !ru) throw new HttpError(400, 'name_required');
  return { uz: uz || ru, ru };
};

const int = (v: unknown, min = 0, max = 1_000_000_000) => Math.max(min, Math.min(max, Math.trunc(num(v))));

// ───────── categories ─────────

export const adminMenu = async () => ({
  categories: await listCategories(true),
  dishes: await listDishes(true),
  banners: await listBanners(true),
});

export const createCategory = async (b: any) => {
  const rows = await db().q(
    `INSERT INTO categories (name, emoji, visible, sort)
     VALUES ($1::jsonb, $2, $3, coalesce((SELECT max(sort) FROM categories), 0) + 1) RETURNING *`,
    [J(l10n(b.name, 60, true)), clampStr(b.emoji, 8) || '🍽️', b.visible !== false],
  );
  await changed();
  return mapCategory(rows[0]);
};

export const updateCategory = async (id: number, b: any) => {
  const cur = (await db().q(`SELECT * FROM categories WHERE id = $1`, [id]))[0];
  if (!cur) throw new HttpError(404, 'not_found');
  const rows = await db().q(
    `UPDATE categories SET name = $2::jsonb, emoji = $3, visible = $4 WHERE id = $1 RETURNING *`,
    [
      id,
      J(b.name ? l10n(b.name, 60, true) : cur.name),
      b.emoji !== undefined ? clampStr(b.emoji, 8) || '🍽️' : cur.emoji,
      b.visible !== undefined ? Boolean(b.visible) : cur.visible,
    ],
  );
  await changed();
  return mapCategory(rows[0]);
};

export const deleteCategory = async (id: number) => {
  const n = await db().q(`SELECT count(*)::int AS n FROM dishes WHERE category_id = $1`, [id]);
  if (num(n[0]?.n) > 0) throw new HttpError(409, 'category_not_empty');
  await db().q(`DELETE FROM categories WHERE id = $1`, [id]);
  await changed();
};

export const reorder = async (table: 'categories' | 'dishes' | 'banners', ids: unknown) => {
  const list = (Array.isArray(ids) ? ids : []).map((x) => Math.trunc(num(x))).filter(Boolean);
  if (!list.length) return;
  await db().q(
    `UPDATE ${table} t SET sort = x.ord FROM (SELECT * FROM unnest($1::int[]) WITH ORDINALITY AS u(id, ord)) x WHERE t.id = x.id`,
    [`{${list.join(',')}}`],
  );
  await changed();
};

// ───────── dishes ─────────

const BADGES: Badge[] = ['hit', 'new', 'spicy', 'veg'];

const cleanOptions = (groups: any): OptionGroup[] =>
  (Array.isArray(groups) ? groups : []).slice(0, 8).map((g: any) => {
    const options = (Array.isArray(g.options) ? g.options : []).slice(0, 20).map((o: any) => ({
      id: clampStr(o.id, 24) || randomId(4),
      name: l10n(o.name, 60, true),
      price: int(o.price, 0, 100_000_000),
    }));
    if (!options.length) throw new HttpError(400, 'option_empty');
    const type = g.type === 'multi' ? 'multi' : 'single';
    return {
      id: clampStr(g.id, 24) || randomId(4),
      name: l10n(g.name, 60, true),
      type,
      required: type === 'single' ? Boolean(g.required) : false,
      ...(type === 'multi' && g.max ? { max: int(g.max, 1, 20) } : {}),
      options,
    } as OptionGroup;
  });

const dishFields = (b: any, cur?: any) => {
  const price = b.price !== undefined ? int(b.price, 0, 100_000_000) : num(cur?.price);
  let oldPrice: number | null = b.oldPrice !== undefined ? (b.oldPrice ? int(b.oldPrice, 0, 100_000_000) : null) : cur?.old_price ?? null;
  if (oldPrice !== null && oldPrice <= price) oldPrice = null;
  return {
    category_id: b.categoryId !== undefined ? (b.categoryId ? int(b.categoryId, 1) : null) : cur?.category_id ?? null,
    name: b.name !== undefined ? l10n(b.name, 80, true) : cur?.name,
    description: b.description !== undefined ? l10n(b.description, 600) : cur?.description || { uz: '' },
    price,
    old_price: oldPrice,
    image: b.image !== undefined ? (b.image ? clampStr(b.image, 64) : null) : cur?.image ?? null,
    emoji: b.emoji !== undefined ? clampStr(b.emoji, 8) || '🍽️' : cur?.emoji || '🍽️',
    hue: b.hue !== undefined ? int(b.hue, 0, 360) : num(cur?.hue, 28),
    weight: b.weight !== undefined ? clampStr(b.weight, 24) : cur?.weight || '',
    badges: b.badges !== undefined ? (Array.isArray(b.badges) ? b.badges.filter((x: any) => BADGES.includes(x)) : []) : cur?.badges || [],
    options: b.options !== undefined ? cleanOptions(b.options) : cur?.options || [],
    available: b.available !== undefined ? Boolean(b.available) : cur ? Boolean(cur.available) : true,
    visible: b.visible !== undefined ? Boolean(b.visible) : cur ? Boolean(cur.visible) : true,
  };
};

export const createDish = async (b: any) => {
  const f = dishFields(b);
  if (!f.name) throw new HttpError(400, 'name_required');
  const rows = await db().q(
    `INSERT INTO dishes (category_id, name, description, price, old_price, image, emoji, hue, weight, badges, options, available, visible, sort)
     VALUES ($1, $2::jsonb, $3::jsonb, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb, $12, $13,
             coalesce((SELECT max(sort) FROM dishes), 0) + 1)
     RETURNING *`,
    [f.category_id, J(f.name), J(f.description), f.price, f.old_price, f.image, f.emoji, f.hue, f.weight, J(f.badges), J(f.options), f.available, f.visible],
  );
  await changed();
  return mapDish(rows[0]);
};

export const updateDish = async (id: number, b: any) => {
  const cur = (await db().q(`SELECT * FROM dishes WHERE id = $1`, [id]))[0];
  if (!cur) throw new HttpError(404, 'not_found');
  const f = dishFields(b, cur);
  const rows = await db().q(
    `UPDATE dishes SET category_id = $2, name = $3::jsonb, description = $4::jsonb, price = $5, old_price = $6, image = $7,
            emoji = $8, hue = $9, weight = $10, badges = $11::jsonb, options = $12::jsonb, available = $13, visible = $14
     WHERE id = $1 RETURNING *`,
    [id, f.category_id, J(f.name), J(f.description), f.price, f.old_price, f.image, f.emoji, f.hue, f.weight, J(f.badges), J(f.options), f.available, f.visible],
  );
  await changed();
  return mapDish(rows[0]);
};

export const deleteDish = async (id: number) => {
  await db().q(`DELETE FROM dishes WHERE id = $1`, [id]);
  await changed();
};

// ───────── images ─────────

export const uploadImage = async (b: any) => {
  let data = String(b.data || '');
  let mime = String(b.mime || '');
  const m = /^data:([\w/+.-]+);base64,(.*)$/s.exec(data);
  if (m) {
    mime = m[1];
    data = m[2];
  }
  if (!['image/webp', 'image/jpeg', 'image/png'].includes(mime)) throw new HttpError(400, 'bad_image');
  const bytes = Buffer.from(data, 'base64');
  if (!bytes.length || bytes.length > 1_500_000) throw new HttpError(413, 'image_too_large');
  const id = sha256(bytes).slice(0, 24);
  await db().q(`INSERT INTO images (id, mime, data) VALUES ($1, $2, $3) ON CONFLICT (id) DO NOTHING`, [id, mime, bytes.toString('base64')]);
  return { id };
};

export const getImage = async (id: string) => {
  if (!/^[a-f0-9]{8,64}$/.test(id)) return null;
  const rows = await db().q(`SELECT mime, data FROM images WHERE id = $1`, [id]);
  if (!rows[0]) return null;
  return { mime: String(rows[0].mime), body: Buffer.from(String(rows[0].data), 'base64') };
};

// ───────── banners ─────────

const bannerFields = (b: any, cur?: any) => ({
  title: b.title !== undefined ? l10n(b.title, 80, true) : cur?.title,
  subtitle: b.subtitle !== undefined ? l10n(b.subtitle, 120) : cur?.subtitle || { uz: '' },
  emoji: b.emoji !== undefined ? clampStr(b.emoji, 8) || '🎁' : cur?.emoji || '🎁',
  hue: b.hue !== undefined ? int(b.hue, 0, 360) : num(cur?.hue, 24),
  image: b.image !== undefined ? (b.image ? clampStr(b.image, 64) : null) : cur?.image ?? null,
  link_type: b.linkType !== undefined ? (['none', 'category', 'dish', 'promo'].includes(b.linkType) ? b.linkType : 'none') : cur?.link_type || 'none',
  link_value: b.linkValue !== undefined ? clampStr(b.linkValue, 40) : cur?.link_value || '',
  active: b.active !== undefined ? Boolean(b.active) : cur ? Boolean(cur.active) : true,
});

export const createBanner = async (b: any) => {
  const f = bannerFields(b);
  const rows = await db().q(
    `INSERT INTO banners (title, subtitle, emoji, hue, image, link_type, link_value, active, sort)
     VALUES ($1::jsonb, $2::jsonb, $3, $4, $5, $6, $7, $8, coalesce((SELECT max(sort) FROM banners), 0) + 1) RETURNING *`,
    [J(f.title), J(f.subtitle), f.emoji, f.hue, f.image, f.link_type, f.link_value, f.active],
  );
  await changed();
  return mapBanner(rows[0]);
};

export const updateBanner = async (id: number, b: any) => {
  const cur = (await db().q(`SELECT * FROM banners WHERE id = $1`, [id]))[0];
  if (!cur) throw new HttpError(404, 'not_found');
  const f = bannerFields(b, cur);
  const rows = await db().q(
    `UPDATE banners SET title = $2::jsonb, subtitle = $3::jsonb, emoji = $4, hue = $5, image = $6, link_type = $7, link_value = $8, active = $9
     WHERE id = $1 RETURNING *`,
    [id, J(f.title), J(f.subtitle), f.emoji, f.hue, f.image, f.link_type, f.link_value, f.active],
  );
  await changed();
  return mapBanner(rows[0]);
};

export const deleteBanner = async (id: number) => {
  await db().q(`DELETE FROM banners WHERE id = $1`, [id]);
  await changed();
};

// ───────── promos ─────────

const mapPromo = (r: any) => ({
  code: r.code,
  type: r.type,
  value: num(r.value),
  minOrder: num(r.min_order),
  maxDiscount: r.max_discount === null ? null : num(r.max_discount),
  usageLimit: r.usage_limit === null ? null : num(r.usage_limit),
  perUserLimit: r.per_user_limit === null ? null : num(r.per_user_limit),
  firstOrderOnly: Boolean(r.first_order_only),
  expiresAt: r.expires_at ? iso(r.expires_at) : null,
  active: Boolean(r.active),
  usedCount: num(r.used_count),
  description: r.description || { uz: '' },
});

export const listPromos = async () => (await db().q(`SELECT * FROM promos ORDER BY created_at DESC`)).map(mapPromo);

const nullableInt = (v: any) => (v === null || v === undefined || v === '' || num(v) <= 0 ? null : int(v, 1));

export const savePromo = async (b: any, existingCode?: string) => {
  const code = clampStr(existingCode || b.code, 24).toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (code.length < 3) throw new HttpError(400, 'bad_code');
  const type = b.type === 'fixed' ? 'fixed' : 'percent';
  const value = type === 'percent' ? int(b.value, 1, 100) : int(b.value, 1, 100_000_000);
  if (!value) throw new HttpError(400, 'bad_value');
  const params = [
    code,
    type,
    value,
    int(b.minOrder, 0),
    nullableInt(b.maxDiscount),
    nullableInt(b.usageLimit),
    nullableInt(b.perUserLimit),
    Boolean(b.firstOrderOnly),
    b.expiresAt ? new Date(b.expiresAt).toISOString() : null,
    b.active !== false,
    J(l10n(b.description || {}, 120)),
  ];
  if (existingCode) {
    const rows = await db().q(
      `UPDATE promos SET type = $2, value = $3, min_order = $4, max_discount = $5, usage_limit = $6, per_user_limit = $7,
              first_order_only = $8, expires_at = $9::timestamptz, active = $10, description = $11::jsonb
       WHERE code = $1 RETURNING *`,
      params,
    );
    if (!rows[0]) throw new HttpError(404, 'not_found');
    return mapPromo(rows[0]);
  }
  const rows = await db().q(
    `INSERT INTO promos (code, type, value, min_order, max_discount, usage_limit, per_user_limit, first_order_only, expires_at, active, description)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz, $10, $11::jsonb)
     ON CONFLICT (code) DO NOTHING RETURNING *`,
    params,
  );
  if (!rows[0]) throw new HttpError(409, 'code_exists');
  return mapPromo(rows[0]);
};

export const deletePromo = async (code: string) => {
  await db().q(`DELETE FROM promos WHERE code = $1`, [code.toUpperCase()]);
};

// ───────── orders ─────────

const GROUPS: Record<string, string[]> = {
  new: ['new'],
  active: ['new', 'accepted', 'cooking', 'delivering', 'ready'],
  done: ['done'],
  cancelled: ['cancelled'],
  unpaid: ['pending_payment'],
};

export const adminOrders = async (group: string, before: number) => {
  await expirePending();
  const statuses = GROUPS[group];
  const params: unknown[] = [];
  const where: string[] = [];
  if (statuses) {
    params.push(`{${statuses.join(',')}}`);
    where.push(`status = ANY($${params.length}::text[])`);
  }
  if (before > 0) {
    params.push(before);
    where.push(`id < $${params.length}`);
  }
  const rows = await db().q(
    `SELECT * FROM orders ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY id DESC LIMIT 30`,
    params,
  );
  const counts = await db().q(
    `SELECT count(*) FILTER (WHERE status = 'new')::int AS new,
            count(*) FILTER (WHERE status IN ('new','accepted','cooking','delivering','ready'))::int AS active,
            count(*) FILTER (WHERE status = 'pending_payment')::int AS unpaid
     FROM orders`,
  );
  return { orders: rows.map(mapOrder), counts: { new: num(counts[0]?.new), active: num(counts[0]?.active), unpaid: num(counts[0]?.unpaid) } };
};

export const adminOrder = async (id: number) => {
  const rows = await db().q(
    `SELECT o.*, u.orders_count AS u_orders, u.total_spent AS u_spent, u.bonus AS u_bonus
     FROM orders o LEFT JOIN users u ON u.id = o.user_id WHERE o.id = $1`,
    [id],
  );
  if (!rows[0]) throw new HttpError(404, 'not_found');
  return {
    order: mapOrder(rows[0]),
    customer: { orders: num(rows[0].u_orders), spent: num(rows[0].u_spent), bonus: num(rows[0].u_bonus) },
  };
};

// ───────── reviews ─────────

export const listReviews = async () =>
  (
    await db().q(
      `SELECT r.*, d.name AS dish_name FROM reviews r LEFT JOIN dishes d ON d.id = r.dish_id
       ORDER BY r.created_at DESC LIMIT 100`,
    )
  ).map((r) => ({
    id: num(r.id),
    dishId: num(r.dish_id),
    orderId: num(r.order_id),
    userId: num(r.user_id),
    userName: r.user_name,
    rating: num(r.rating),
    text: r.text,
    visible: Boolean(r.visible),
    createdAt: iso(r.created_at),
    dishName: r.dish_name || { uz: '—' },
  }));

export const setReviewVisible = async (id: number, visible: boolean) => {
  const rows = await db().q(
    `WITH r AS (UPDATE reviews SET visible = $2 WHERE id = $1 AND visible <> $2 RETURNING dish_id, rating)
     UPDATE dishes d SET rating_sum = d.rating_sum + (CASE WHEN $2 THEN r.rating ELSE -r.rating END),
                         rating_count = d.rating_count + (CASE WHEN $2 THEN 1 ELSE -1 END)
     FROM r WHERE d.id = r.dish_id RETURNING d.id`,
    [id, visible],
  );
  await changed();
  return rows.length > 0;
};

// ───────── customers ─────────

export const listCustomers = async (q: string) => {
  const params: unknown[] = [];
  let where = '';
  if (q) {
    params.push(`%${q.toLowerCase()}%`);
    where = `WHERE lower(first_name || ' ' || last_name || ' ' || username || ' ' || phone || ' ' || id::text) LIKE $1`;
  }
  const rows = await db().q(
    `SELECT id, first_name, last_name, username, phone, bonus, orders_count, total_spent, is_admin, created_at
     FROM users ${where} ORDER BY total_spent DESC, created_at DESC LIMIT 100`,
    params,
  );
  return rows.map((r) => ({
    id: num(r.id),
    name: [r.first_name, r.last_name].filter(Boolean).join(' '),
    username: r.username,
    phone: r.phone,
    bonus: num(r.bonus),
    orders: num(r.orders_count),
    spent: num(r.total_spent),
    isAdmin: Boolean(r.is_admin),
    createdAt: iso(r.created_at),
  }));
};

export const adjustBonus = async (userId: number, amount: number, by: number) => {
  const a = Math.trunc(num(amount));
  if (!a) throw new HttpError(400, 'bad_value');
  const rows = await db().q(
    `WITH u AS (UPDATE users SET bonus = greatest(0, bonus + $2::int) WHERE id = $1 RETURNING bonus)
     INSERT INTO bonus_log (user_id, amount, reason) SELECT $1, $2::int, $3 FROM u RETURNING id`,
    [userId, a, `admin:${by}`],
  );
  if (!rows[0]) throw new HttpError(404, 'not_found');
};

// ───────── admins ─────────

export const listAdmins = async () =>
  (await db().q(`SELECT id, first_name, last_name, username, is_owner, started_bot FROM users WHERE is_admin ORDER BY is_owner DESC, id`)).map(
    (r) => ({
      id: num(r.id),
      name: [r.first_name, r.last_name].filter(Boolean).join(' '),
      username: r.username,
      isOwner: Boolean(r.is_owner),
      startedBot: Boolean(r.started_bot),
    }),
  );

export const addAdmin = async (raw: unknown) => {
  const s = String(raw ?? '').trim().replace(/^@/, '');
  let id = /^\d{3,15}$/.test(s) ? Number(s) : 0;
  if (!id && s) {
    const r = await db().q(`SELECT id FROM users WHERE lower(username) = lower($1)`, [s]);
    id = num(r[0]?.id);
  }
  if (!id) throw new HttpError(404, 'user_not_found');
  await db().q(
    `INSERT INTO users (id, is_admin) VALUES ($1, true) ON CONFLICT (id) DO UPDATE SET is_admin = true`,
    [id],
  );
  return listAdmins();
};

export const removeAdmin = async (actor: DbUser, id: number) => {
  if (!actor.is_owner) throw new HttpError(403, 'owner_only');
  if (actor.id === id) throw new HttpError(400, 'self');
  await db().q(`UPDATE users SET is_admin = false WHERE id = $1 AND NOT is_owner`, [id]);
  return listAdmins();
};

// ───────── settings ─────────

export const adminSettings = async () => {
  const s = await getSettings();
  const sec = await getSecrets();
  const mask = (t?: string) => (t ? `${t.split(':')[0]}:${isTestToken(t) ? 'TEST' : 'LIVE'}:••••${t.slice(-4)}` : '');
  return {
    settings: s,
    payments: {
      click: { set: Boolean(sec.clickToken), test: isTestToken(sec.clickToken), masked: mask(sec.clickToken) },
      payme: { set: Boolean(sec.paymeToken), test: isTestToken(sec.paymeToken), masked: mask(sec.paymeToken) },
    },
    bot: sec.botUsername || null,
  };
};

const PROVIDER_TOKEN = /^\d{5,}:[A-Za-z]{2,10}:\S{6,}$/;

export const updateSettings = async (b: any) => {
  const p = (b?.settings || {}) as Partial<Settings>;
  const cur = await getSettings();
  const patch: Partial<Settings> = {};
  if (p.name !== undefined) patch.name = clampStr(p.name, 40) || cur.name;
  if (p.slogan !== undefined) patch.slogan = l10n(p.slogan, 80);
  if (p.logo !== undefined) patch.logo = p.logo ? clampStr(p.logo, 64) : null;
  if (p.accent !== undefined && isHexColor(p.accent)) patch.accent = p.accent;
  if (p.phone !== undefined) patch.phone = clampStr(p.phone, 24);
  if (p.address !== undefined) patch.address = l10n(p.address, 160);
  if (p.mapUrl !== undefined) patch.mapUrl = /^https:\/\//.test(String(p.mapUrl)) ? clampStr(p.mapUrl, 300) : '';
  if (p.hours !== undefined) {
    const hm = (v: any, d: string) => (/^\d{2}:\d{2}$/.test(String(v)) ? String(v) : d);
    patch.hours = {
      open: hm(p.hours.open, cur.hours.open),
      close: hm(p.hours.close, cur.hours.close),
      daysOff: (Array.isArray(p.hours.daysOff) ? p.hours.daysOff : []).map((x) => int(x, 0, 6)),
    };
  }
  if (p.ordersPaused !== undefined) patch.ordersPaused = Boolean(p.ordersPaused);
  for (const k of ['delivery', 'pickup', 'dinein'] as const) {
    const v: any = p[k];
    if (!v) continue;
    const base: any = { ...cur[k] };
    if (v.enabled !== undefined) base.enabled = Boolean(v.enabled);
    if (v.minOrder !== undefined) base.minOrder = int(v.minOrder, 0);
    if (v.eta !== undefined) base.eta = clampStr(v.eta, 16);
    if (k === 'delivery') {
      if (v.fee !== undefined) base.fee = int(v.fee, 0);
      if (v.freeFrom !== undefined) base.freeFrom = int(v.freeFrom, 0);
    }
    (patch as any)[k] = base;
  }
  if (p.payments) {
    patch.payments = {
      cash: p.payments.cash !== undefined ? Boolean(p.payments.cash) : cur.payments.cash,
      click: p.payments.click !== undefined ? Boolean(p.payments.click) : cur.payments.click,
      payme: p.payments.payme !== undefined ? Boolean(p.payments.payme) : cur.payments.payme,
    };
  }
  if (p.bonus) {
    patch.bonus = {
      enabled: p.bonus.enabled !== undefined ? Boolean(p.bonus.enabled) : cur.bonus.enabled,
      percent: p.bonus.percent !== undefined ? int(p.bonus.percent, 0, 50) : cur.bonus.percent,
      maxSpendPercent: p.bonus.maxSpendPercent !== undefined ? int(p.bonus.maxSpendPercent, 0, 100) : cur.bonus.maxSpendPercent,
      welcome: p.bonus.welcome !== undefined ? int(p.bonus.welcome, 0, 10_000_000) : cur.bonus.welcome,
    };
  }
  if (p.socials) {
    patch.socials = {
      instagram: clampStr(p.socials.instagram ?? cur.socials.instagram, 60).replace(/^@/, ''),
      telegram: clampStr(p.socials.telegram ?? cur.socials.telegram, 60).replace(/^@/, ''),
    };
  }
  if ((p as any).unbindChat) {
    patch.notifyChatId = null;
    patch.notifyChatTitle = '';
  }
  if (p.adminLang === 'uz' || p.adminLang === 'ru') patch.adminLang = p.adminLang;

  const secretsPatch: Record<string, string> = {};
  for (const k of ['clickToken', 'paymeToken'] as const) {
    if (b?.[k] === undefined) continue;
    const v = String(b[k] || '').trim();
    if (v && !PROVIDER_TOKEN.test(v)) throw new HttpError(400, 'bad_provider_token');
    secretsPatch[k] = v;
  }
  if (Object.keys(secretsPatch).length) await saveSecrets(secretsPatch);
  const next = await saveSettings(patch);
  clearBootCache();
  // keep the bot profile (description, menu button) in sync with the cafe name
  if (patch.name || patch.slogan || patch.adminLang) {
    const sec = await getSecrets();
    const url = await publicUrl();
    if (sec.botToken && url) await applyBotProfile(sec.botToken, url);
  }
  void next;
  return adminSettings();
};

// ───────── broadcast ─────────

export const createBroadcast = async (by: number, b: any) => {
  const text = clampStr(b.text, 3500);
  if (!text) throw new HttpError(400, 'text_required');
  const total = await db().q(`SELECT count(*)::int AS n FROM users WHERE can_message AND started_bot`);
  const rows = await db().q(
    `INSERT INTO broadcasts (text, image, with_button, total, created_by) VALUES ($1, $2, $3, $4, $5) RETURNING id, total`,
    [text, b.image ? clampStr(b.image, 64) : null, b.withButton !== false, num(total[0]?.n), by],
  );
  return { id: num(rows[0].id), total: num(rows[0].total) };
};

export const broadcastStep = async (id: number) => {
  const bc = (await db().q(`SELECT * FROM broadcasts WHERE id = $1`, [id]))[0];
  if (!bc) throw new HttpError(404, 'not_found');
  if (bc.status !== 'running') return { sent: num(bc.sent), failed: num(bc.failed), total: num(bc.total), done: true };
  const users = await db().q(
    `SELECT id, lang FROM users WHERE can_message AND started_bot AND id > $1 ORDER BY id LIMIT 25`,
    [num(bc.cursor)],
  );
  const url = await publicUrl();
  let sent = 0;
  let failed = 0;
  let cursor = num(bc.cursor);
  for (const u of users) {
    cursor = num(u.id);
    const markup = bc.with_button
      ? { inline_keyboard: [[webAppButton(u.lang === 'ru' ? '🍽️ Открыть меню' : '🍽️ Menyuni ochish', `${url}/`)]] }
      : undefined;
    const ok = bc.image
      ? await tgSafe('sendPhoto', { chat_id: u.id, photo: `${url}/api/img/${bc.image}`, caption: bc.text.slice(0, 1024), reply_markup: markup })
      : await tgSafe('sendMessage', { chat_id: u.id, text: bc.text, reply_markup: markup, link_preview_options: { is_disabled: true } });
    if (ok) sent++;
    else {
      failed++;
      await db().q(`UPDATE users SET can_message = false WHERE id = $1`, [u.id]);
    }
    await sleep(40);
  }
  const done = users.length < 25;
  const rows = await db().q(
    `UPDATE broadcasts SET sent = sent + $2, failed = failed + $3, cursor = $4, status = $5 WHERE id = $1 RETURNING sent, failed, total`,
    [id, sent, failed, cursor, done ? 'done' : 'running'],
  );
  return { sent: num(rows[0].sent), failed: num(rows[0].failed), total: num(rows[0].total), done };
};

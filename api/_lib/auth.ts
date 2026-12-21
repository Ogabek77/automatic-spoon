import { createHmac, timingSafeEqual } from 'node:crypto';
import { db, J } from './db.js';
import { getSecrets, getSettings } from './settings.js';
import { HttpError, num } from './util.js';
import type { Lang } from './types.js';

export interface TgUser {
  id: number;
  is_bot?: boolean;
  first_name?: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export interface Ctx {
  user: TgUser;
  startParam: string;
}

export interface DbUser {
  id: number;
  first_name: string;
  last_name: string;
  username: string;
  photo_url: string;
  lang: Lang;
  phone: string;
  is_admin: boolean;
  is_owner: boolean;
  bonus: number;
  orders_count: number;
  total_spent: number;
  addresses: any[];
  favorites: number[];
  created_at: string;
  can_message: boolean;
}

const MAX_AGE_SEC = 7 * 24 * 3600;

/** Validates Telegram Mini App initData (HMAC-SHA256 with the bot token). */
export const validateInitData = (initData: string, botToken: string, now = Date.now()): Ctx | null => {
  if (!initData || !botToken) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get('hash');
  if (!hash) return null;
  const pairs: string[] = [];
  params.forEach((value, key) => {
    if (key !== 'hash') pairs.push(`${key}=${value}`);
  });
  pairs.sort();
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const expected = createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(hash, 'hex');
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  const authDate = num(params.get('auth_date'));
  if (!authDate || now / 1000 - authDate > MAX_AGE_SEC) return null;
  let user: TgUser | null = null;
  try {
    user = JSON.parse(params.get('user') || 'null');
  } catch {
    user = null;
  }
  if (!user?.id) return null;
  return { user, startParam: params.get('start_param') || '' };
};

/** Signs initData (used by local tests and the e2e harness). */
export const signInitData = (fields: Record<string, string>, botToken: string): string => {
  const pairs = Object.entries(fields)
    .map(([k, v]) => `${k}=${v}`)
    .sort();
  const secret = createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = createHmac('sha256', secret).update(pairs.join('\n')).digest('hex');
  const p = new URLSearchParams(fields);
  p.set('hash', hash);
  return p.toString();
};

export const langOf = (code?: string): Lang => (String(code || '').toLowerCase().startsWith('ru') ? 'ru' : 'uz');

export const authenticate = async (header: string | undefined): Promise<Ctx> => {
  const raw = String(header || '');
  const initData = raw.startsWith('tma ') ? raw.slice(4) : '';
  if (!initData) throw new HttpError(401, 'unauthorized');
  const { botToken } = await getSecrets();
  if (!botToken) throw new HttpError(503, 'not_configured');
  const ctx = validateInitData(initData, botToken);
  if (!ctx) throw new HttpError(401, 'bad_init_data');
  return ctx;
};

export const mapUser = (r: any): DbUser => ({
  ...r,
  id: num(r.id),
  bonus: num(r.bonus),
  orders_count: num(r.orders_count),
  total_spent: num(r.total_spent),
  favorites: (r.favorites || []).map(Number),
  addresses: r.addresses || [],
});

/** Creates or refreshes the user row from Telegram data. */
export const upsertUser = async (u: TgUser, opts: { startedBot?: boolean } = {}): Promise<DbUser> => {
  const settings = await getSettings();
  const welcome = settings.bonus.enabled ? Math.max(0, num(settings.bonus.welcome)) : 0;
  const rows = await db().q(
    `WITH up AS (
       INSERT INTO users (id, first_name, last_name, username, photo_url, lang, bonus, started_bot)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (id) DO UPDATE SET
         first_name = excluded.first_name,
         last_name = excluded.last_name,
         username = excluded.username,
         photo_url = CASE WHEN excluded.photo_url <> '' THEN excluded.photo_url ELSE users.photo_url END,
         started_bot = users.started_bot OR excluded.started_bot,
         can_message = CASE WHEN excluded.started_bot THEN true ELSE users.can_message END,
         last_seen = now()
       RETURNING *, (xmax = 0) AS inserted
     ), wb AS (
       INSERT INTO bonus_log (user_id, amount, reason)
       SELECT id, $7, 'welcome' FROM up WHERE inserted AND $7::int > 0
     )
     SELECT * FROM up`,
    [
      u.id,
      String(u.first_name || '').slice(0, 64),
      String(u.last_name || '').slice(0, 64),
      String(u.username || '').slice(0, 64),
      String(u.photo_url || '').slice(0, 512),
      langOf(u.language_code),
      welcome,
      Boolean(opts.startedBot),
    ],
  );
  return mapUser(rows[0]);
};

export const getUser = async (id: number): Promise<DbUser | null> => {
  const rows = await db().q(`SELECT * FROM users WHERE id = $1`, [id]);
  return rows[0] ? mapUser(rows[0]) : null;
};

export const requireAdmin = async (ctx: Ctx): Promise<DbUser> => {
  const u = await getUser(ctx.user.id);
  if (!u?.is_admin) throw new HttpError(403, 'forbidden');
  return u;
};

export const updateUserFields = async (id: number, f: Partial<{ lang: Lang; phone: string; favorites: number[]; addresses: unknown[] }>) => {
  const sets: string[] = [];
  const params: unknown[] = [id];
  if (f.lang) {
    params.push(f.lang);
    sets.push(`lang = $${params.length}`);
  }
  if (typeof f.phone === 'string') {
    params.push(f.phone);
    sets.push(`phone = $${params.length}`);
  }
  if (f.favorites) {
    params.push(J(f.favorites));
    sets.push(`favorites = $${params.length}::jsonb`);
  }
  if (f.addresses) {
    params.push(J(f.addresses));
    sets.push(`addresses = $${params.length}::jsonb`);
  }
  if (!sets.length) return;
  await db().q(`UPDATE users SET ${sets.join(', ')} WHERE id = $1`, params);
};

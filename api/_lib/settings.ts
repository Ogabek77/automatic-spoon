import { db, J } from './db.js';
import { DEFAULT_SETTINGS } from './settings-defaults.js';
import type { PublicSettings, Settings } from './types.js';

export interface Secrets {
  botToken?: string;
  botId?: number;
  botUsername?: string;
  botName?: string;
  webhookSecret?: string;
  clickToken?: string;
  paymeToken?: string;
  ownerClaim?: { code: string; exp: number } | null;
  publicUrl?: string;
}

type Cached<T> = { value: T; at: number };
const TTL = 4000;
const cache: { settings?: Cached<Settings>; secrets?: Cached<Secrets>; version?: Cached<number> } = {};

const merge = (base: any, over: any): any => {
  if (Array.isArray(base) || typeof base !== 'object' || base === null) return over === undefined ? base : over;
  const out: any = { ...base };
  for (const k of Object.keys(over || {})) {
    out[k] = k in base ? merge(base[k], over[k]) : over[k];
  }
  return out;
};

const readKv = async <T>(key: string): Promise<T | null> => {
  const rows = await db().q<{ value: T }>(`SELECT value FROM kv WHERE key = $1`, [key]);
  return rows[0]?.value ?? null;
};

const writeKv = async (key: string, value: unknown) => {
  await db().q(
    `INSERT INTO kv (key, value, updated_at) VALUES ($1, $2::jsonb, now())
     ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = now()`,
    [key, J(value)],
  );
};

export const getSettings = async (): Promise<Settings> => {
  const c = cache.settings;
  if (c && Date.now() - c.at < TTL) return c.value;
  const stored = (await readKv<Partial<Settings>>('settings')) || {};
  const value = merge(DEFAULT_SETTINGS, stored) as Settings;
  cache.settings = { value, at: Date.now() };
  return value;
};

export const saveSettings = async (patch: Partial<Settings>): Promise<Settings> => {
  const current = await getSettings();
  const next = merge(current, patch) as Settings;
  await writeKv('settings', next);
  cache.settings = { value: next, at: Date.now() };
  await bumpVersion();
  return next;
};

export const getSecrets = async (): Promise<Secrets> => {
  const c = cache.secrets;
  if (c && Date.now() - c.at < TTL) return c.value;
  const value = ((await readKv<Secrets>('secrets')) || {}) as Secrets;
  // Optional override from Vercel environment variables.
  if (process.env.BOT_TOKEN) value.botToken = process.env.BOT_TOKEN;
  if (process.env.CLICK_PROVIDER_TOKEN) value.clickToken = process.env.CLICK_PROVIDER_TOKEN;
  if (process.env.PAYME_PROVIDER_TOKEN) value.paymeToken = process.env.PAYME_PROVIDER_TOKEN;
  cache.secrets = { value, at: Date.now() };
  return value;
};

export const saveSecrets = async (patch: Partial<Secrets>): Promise<Secrets> => {
  const stored = ((await readKv<Secrets>('secrets')) || {}) as Secrets;
  const next = { ...stored, ...patch };
  await writeKv('secrets', next);
  cache.secrets = undefined;
  return getSecrets();
};

export const getVersion = async (): Promise<number> => {
  const c = cache.version;
  if (c && Date.now() - c.at < TTL) return c.value;
  const v = Number((await readKv<number>('version')) || 1);
  cache.version = { value: v, at: Date.now() };
  return v;
};

export const bumpVersion = async () => {
  const rows = await db().q<{ value: number }>(
    `INSERT INTO kv (key, value) VALUES ('version', '2'::jsonb)
     ON CONFLICT (key) DO UPDATE SET value = to_jsonb((kv.value)::text::int + 1), updated_at = now()
     RETURNING value`,
  );
  cache.version = { value: Number(rows[0]?.value || 1), at: Date.now() };
};

export const clearCaches = () => {
  cache.settings = undefined;
  cache.secrets = undefined;
  cache.version = undefined;
};

export const toPublic = (s: Settings, secrets: Secrets): PublicSettings => {
  const { notifyChatId: _a, notifyChatTitle: _b, adminLang: _c, ...rest } = s;
  return {
    ...rest,
    online: {
      click: Boolean(s.payments.click && secrets.clickToken),
      payme: Boolean(s.payments.payme && secrets.paymeToken),
    },
  };
};

export const isTestToken = (t?: string) => Boolean(t && /:TEST:/i.test(t));

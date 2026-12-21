import { randomBytes, createHash } from 'node:crypto';
import type { L10n, Lang } from './types.js';

export const TZ_OFFSET_MIN = 5 * 60; // Asia/Tashkent, UTC+5, no DST

export class HttpError extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message?: string) {
    super(message || code);
    this.status = status;
    this.code = code;
  }
}

export const num = (v: unknown, d = 0): number => {
  if (v === null || v === undefined || v === '') return d;
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

export const iso = (v: unknown): string => {
  if (!v) return '';
  const d = v instanceof Date ? v : new Date(String(v));
  return Number.isNaN(d.getTime()) ? '' : d.toISOString();
};

export const randomId = (bytes = 8): string => randomBytes(bytes).toString('hex');

export const randomCode = (len = 16): string => {
  const abc = 'abcdefghijkmnpqrstuvwxyz23456789';
  const b = randomBytes(len);
  let s = '';
  for (let i = 0; i < len; i++) s += abc[b[i] % abc.length];
  return s;
};

export const sha256 = (s: string | Buffer): string => createHash('sha256').update(s).digest('hex');

export const pick = (l: L10n | null | undefined, lang: Lang): string => {
  if (!l) return '';
  return (lang === 'ru' ? l.ru || l.uz : l.uz || l.ru || '') || '';
};

export const money = (n: number, lang: Lang = 'uz'): string => {
  const s = Math.round(n)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
  return `${s}\u00a0${lang === 'ru' ? 'сум' : 'soʻm'}`;
};

export const escapeHtml = (s: unknown): string =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

export const clampStr = (s: unknown, max: number): string => String(s ?? '').trim().slice(0, max);

/** Normalize an Uzbek phone number into +998XXXXXXXXX (returns '' when invalid). */
export const normalizePhone = (input: unknown): string => {
  let d = String(input ?? '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.length === 12 && d.startsWith('998')) return '+' + d;
  // accept other international numbers too (Telegram contacts can be foreign)
  if (d.length >= 10 && d.length <= 15) return '+' + d;
  return '';
};

/** Minutes since local (Tashkent) midnight, and local weekday (0 = Monday). */
export const localNow = (date = new Date()) => {
  const t = new Date(date.getTime() + TZ_OFFSET_MIN * 60_000);
  const minutes = t.getUTCHours() * 60 + t.getUTCMinutes();
  const weekday = (t.getUTCDay() + 6) % 7;
  return { minutes, weekday, date: t };
};

export const parseHM = (s: string): number => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  if (!m) return 0;
  return Math.min(24 * 60, Number(m[1]) * 60 + Number(m[2]));
};

/** Is the cafe open at a moment? Supports overnight hours (e.g. 10:00–02:00). */
export const isOpenAt = (hours: { open: string; close: string; daysOff: number[] }, date = new Date()): boolean => {
  const { minutes, weekday } = localNow(date);
  const open = parseHM(hours.open);
  const close = parseHM(hours.close);
  const off = hours.daysOff || [];
  if (open === close) return !off.includes(weekday); // 24h
  if (open < close) return !off.includes(weekday) && minutes >= open && minutes < close;
  // overnight: open today evening or still open from yesterday
  if (minutes >= open) return !off.includes(weekday);
  const yesterday = (weekday + 6) % 7;
  return minutes < close && !off.includes(yesterday);
};

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export const isHexColor = (s: unknown): s is string => typeof s === 'string' && /^#[0-9a-fA-F]{6}$/.test(s);

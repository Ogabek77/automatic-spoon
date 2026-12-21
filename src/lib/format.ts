import type { L10n, Lang, OrderStatus, OrderType, PaymentMethod } from '../../api/_lib/types';
import { ruPlural } from './i18n';

export const NBSP = '\u00a0';

export const num = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);
export const money = (n: number, lang: Lang) => `${num(n)}${NBSP}${lang === 'ru' ? 'сум' : 'soʻm'}`;
export const L = (v: L10n | undefined | null, lang: Lang) => (v ? (lang === 'ru' ? v.ru || v.uz : v.uz || v.ru || '') : '');

export const pieces = (n: number, lang: Lang) => (lang === 'ru' ? `${n} ${ruPlural(n, 'товар', 'товара', 'товаров')}` : `${n} ta`);

const TZ = 'Asia/Tashkent';
const fmt = (lang: Lang, o: Intl.DateTimeFormatOptions) => {
  try {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'uz-Latn-UZ', { timeZone: TZ, ...o });
  } catch {
    return new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'en-GB', o);
  }
};

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];

/** Calendar parts in Tashkent time (UTC+5, no DST). */
export const tashkent = (d: Date) => {
  const t = new Date(d.getTime() + 5 * 3600_000);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth(), d: t.getUTCDate(), h: t.getUTCHours(), min: t.getUTCMinutes(), dow: t.getUTCDay() };
};

export const hm = (iso: string | Date) => {
  const p = tashkent(new Date(iso));
  return `${String(p.h).padStart(2, '0')}:${String(p.min).padStart(2, '0')}`;
};

export const dayLabel = (iso: string | Date, lang: Lang) => {
  const d = new Date(iso);
  const p = tashkent(d);
  const today = tashkent(new Date());
  const yest = tashkent(new Date(Date.now() - 86400_000));
  const tom = tashkent(new Date(Date.now() + 86400_000));
  const same = (a: typeof p, b: typeof p) => a.y === b.y && a.m === b.m && a.d === b.d;
  if (same(p, today)) return lang === 'ru' ? 'Сегодня' : 'Bugun';
  if (same(p, yest)) return lang === 'ru' ? 'Вчера' : 'Kecha';
  if (same(p, tom)) return lang === 'ru' ? 'Завтра' : 'Ertaga';
  if (lang === 'uz') return `${p.d}-${UZ_MONTHS[p.m]}${p.y !== today.y ? ` ${p.y}` : ''}`;
  return fmt(lang, { day: 'numeric', month: 'long', ...(p.y !== today.y ? { year: 'numeric' } : {}) }).format(d);
};

export const dateTime = (iso: string, lang: Lang) => `${dayLabel(iso, lang)}, ${hm(iso)}`;

export const STATUS: Record<OrderStatus, [string, string]> = {
  pending_payment: ['Toʻlov kutilmoqda', 'Ожидает оплаты'],
  new: ['Tasdiq kutilmoqda', 'Ждёт подтверждения'],
  accepted: ['Qabul qilindi', 'Принят'],
  cooking: ['Tayyorlanmoqda', 'Готовится'],
  delivering: ['Yoʻlda', 'В пути'],
  ready: ['Tayyor', 'Готов'],
  done: ['Yakunlandi', 'Выполнен'],
  cancelled: ['Bekor qilindi', 'Отменён'],
};
export const statusText = (s: OrderStatus, lang: Lang, type?: OrderType) => {
  if (s === 'done' && type === 'delivery') return lang === 'ru' ? 'Доставлен' : 'Yetkazildi';
  const v = STATUS[s];
  return lang === 'ru' ? v[1] : v[0];
};
export const statusTone = (s: OrderStatus): 'accent' | 'green' | 'red' | 'gray' | 'amber' =>
  s === 'done' ? 'green' : s === 'cancelled' ? 'red' : s === 'pending_payment' ? 'amber' : s === 'new' ? 'amber' : 'accent';

export const TYPE: Record<OrderType, [string, string]> = {
  delivery: ['Yetkazib berish', 'Доставка'],
  pickup: ['Olib ketish', 'Самовывоз'],
  dinein: ['Zalda', 'В зале'],
};
export const typeText = (t: OrderType, lang: Lang) => (lang === 'ru' ? TYPE[t][1] : TYPE[t][0]);

export const PAY: Record<PaymentMethod, [string, string]> = {
  cash: ['Naqd pul', 'Наличные'],
  click: ['Click', 'Click'],
  payme: ['Payme', 'Payme'],
};
export const payText = (p: PaymentMethod, lang: Lang) => (lang === 'ru' ? PAY[p][1] : PAY[p][0]);

/** "+998 90 123 45 67" */
export const prettyPhone = (raw: string) => {
  const d = raw.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('998')) return `+998 ${d.slice(3, 5)} ${d.slice(5, 8)} ${d.slice(8, 10)} ${d.slice(10)}`;
  return raw;
};

/** Normalises input to +998XXXXXXXXX or '' (mirrors the server). */
export const normPhone = (raw: string) => {
  let d = String(raw || '').replace(/\D/g, '');
  if (d.length === 9) d = '998' + d;
  if (d.length === 12 && d.startsWith('998')) return '+' + d;
  return '';
};

/** Formats as the user types: "90 123 45 67". */
export const typePhone = (raw: string) => {
  let d = raw.replace(/\D/g, '');
  if (d.startsWith('998')) d = d.slice(3);
  d = d.slice(0, 9);
  const parts = [d.slice(0, 2), d.slice(2, 5), d.slice(5, 7), d.slice(7, 9)].filter(Boolean);
  return parts.join(' ');
};

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '•';

export const pct = (a: number, b: number) => (b > 0 ? Math.round(((a - b) / b) * 100) : a > 0 ? 100 : 0);

import { useMemo } from 'react';
import type { CartLine, Dish, Lang, PublicSettings } from '../../api/_lib/types';
import { useApp } from './store';

export const useMenu = () => {
  const boot = useApp((s) => s.boot);
  return useMemo(() => {
    const dishes = boot?.dishes || [];
    const byId = new Map<number, Dish>(dishes.map((d) => [d.id, d]));
    const categories = (boot?.categories || []).filter((c) => c.visible);
    const byCat = new Map<number, Dish[]>();
    for (const d of dishes) {
      if (!d.visible || d.categoryId === null) continue;
      if (!byCat.has(d.categoryId)) byCat.set(d.categoryId, []);
      byCat.get(d.categoryId)!.push(d);
    }
    const sections = categories.map((c) => ({ cat: c, dishes: byCat.get(c.id) || [] })).filter((s) => s.dishes.length > 0);
    return { boot, byId, categories, sections };
  }, [boot]);
};

/** Unit price of a cart line computed locally (the server recomputes on checkout). */
export const unitPrice = (dish: Dish, opts: Record<string, string[]>) => {
  let p = dish.price;
  for (const g of dish.options || []) {
    let sel = (opts[g.id] || []).filter((id) => g.options.some((o) => o.id === id));
    if (g.type === 'single') sel = sel.slice(0, 1);
    if (g.required && g.type === 'single' && !sel.length && g.options[0]) sel = [g.options[0].id];
    for (const id of sel) p += g.options.find((o) => o.id === id)?.price || 0;
  }
  return p;
};

export const cartTotals = (cart: CartLine[], byId: Map<number, Dish>) => {
  let count = 0;
  let sum = 0;
  for (const l of cart) {
    const d = byId.get(l.dishId);
    if (!d) continue;
    count += l.qty;
    sum += unitPrice(d, l.options) * l.qty;
  }
  return { count, sum };
};

export const useCartTotals = () => {
  const cart = useApp((s) => s.cart);
  const { byId } = useMenu();
  return useMemo(() => cartTotals(cart, byId), [cart, byId]);
};

export const useDishQty = (dishId: number) => useApp((s) => s.cart.reduce((n, l) => (l.dishId === dishId ? n + l.qty : n), 0));

// ───────── opening hours (Tashkent, UTC+5) ─────────

const local = (d = new Date()) => {
  const t = new Date(d.getTime() + 5 * 3600_000);
  return { minutes: t.getUTCHours() * 60 + t.getUTCMinutes(), weekday: (t.getUTCDay() + 6) % 7 };
};
export const parseHM = (s: string) => {
  const m = /^(\d{1,2}):(\d{2})$/.exec(String(s || '').trim());
  return m ? Math.min(1440, Number(m[1]) * 60 + Number(m[2])) : 0;
};

export const isOpenAt = (hours: PublicSettings['hours'], date = new Date()) => {
  const { minutes, weekday } = local(date);
  const open = parseHM(hours.open);
  const close = parseHM(hours.close);
  const off = hours.daysOff || [];
  if (open === close) return !off.includes(weekday);
  if (open < close) return !off.includes(weekday) && minutes >= open && minutes < close;
  if (minutes >= open) return !off.includes(weekday);
  return minutes < close && !off.includes((weekday + 6) % 7);
};

/** Open-status line for the header: "Ochiq · 23:00 gacha" / "Yopiq · 10:00 da ochiladi". */
export const openStatus = (s: PublicSettings, lang: Lang) => {
  const open = isOpenAt(s.hours);
  if (s.ordersPaused) return { open: false, text: lang === 'ru' ? 'Заказы временно не принимаются' : 'Buyurtmalar vaqtincha toʻxtatilgan' };
  if (open) {
    if (s.hours.open === s.hours.close) return { open, text: lang === 'ru' ? 'Открыто круглосуточно' : 'Kecha-kunduz ochiq' };
    return { open, text: lang === 'ru' ? `Открыто до ${s.hours.close}` : `Ochiq · ${s.hours.close} gacha` };
  }
  return { open, text: lang === 'ru' ? `Закрыто · откроется в ${s.hours.open}` : `Yopiq · ${s.hours.open} da ochiladi` };
};

/** Pre-order slots every 30 minutes, from now + 40 min up to the next ~2 days, inside opening hours. */
export const timeSlots = (hours: PublicSettings['hours']) => {
  const out: Date[] = [];
  const step = 30 * 60_000;
  let t = Math.ceil((Date.now() + 40 * 60_000) / step) * step;
  const end = Date.now() + 2 * 86400_000;
  for (; t < end && out.length < 60; t += step) {
    const d = new Date(t);
    if (isOpenAt(hours, d)) out.push(d);
  }
  return out;
};

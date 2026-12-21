import { db } from './db.js';
import { getSecrets, getSettings, getVersion, toPublic } from './settings.js';
import { num } from './util.js';
import type { Banner, Bootstrap, Category, Dish } from './types.js';

export const mapCategory = (r: any): Category => ({
  id: num(r.id),
  name: r.name || { uz: '' },
  emoji: r.emoji || '🍽️',
  sort: num(r.sort),
  visible: Boolean(r.visible),
});

export const mapDish = (r: any): Dish => ({
  id: num(r.id),
  categoryId: r.category_id === null || r.category_id === undefined ? null : num(r.category_id),
  name: r.name || { uz: '' },
  description: r.description || { uz: '' },
  price: num(r.price),
  oldPrice: r.old_price === null || r.old_price === undefined ? null : num(r.old_price),
  image: r.image || null,
  emoji: r.emoji || '🍽️',
  hue: num(r.hue, 28),
  weight: r.weight || '',
  badges: Array.isArray(r.badges) ? r.badges : [],
  options: Array.isArray(r.options) ? r.options : [],
  available: Boolean(r.available),
  visible: Boolean(r.visible),
  sort: num(r.sort),
  rating: num(r.rating_count) ? Math.round((num(r.rating_sum) / num(r.rating_count)) * 10) / 10 : 0,
  ratingCount: num(r.rating_count),
  sold: num(r.sold),
});

export const mapBanner = (r: any): Banner => ({
  id: num(r.id),
  title: r.title || { uz: '' },
  subtitle: r.subtitle || { uz: '' },
  emoji: r.emoji || '🎁',
  hue: num(r.hue, 24),
  image: r.image || null,
  linkType: r.link_type || 'none',
  linkValue: r.link_value || '',
  sort: num(r.sort),
  active: Boolean(r.active),
});

export const listCategories = async (all = false) =>
  (await db().q(`SELECT * FROM categories ${all ? '' : 'WHERE visible'} ORDER BY sort, id`)).map(mapCategory);

export const listDishes = async (all = false) =>
  (await db().q(`SELECT * FROM dishes ${all ? '' : 'WHERE visible'} ORDER BY sort, id`)).map(mapDish);

export const listBanners = async (all = false) =>
  (await db().q(`SELECT * FROM banners ${all ? '' : 'WHERE active'} ORDER BY sort, id`)).map(mapBanner);

let bootCache: { value: Bootstrap; at: number; version: number } | null = null;

export const getBootstrap = async (): Promise<Bootstrap> => {
  const version = await getVersion();
  if (bootCache && bootCache.version === version && Date.now() - bootCache.at < 15000) return bootCache.value;
  const [settings, secrets, categories, dishes, banners] = await Promise.all([
    getSettings(),
    getSecrets(),
    listCategories(),
    listDishes(),
    listBanners(),
  ]);
  const visibleCats = new Set(categories.map((c) => c.id));
  const value: Bootstrap = {
    configured: Boolean(secrets.botToken),
    bot: secrets.botUsername || null,
    settings: toPublic(settings, secrets),
    categories,
    dishes: dishes.filter((d) => d.categoryId === null || visibleCats.has(d.categoryId)),
    banners,
    version,
  };
  bootCache = { value, at: Date.now(), version };
  return value;
};

export const clearBootCache = () => {
  bootCache = null;
};

import { db } from './db.js';
import { T } from './i18n.js';
import { getAdminMsgs, nextStatus, saveAdminMsgs } from './orders.js';
import { getSecrets, getSettings } from './settings.js';
import { TgError, tg, tgSafe, webAppButton } from './tg.js';
import { escapeHtml, money, num, pick } from './util.js';
import type { Lang, Order, OrderStatus } from './types.js';

export const publicUrl = async (): Promise<string> => {
  const env = process.env.PUBLIC_URL || process.env.VERCEL_PROJECT_PRODUCTION_URL || '';
  if (env) return env.startsWith('http') ? env.replace(/\/$/, '') : `https://${env}`;
  const { publicUrl: saved } = await getSecrets();
  return saved || '';
};

export const appLink = async (params: Record<string, string> = {}) => {
  const base = await publicUrl();
  const q = new URLSearchParams(params).toString();
  return `${base}/${q ? `?${q}` : ''}`;
};

const fmtTime = (isoStr: string, lang: Lang) =>
  new Intl.DateTimeFormat(lang === 'ru' ? 'ru-RU' : 'uz-UZ', {
    timeZone: 'Asia/Tashkent',
    day: 'numeric',
    month: 'long',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(isoStr));

export const orderText = (o: Order, lang: Lang, cafe: string) => {
  const t = T(lang);
  const head =
    o.status === 'new'
      ? `🆕 <b>${t.newOrder} #${o.id}</b>`
      : `<b>${t.order} #${o.id}</b> · ${t.status[o.status]}`;
  const payState = o.paymentStatus === 'paid' ? t.paid : o.paymentStatus === 'refund' ? t.refund : t.unpaid;
  const lines: string[] = [head, `${t.type[o.type]} · ${t.pay[o.paymentMethod]} (${payState})`];
  lines.push(`🕐 ${o.scheduleAt ? fmtTime(o.scheduleAt, lang) : t.asap}`);
  lines.push('');
  const who = `👤 <a href="tg://user?id=${o.userId}">${escapeHtml(o.customer.name || 'Mijoz')}</a>` +
    (o.customer.username ? ` · @${escapeHtml(o.customer.username)}` : '');
  lines.push(who);
  if (o.customer.phone) lines.push(`📞 ${escapeHtml(o.customer.phone)}`);
  if (o.type === 'delivery' && o.address) {
    const a = o.address;
    const parts = [a.text, a.entrance && `${a.entrance}-${t.entrance}`, a.floor && `${a.floor}-${t.floor}`, a.apartment && `${t.apt} ${a.apartment}`]
      .filter(Boolean)
      .map((x) => escapeHtml(x));
    lines.push(`📍 ${parts.join(', ') || '—'}`);
    if (a.landmark) lines.push(`🧭 ${t.landmark}: ${escapeHtml(a.landmark)}`);
  }
  if (o.type === 'dinein' && o.tableNo) lines.push(`🍽️ ${t.table}: <b>${escapeHtml(o.tableNo)}</b>`);
  lines.push('');
  o.items.forEach((i, idx) => {
    lines.push(`${idx + 1}. ${escapeHtml(pick(i.name, lang))} × ${i.qty} — ${money(i.total, lang)}`);
    if (i.options.length) lines.push(`    └ ${i.options.map((x) => escapeHtml(pick(x.name, lang))).join(', ')}`);
  });
  lines.push('');
  lines.push(`${t.items}: ${money(o.subtotal, lang)}`);
  if (o.discount) lines.push(`🎟️ ${t.promo} ${escapeHtml(o.promoCode || '')}: −${money(o.discount, lang)}`);
  if (o.bonusUsed) lines.push(`💎 ${t.bonus}: −${money(o.bonusUsed, lang)}`);
  if (o.type === 'delivery') lines.push(`🛵 ${t.delivery}: ${o.deliveryFee ? money(o.deliveryFee, lang) : t.free}`);
  lines.push(`<b>💰 ${t.total}: ${money(o.total, lang)}</b>`);
  if (o.cutlery) lines.push(`🍴 ${t.cutlery}: ${o.cutlery}`);
  if (o.comment) lines.push(`💬 ${t.comment}: ${escapeHtml(o.comment)}`);
  if (o.status === 'cancelled' && o.cancelReason) lines.push(`\n${t.reason}: ${escapeHtml(reasonText(o.cancelReason, lang))}`);
  if (o.paymentStatus === 'refund') lines.push(`\n${t.refundNote}`);
  void cafe;
  return lines.join('\n');
};

export const reasonText = (r: string, lang: Lang) => {
  const t = T(lang);
  if (r === 'payment_timeout') return t.timeout;
  if (r === 'customer') return t.byCustomer;
  return r;
};

const statusButton = (s: OrderStatus, lang: Lang) => {
  const b = T(lang).btn;
  return s === 'accepted'
    ? b.accept
    : s === 'cooking'
      ? b.cooking
      : s === 'delivering'
        ? b.delivering
        : s === 'ready'
          ? b.ready
          : b.done;
};

export const adminKeyboard = (o: Order, lang: Lang, opts: { confirmCancel?: boolean; private?: boolean; adminUrl?: string } = {}) => {
  const b = T(lang).btn;
  const rows: any[][] = [];
  if (o.status !== 'done' && o.status !== 'cancelled') {
    if (opts.confirmCancel) {
      rows.push([
        { text: b.confirmCancel, callback_data: `os:${o.id}:cancelled` },
        { text: b.back, callback_data: `ok:${o.id}` },
      ]);
    } else {
      const next = o.status === 'pending_payment' ? null : nextStatus(o);
      const row: any[] = [];
      if (next) row.push({ text: statusButton(next, lang), callback_data: `os:${o.id}:${next}` });
      row.push({ text: b.cancel, callback_data: `oc:${o.id}` });
      rows.push(row);
    }
  }
  if (o.type === 'delivery' && o.address?.lat && o.address?.lon) {
    rows.push([{ text: b.map, url: `https://maps.google.com/?q=${o.address.lat},${o.address.lon}` }]);
  }
  if (opts.private && opts.adminUrl) rows.push([webAppButton(b.openOrder, opts.adminUrl)]);
  return { inline_keyboard: rows };
};

/** Chats that receive order notifications. */
const targets = async (): Promise<{ chatId: number; private: boolean }[]> => {
  const s = await getSettings();
  if (s.notifyChatId) return [{ chatId: s.notifyChatId, private: false }];
  const rows = await db().q(`SELECT id FROM users WHERE is_admin AND can_message AND started_bot ORDER BY is_owner DESC LIMIT 10`);
  return rows.map((r) => ({ chatId: num(r.id), private: true }));
};

export const notifyAdminsNewOrder = async (o: Order) => {
  const s = await getSettings();
  const lang = s.adminLang;
  const text = orderText(o, lang, s.name);
  const adminUrl = await appLink({ p: 'aorder', id: String(o.id) });
  const msgs: { chat_id: number; message_id: number }[] = [];
  for (const t of await targets()) {
    const m = await tgSafe<{ message_id: number }>('sendMessage', {
      chat_id: t.chatId,
      text,
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      reply_markup: adminKeyboard(o, lang, { private: t.private, adminUrl }),
    });
    if (m) msgs.push({ chat_id: t.chatId, message_id: m.message_id });
    if (o.type === 'delivery' && o.address?.lat && o.address?.lon && m) {
      await tgSafe('sendLocation', {
        chat_id: t.chatId,
        latitude: o.address.lat,
        longitude: o.address.lon,
        reply_parameters: { message_id: m.message_id, allow_sending_without_reply: true },
        disable_notification: true,
      });
    }
  }
  if (msgs.length) await saveAdminMsgs(o.id, msgs);
};

export const refreshAdminMessages = async (o: Order, opts: { confirmCancel?: boolean } = {}) => {
  const s = await getSettings();
  const lang = s.adminLang;
  const text = orderText(o, lang, s.name);
  const adminUrl = await appLink({ p: 'aorder', id: String(o.id) });
  for (const m of await getAdminMsgs(o.id)) {
    try {
      await tg('editMessageText', {
        chat_id: m.chat_id,
        message_id: m.message_id,
        text,
        parse_mode: 'HTML',
        link_preview_options: { is_disabled: true },
        reply_markup: adminKeyboard(o, lang, { ...opts, private: m.chat_id > 0, adminUrl }),
      });
    } catch (e) {
      if (!(e instanceof TgError && /not modified/i.test(e.message))) console.warn('[notify] edit failed', (e as Error).message);
    }
  }
};

const customerLang = async (userId: number): Promise<Lang> => {
  const rows = await db().q(`SELECT lang FROM users WHERE id = $1`, [userId]);
  return rows[0]?.lang === 'ru' ? 'ru' : 'uz';
};

export const sendToUser = async (userId: number, text: string, reply_markup?: unknown) => {
  try {
    await tg('sendMessage', { chat_id: userId, text, parse_mode: 'HTML', reply_markup });
  } catch (e) {
    if (e instanceof TgError && (e.code === 403 || e.code === 400)) {
      await db().q(`UPDATE users SET can_message = false WHERE id = $1`, [userId]);
    } else console.warn('[notify] user message failed', (e as Error).message);
  }
};

export const notifyCustomer = async (o: Order, event: OrderStatus | 'paid') => {
  const lang = await customerLang(o.userId);
  const t = T(lang);
  const c = t.customer;
  let text = '';
  switch (event) {
    case 'new':
      text = c.new(o.id);
      break;
    case 'paid':
      text = c.paid(o.id);
      break;
    case 'accepted':
      text = c.accepted(o.id);
      break;
    case 'cooking':
      text = c.cooking(o.id);
      break;
    case 'delivering':
      text = c.delivering(o.id);
      break;
    case 'ready':
      text = o.type === 'dinein' ? c.ready_dinein(o.id) : c.ready_pickup(o.id);
      break;
    case 'done':
      text = c.done(o.id, o.bonusEarned ? money(o.bonusEarned, lang) : '');
      break;
    case 'cancelled':
      text = c.cancelled(o.id, reasonText(o.cancelReason, lang), o.bonusUsed ? money(o.bonusUsed, lang) : '');
      break;
    default:
      return;
  }
  const btn =
    event === 'done'
      ? webAppButton(t.btn.rate, await appLink({ p: 'rate', id: String(o.id) }))
      : webAppButton(t.btn.openOrder, await appLink({ p: 'order', id: String(o.id) }));
  await sendToUser(o.userId, text, { inline_keyboard: [[btn]] });
};

import { db } from './db.js';
import { getUser, langOf, upsertUser, type TgUser } from './auth.js';
import { T } from './i18n.js';
import { appLink, notifyAdminsNewOrder, notifyCustomer, refreshAdminMessages } from './notify.js';
import { getOrder, markPaid, setStatus } from './orders.js';
import { getSecrets, getSettings, saveSecrets, saveSettings } from './settings.js';
import { tgSafe, webAppButton } from './tg.js';
import { escapeHtml, num, pick } from './util.js';
import type { Lang, OrderStatus } from './types.js';

const isAdmin = async (id: number) => Boolean((await getUser(id))?.is_admin);

const startKeyboard = async (lang: Lang, admin = false) => {
  const b = T(lang).btn;
  const rows: any[][] = [
    [webAppButton(b.openMenu, await appLink())],
    [webAppButton(b.myOrders, await appLink({ p: 'orders' })), { text: b.contacts, callback_data: 'contacts' }],
  ];
  if (admin) rows.push([webAppButton(b.admin, await appLink({ p: 'admin' }))]);
  return { inline_keyboard: rows };
};

const contactsText = async (lang: Lang) => {
  const s = await getSettings();
  return T(lang).contacts(
    escapeHtml(s.name),
    escapeHtml(pick(s.address, lang)),
    `${s.hours.open}–${s.hours.close}`,
    escapeHtml(s.phone),
  );
};

const claimOwner = async (from: TgUser, code: string, lang: Lang) => {
  const secrets = await getSecrets();
  const claim = secrets.ownerClaim;
  const t = T(lang);
  if (!claim || claim.code !== code || claim.exp < Date.now()) {
    await tgSafe('sendMessage', { chat_id: from.id, text: t.ownerBad });
    return;
  }
  await db().batch([
    { text: `UPDATE users SET is_owner = false WHERE is_owner AND id <> $1`, params: [from.id] },
    { text: `UPDATE users SET is_owner = true, is_admin = true, started_bot = true, can_message = true WHERE id = $1`, params: [from.id] },
  ]);
  await saveSecrets({ ownerClaim: null });
  const s = await getSettings();
  await tgSafe('setMyCommands', {
    commands: [...t.commands, ...t.adminCommands],
    scope: { type: 'chat', chat_id: from.id },
  });
  await tgSafe('sendMessage', {
    chat_id: from.id,
    text: t.owner(escapeHtml(s.name)),
    parse_mode: 'HTML',
    reply_markup: { inline_keyboard: [[webAppButton(t.btn.admin, await appLink({ p: 'admin' }))]] },
  });
};

const handleCommand = async (msg: any, from: TgUser, lang: Lang) => {
  const text: string = msg.text || '';
  const chat = msg.chat;
  const [rawCmd, ...rest] = text.trim().split(/\s+/);
  const cmd = rawCmd.split('@')[0].toLowerCase();
  const arg = rest.join(' ');
  const t = T(lang);
  const isPrivate = chat.type === 'private';

  if (!isPrivate) {
    if (cmd === '/bind' || cmd === '/unbind') {
      if (!(await isAdmin(from.id))) {
        await tgSafe('sendMessage', { chat_id: chat.id, text: t.notAdmin });
        return;
      }
      if (cmd === '/bind') {
        await saveSettings({ notifyChatId: chat.id, notifyChatTitle: String(chat.title || '') });
        await tgSafe('sendMessage', { chat_id: chat.id, text: t.bound(escapeHtml(chat.title || '')), parse_mode: 'HTML' });
      } else {
        await saveSettings({ notifyChatId: null, notifyChatTitle: '' });
        await tgSafe('sendMessage', { chat_id: chat.id, text: t.unbound });
      }
    } else if (cmd === '/id') {
      await tgSafe('sendMessage', { chat_id: chat.id, text: t.yourId(from.id), parse_mode: 'HTML' });
    }
    return;
  }

  const user = await upsertUser(from, { startedBot: true });
  const s = await getSettings();
  if (cmd === '/start' && arg.startsWith('own_')) return claimOwner(from, arg.slice(4), lang);
  if (cmd === '/id') {
    await tgSafe('sendMessage', { chat_id: chat.id, text: t.yourId(from.id), parse_mode: 'HTML' });
    return;
  }
  if (cmd === '/help') {
    await tgSafe('sendMessage', { chat_id: chat.id, text: await contactsText(user.lang), parse_mode: 'HTML' });
    return;
  }
  if (cmd === '/admin') {
    if (!user.is_admin) {
      await tgSafe('sendMessage', { chat_id: chat.id, text: t.notAdmin });
      return;
    }
    await tgSafe('sendMessage', {
      chat_id: chat.id,
      text: '🛠️',
      reply_markup: { inline_keyboard: [[webAppButton(t.btn.admin, await appLink({ p: 'admin' }))]] },
    });
    return;
  }
  if (cmd === '/orders') {
    await tgSafe('sendMessage', {
      chat_id: chat.id,
      text: t.btn.myOrders,
      reply_markup: { inline_keyboard: [[webAppButton(t.btn.myOrders, await appLink({ p: 'orders' }))]] },
    });
    return;
  }
  // /start, /menu and anything else
  const L = user.lang || lang;
  const tt = T(L);
  await tgSafe('sendMessage', {
    chat_id: chat.id,
    text:
      cmd === '/start' || cmd === '/menu'
        ? tt.start(escapeHtml(from.first_name || ''), escapeHtml(s.name), escapeHtml(pick(s.slogan, L)), s.bonus.enabled ? s.bonus.percent : 0)
        : tt.fallback,
    parse_mode: 'HTML',
    reply_markup: await startKeyboard(L, user.is_admin),
  });
};

const handleCallback = async (cq: any) => {
  const from: TgUser = cq.from;
  const data: string = cq.data || '';
  const lang = langOf(from.language_code);
  const answer = (text = '', alert = false) =>
    tgSafe('answerCallbackQuery', { callback_query_id: cq.id, text, show_alert: alert });

  if (data === 'contacts') {
    const u = await getUser(from.id);
    await tgSafe('sendMessage', { chat_id: from.id, text: await contactsText(u?.lang || lang), parse_mode: 'HTML' });
    return answer();
  }
  const m = /^(os|oc|ok):(\d+)(?::([a-z_]+))?$/.exec(data);
  if (!m) return answer();
  if (!(await isAdmin(from.id))) return answer(T(lang).notAdmin, true);
  const id = num(m[2]);
  const order = await getOrder(id);
  if (!order) return answer('404');
  if (m[1] === 'oc') {
    await refreshAdminMessages(order, { confirmCancel: true });
    return answer();
  }
  if (m[1] === 'ok') {
    await refreshAdminMessages(order);
    return answer();
  }
  const status = m[3] as OrderStatus;
  const updated = await setStatus(id, status, `admin:${from.id}`, status === 'cancelled' ? '' : '');
  if (!updated) {
    await refreshAdminMessages(order);
    return answer('⚠️');
  }
  await refreshAdminMessages(updated);
  await notifyCustomer(updated, updated.status);
  return answer(T((await getSettings()).adminLang).status[updated.status]);
};

const handleMyChatMember = async (u: any) => {
  const chat = u.chat;
  const status = u.new_chat_member?.status;
  if (chat.type === 'private') {
    const blocked = status === 'kicked';
    await db().q(`UPDATE users SET can_message = $2 WHERE id = $1`, [chat.id, !blocked]);
    return;
  }
  const s = await getSettings();
  const joined = status === 'member' || status === 'administrator';
  const left = status === 'left' || status === 'kicked';
  if (joined && (await isAdmin(u.from?.id))) {
    await saveSettings({ notifyChatId: chat.id, notifyChatTitle: String(chat.title || '') });
    await tgSafe('sendMessage', { chat_id: chat.id, text: T(s.adminLang).bound(escapeHtml(chat.title || '')), parse_mode: 'HTML' });
  } else if (left && s.notifyChatId === chat.id) {
    await saveSettings({ notifyChatId: null, notifyChatTitle: '' });
  }
};

export const handleUpdate = async (update: any) => {
  if (update.message) {
    const msg = update.message;
    const from: TgUser | undefined = msg.from;
    if (msg.migrate_to_chat_id) {
      const s = await getSettings();
      if (s.notifyChatId === msg.chat.id) await saveSettings({ notifyChatId: msg.migrate_to_chat_id });
      return;
    }
    if (!from || from.is_bot) return;
    const lang = langOf(from.language_code);
    if (msg.successful_payment) {
      const sp = msg.successful_payment;
      const id = num(String(sp.invoice_payload || '').replace('order:', ''));
      const paid = await markPaid(id, {
        provider: sp.provider_payment_charge_id,
        telegram: sp.telegram_payment_charge_id,
        amount: sp.total_amount,
        currency: sp.currency,
      });
      if (paid) {
        await notifyAdminsNewOrder(paid);
        await notifyCustomer(paid, 'paid');
      }
      return;
    }
    if (msg.contact && msg.chat.type === 'private') {
      if (msg.contact.user_id === from.id && msg.contact.phone_number) {
        const phone = String(msg.contact.phone_number).replace(/[^\d+]/g, '');
        await db().q(`UPDATE users SET phone = $2 WHERE id = $1`, [from.id, phone.startsWith('+') ? phone : `+${phone}`]);
      }
      return;
    }
    if (typeof msg.text === 'string') {
      if (msg.text.startsWith('/') || msg.chat.type === 'private') await handleCommand(msg, from, lang);
    }
    return;
  }
  if (update.callback_query) return handleCallback(update.callback_query);
  if (update.pre_checkout_query) {
    const q = update.pre_checkout_query;
    const id = num(String(q.invoice_payload || '').replace('order:', ''));
    const order = await getOrder(id);
    const ok =
      Boolean(order) &&
      order!.status === 'pending_payment' &&
      order!.paymentStatus !== 'paid' &&
      q.currency === 'UZS' &&
      num(q.total_amount) === order!.total * 100;
    await tgSafe('answerPreCheckoutQuery', {
      pre_checkout_query_id: q.id,
      ok,
      ...(ok ? {} : { error_message: T(langOf(q.from?.language_code)).preCheckoutFail }),
    });
    return;
  }
  if (update.my_chat_member) return handleMyChatMember(update.my_chat_member);
};

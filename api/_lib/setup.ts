import { timingSafeEqual } from 'node:crypto';
import { db } from './db.js';
import { T } from './i18n.js';
import { publicUrl } from './notify.js';
import { getSecrets, getSettings, saveSecrets } from './settings.js';
import { tgCall } from './tg.js';
import { HttpError, pick, randomCode } from './util.js';

const norm = (s: unknown) => String(s ?? '').trim().toUpperCase();

export const checkSetupCode = (code: unknown) => {
  const expected = norm(process.env.SETUP_CODE);
  if (!expected) throw new HttpError(503, 'setup_disabled');
  const a = Buffer.from(norm(code));
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new HttpError(403, 'bad_code');
};

const ownerInfo = async () => {
  const rows = await db().q(`SELECT id, first_name, username FROM users WHERE is_owner LIMIT 1`);
  return rows[0] ? { id: Number(rows[0].id), name: rows[0].first_name, username: rows[0].username } : null;
};

const ensureClaim = async (force = false) => {
  const s = await getSecrets();
  if (!force && s.ownerClaim && s.ownerClaim.exp > Date.now()) return s.ownerClaim.code;
  const code = randomCode(20);
  await saveSecrets({ ownerClaim: { code, exp: Date.now() + 7 * 86400_000 } });
  return code;
};

export const setupStatus = async (code: unknown) => {
  checkSetupCode(code);
  const s = await getSecrets();
  const owner = await ownerInfo();
  let claimLink = '';
  if (s.botToken && s.botUsername && !owner) claimLink = `https://t.me/${s.botUsername}?start=own_${await ensureClaim()}`;
  let webhook: { ok: boolean; url: string; error: string } | null = null;
  if (s.botToken) {
    try {
      const info = await tgCall<any>(s.botToken, 'getWebhookInfo');
      webhook = { ok: Boolean(info.url) && !info.last_error_message, url: info.url || '', error: info.last_error_message || '' };
    } catch (e) {
      webhook = { ok: false, url: '', error: (e as Error).message };
    }
  }
  return {
    configured: Boolean(s.botToken),
    bot: s.botUsername ? { username: s.botUsername, name: s.botName || '' } : null,
    owner,
    claimLink,
    webhook,
    publicUrl: await publicUrl(),
  };
};

/** Pushes name, description, commands and the menu button to Telegram. */
export const applyBotProfile = async (token: string, url: string) => {
  const s = await getSettings();
  const tasks: [string, Record<string, unknown>][] = [];
  for (const lang of ['uz', 'ru'] as const) {
    const t = T(lang);
    const extra = lang === 'ru' ? { language_code: 'ru' } : {};
    tasks.push(['setMyCommands', { commands: t.commands, ...extra }]);
    tasks.push(['setMyDescription', { description: t.description(s.name, pick(s.slogan, lang)).slice(0, 512), ...extra }]);
    tasks.push(['setMyShortDescription', { short_description: t.short(s.name).slice(0, 120), ...extra }]);
  }
  tasks.push([
    'setChatMenuButton',
    { menu_button: { type: 'web_app', text: T(s.adminLang).menuButton, web_app: { url: `${url}/` } } },
  ]);
  const errors: string[] = [];
  for (const [method, params] of tasks) {
    try {
      await tgCall(token, method, params);
    } catch (e) {
      errors.push(`${method}: ${(e as Error).message}`);
    }
  }
  return errors;
};

export const connectBot = async (code: unknown, tokenRaw: unknown, requestUrl: string) => {
  checkSetupCode(code);
  const token = String(tokenRaw ?? '').trim();
  if (!/^\d{5,}:[A-Za-z0-9_-]{30,}$/.test(token)) throw new HttpError(400, 'bad_token');
  let me: any;
  try {
    me = await tgCall(token, 'getMe');
  } catch {
    throw new HttpError(400, 'bad_token');
  }
  const url = (await publicUrl()) || requestUrl;
  if (!/^https:\/\//.test(url)) throw new HttpError(400, 'no_https');
  const webhookSecret = randomCode(32);
  await tgCall(token, 'setWebhook', {
    url: `${url}/api/bot`,
    secret_token: webhookSecret,
    allowed_updates: ['message', 'callback_query', 'pre_checkout_query', 'my_chat_member'],
    drop_pending_updates: true,
    max_connections: 20,
  });
  await saveSecrets({
    botToken: token,
    botId: me.id,
    botUsername: me.username,
    botName: me.first_name,
    webhookSecret,
    publicUrl: url,
  });
  const warnings = await applyBotProfile(token, url);
  const status = await setupStatus(code);
  return { ...status, warnings };
};

export const newClaim = async (code: unknown) => {
  checkSetupCode(code);
  const s = await getSecrets();
  if (!s.botUsername) throw new HttpError(400, 'not_configured');
  return { claimLink: `https://t.me/${s.botUsername}?start=own_${await ensureClaim(true)}` };
};

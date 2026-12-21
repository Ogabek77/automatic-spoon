import { getSecrets } from './settings.js';

type FetchLike = typeof fetch;
let fetchImpl: FetchLike = (...a) => fetch(...a);

/** Tests can replace the network layer. */
export const setTelegramFetch = (f: FetchLike) => {
  fetchImpl = f;
};

export class TgError extends Error {
  code: number;
  constructor(code: number, description: string) {
    super(description);
    this.code = code;
  }
}

export const tgCall = async <T = any>(token: string, method: string, params: Record<string, unknown> = {}): Promise<T> => {
  const res = await fetchImpl(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(params),
    signal: AbortSignal.timeout(9000),
  });
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    throw new TgError(res.status, `Telegram ${method}: HTTP ${res.status}`);
  }
  if (!data?.ok) throw new TgError(Number(data?.error_code || res.status), String(data?.description || 'Telegram error'));
  return data.result as T;
};

/** Call with the configured bot token; returns null when the bot is not configured. */
export const tg = async <T = any>(method: string, params: Record<string, unknown> = {}): Promise<T | null> => {
  const { botToken } = await getSecrets();
  if (!botToken) return null;
  return tgCall<T>(botToken, method, params);
};

/** Fire-and-forget variant: never throws (errors are logged). */
export const tgSafe = async <T = any>(method: string, params: Record<string, unknown> = {}): Promise<T | null> => {
  try {
    return await tg<T>(method, params);
  } catch (e) {
    console.warn(`[tg] ${method} failed:`, (e as Error).message);
    return null;
  }
};

export const webAppButton = (text: string, url: string) => ({ text, web_app: { url } });

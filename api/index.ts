import type { IncomingMessage, ServerResponse } from 'node:http';
import { handle } from './_lib/router.js';

const readBody = async (req: IncomingMessage & { body?: unknown }): Promise<unknown> => {
  if (req.method === 'GET' || req.method === 'HEAD') return undefined;
  if ('body' in req && req.body !== undefined) {
    const b = req.body;
    if (Buffer.isBuffer(b)) return parse(b.toString('utf8'));
    if (typeof b === 'string') return parse(b);
    return b;
  }
  const chunks: Buffer[] = [];
  for await (const c of req) chunks.push(typeof c === 'string' ? Buffer.from(c) : c);
  return parse(Buffer.concat(chunks).toString('utf8'));
};

const parse = (s: string) => {
  if (!s) return undefined;
  try {
    return JSON.parse(s);
  } catch {
    return undefined;
  }
};

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost');
  const proto = String(req.headers['x-forwarded-proto'] || 'https').split(',')[0];
  const url = new URL(req.url || '/', `${proto}://${host}`);
  // vercel.json rewrites /api/* to this function; keep the original path
  let path = url.pathname;
  const forwarded = url.searchParams.get('__path');
  if ((path === '/api' || path === '/api/index') && forwarded !== null) path = `/api/${forwarded}`;
  url.searchParams.delete('__path');

  let body: unknown;
  try {
    body = await readBody(req);
  } catch {
    body = undefined;
  }
  const headers: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k.toLowerCase()] = Array.isArray(v) ? v.join(',') : v;

  const out = await handle({
    method: String(req.method || 'GET').toUpperCase(),
    path,
    query: url.searchParams,
    headers,
    body,
    origin: `${proto}://${host}`,
  });

  res.statusCode = out.status;
  for (const [k, v] of Object.entries(out.headers || {})) res.setHeader(k, v);
  if (out.body === undefined || out.body === null) return res.end();
  if (Buffer.isBuffer(out.body)) return res.end(out.body);
  if (typeof out.body === 'string') return res.end(out.body);
  res.end(JSON.stringify(out.body));
}

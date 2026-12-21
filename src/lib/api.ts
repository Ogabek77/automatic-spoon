import { useCallback, useEffect, useRef, useState } from 'react';
import { initData } from './tg';

export class ApiError extends Error {
  constructor(
    public code: string,
    public status: number,
  ) {
    super(code);
  }
}

export const api = async <T = any>(method: string, path: string, body?: unknown): Promise<T> => {
  const headers: Record<string, string> = {};
  const id = initData();
  if (id) headers.authorization = `tma ${id}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(path, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  } catch {
    throw new ApiError('network', 0);
  }
  let data: any = null;
  try {
    data = await res.json();
  } catch {
    /* empty body */
  }
  if (!res.ok) throw new ApiError(data?.error || (res.status >= 500 ? 'server_error' : 'bad_request'), res.status);
  return data as T;
};

export const get = <T = any>(path: string) => api<T>('GET', path);
export const post = <T = any>(path: string, body: unknown = {}) => api<T>('POST', path, body);
export const patch = <T = any>(path: string, body: unknown = {}) => api<T>('PATCH', path, body);
export const del = <T = any>(path: string) => api<T>('DELETE', path);

export const imgUrl = (id: string | null | undefined) => (id ? `/api/img/${id}` : '');

// Small stale-while-revalidate cache so going back to a page is instant.
const cache = new Map<string, unknown>();
export const invalidate = (prefix: string) => {
  for (const k of [...cache.keys()]) if (k.startsWith(prefix)) cache.delete(k);
};

export function useApi<T>(path: string | null, opts: { interval?: number; method?: 'GET' | 'POST' } = {}) {
  const [data, setData] = useState<T | undefined>(() => (path ? (cache.get(path) as T | undefined) : undefined));
  const [error, setError] = useState<ApiError | null>(null);
  const [loading, setLoading] = useState(Boolean(path) && !cache.has(path || ''));
  const alive = useRef(true);
  const seq = useRef(0);

  const load = useCallback(
    async (silent = false) => {
      if (!path) return;
      const n = ++seq.current;
      if (!silent) setLoading(!cache.has(path));
      try {
        const d = await api<T>(opts.method || 'GET', path, opts.method === 'POST' ? {} : undefined);
        if (!alive.current || n !== seq.current) return;
        cache.set(path, d);
        setData(d);
        setError(null);
      } catch (e) {
        if (!alive.current || n !== seq.current) return;
        setError(e instanceof ApiError ? e : new ApiError('server_error', 0));
      } finally {
        if (alive.current && n === seq.current) setLoading(false);
      }
    },
    [path, opts.method],
  );

  useEffect(() => {
    alive.current = true;
    setData(path ? (cache.get(path) as T | undefined) : undefined);
    void load();
    return () => {
      alive.current = false;
    };
  }, [load, path]);

  useEffect(() => {
    if (!opts.interval || !path) return;
    const t = window.setInterval(() => {
      if (document.visibilityState === 'visible') void load(true);
    }, opts.interval);
    return () => window.clearInterval(t);
  }, [load, opts.interval, path]);

  const mutate = useCallback(
    (d: T) => {
      if (path) cache.set(path, d);
      setData(d);
    },
    [path],
  );

  return { data, error, loading, reload: load, mutate };
}

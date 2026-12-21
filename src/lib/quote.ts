import { useEffect, useMemo, useState } from 'react';
import type { CartLine, OrderType, Quote } from '../../api/_lib/types';
import { ApiError, post } from './api';

export interface QuoteInput {
  items: CartLine[];
  type: OrderType;
  promo?: string;
  useBonus?: boolean;
}

/** Server-side price calculation (promo, bonus, delivery fee), debounced. */
export function useQuote(input: QuoteInput, enabled: boolean) {
  const [q, setQ] = useState<Quote | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const body = useMemo(
    () => ({
      items: input.items.map((l) => ({ dishId: l.dishId, qty: l.qty, options: l.options })),
      type: input.type,
      promo: input.promo || undefined,
      useBonus: Boolean(input.useBonus),
    }),
    [input.items, input.type, input.promo, input.useBonus],
  );
  const key = JSON.stringify(body);

  useEffect(() => {
    if (!enabled || !body.items.length) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const t = window.setTimeout(async () => {
      try {
        const r = await post<Quote>('/api/quote', body);
        if (!cancelled) {
          setQ(r);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof ApiError ? e.code : 'network');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);

  return { q, loading, error };
}

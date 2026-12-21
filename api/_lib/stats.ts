import { db } from './db.js';
import { TZ_OFFSET_MIN, num } from './util.js';
import type { StatsResponse } from './types.js';

const DAY = 86400_000;

/** Start of the local (Tashkent) day for a timestamp, as a UTC Date. */
const localDayStart = (t: number) => {
  const shifted = t + TZ_OFFSET_MIN * 60_000;
  return new Date(Math.floor(shifted / DAY) * DAY - TZ_OFFSET_MIN * 60_000);
};

const COUNTED = `status NOT IN ('cancelled', 'pending_payment')`;

export const getStats = async (range: string): Promise<StatsResponse> => {
  const now = Date.now();
  const today = localDayStart(now).getTime();
  const days = range === '30d' ? 30 : range === '7d' ? 7 : 1;
  const from = new Date(today - (days - 1) * DAY);
  const to = new Date(today + DAY);
  const prevFrom = new Date(from.getTime() - days * DAY);
  const d = db();

  const [kpi, prev, series, top, payments, types, totals, cust] = await Promise.all([
    d.q(
      `SELECT count(*) FILTER (WHERE ${COUNTED})::int AS orders,
              coalesce(sum(total) FILTER (WHERE ${COUNTED}), 0)::bigint AS revenue,
              count(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
              count(DISTINCT user_id) FILTER (WHERE ${COUNTED})::int AS customers
       FROM orders WHERE created_at >= $1 AND created_at < $2`,
      [from.toISOString(), to.toISOString()],
    ),
    d.q(
      `SELECT count(*)::int AS orders, coalesce(sum(total), 0)::bigint AS revenue
       FROM orders WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2`,
      [prevFrom.toISOString(), from.toISOString()],
    ),
    days === 1
      ? d.q(
          `SELECT extract(hour FROM (created_at AT TIME ZONE 'UTC' + interval '${TZ_OFFSET_MIN} minutes'))::int AS k, count(*)::int AS orders, sum(total)::bigint AS revenue
           FROM orders WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2 GROUP BY 1`,
          [from.toISOString(), to.toISOString()],
        )
      : d.q(
          `SELECT to_char((created_at AT TIME ZONE 'UTC' + interval '${TZ_OFFSET_MIN} minutes'), 'YYYY-MM-DD') AS k, count(*)::int AS orders, sum(total)::bigint AS revenue
           FROM orders WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2 GROUP BY 1`,
          [from.toISOString(), to.toISOString()],
        ),
    d.q(
      `SELECT (i->>'dishId')::int AS dish_id, (array_agg(i->'name'))[1] AS name,
              sum((i->>'qty')::int)::int AS qty, sum((i->>'total')::int)::bigint AS revenue
       FROM orders, jsonb_array_elements(items) i
       WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2
       GROUP BY 1 ORDER BY qty DESC, revenue DESC LIMIT 5`,
      [from.toISOString(), to.toISOString()],
    ),
    d.q(
      `SELECT payment_method AS method, count(*)::int AS count, coalesce(sum(total), 0)::bigint AS revenue
       FROM orders WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2 GROUP BY 1 ORDER BY 2 DESC`,
      [from.toISOString(), to.toISOString()],
    ),
    d.q(
      `SELECT type, count(*)::int AS count FROM orders
       WHERE ${COUNTED} AND created_at >= $1 AND created_at < $2 GROUP BY 1 ORDER BY 2 DESC`,
      [from.toISOString(), to.toISOString()],
    ),
    d.q(
      `SELECT (SELECT count(*)::int FROM users) AS users,
              (SELECT count(*)::int FROM dishes WHERE visible) AS dishes,
              (SELECT count(*)::int FROM orders WHERE status IN ('new','accepted','cooking','delivering','ready')) AS active,
              (SELECT count(*)::int FROM orders WHERE status = 'new') AS new_orders`,
    ),
    d.q(`SELECT count(*)::int AS n FROM users WHERE created_at >= $1 AND created_at < $2`, [
      from.toISOString(),
      to.toISOString(),
    ]),
  ]);

  const map = new Map(series.map((r) => [String(r.k), r]));
  const out: StatsResponse['series'] = [];
  if (days === 1) {
    for (let h = 0; h < 24; h++) {
      const r = map.get(String(h));
      out.push({ label: String(h).padStart(2, '0'), revenue: num(r?.revenue), orders: num(r?.orders) });
    }
  } else {
    for (let i = 0; i < days; i++) {
      const dt = new Date(from.getTime() + i * DAY + TZ_OFFSET_MIN * 60_000);
      const key = dt.toISOString().slice(0, 10);
      const r = map.get(key);
      out.push({ label: key, revenue: num(r?.revenue), orders: num(r?.orders) });
    }
  }
  const k = kpi[0] || {};
  const revenue = num(k.revenue);
  const orders = num(k.orders);
  return {
    range: days === 1 ? 'today' : `${days}d`,
    kpi: {
      revenue,
      orders,
      avg: orders ? Math.round(revenue / orders) : 0,
      customers: num(k.customers),
      newCustomers: num(cust[0]?.n),
      cancelled: num(k.cancelled),
      prevRevenue: num(prev[0]?.revenue),
      prevOrders: num(prev[0]?.orders),
    },
    series: out,
    top: top.map((r) => ({ dishId: num(r.dish_id), name: r.name || { uz: '' }, qty: num(r.qty), revenue: num(r.revenue) })),
    payments: payments.map((r) => ({ method: r.method, count: num(r.count), revenue: num(r.revenue) })),
    types: types.map((r) => ({ type: r.type, count: num(r.count) })),
    totals: {
      users: num(totals[0]?.users),
      dishes: num(totals[0]?.dishes),
      activeOrders: num(totals[0]?.active),
      newOrders: num(totals[0]?.new_orders),
    },
  };
};

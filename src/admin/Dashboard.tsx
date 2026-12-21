import { BarChart3, Bell, ChevronRight, Megaphone, MessageSquare, Settings, Share2, ShieldCheck, ShoppingBag, Tag, Users, UtensilsCrossed } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, StatsResponse } from '../../api/_lib/types';
import { PageHeader, Section, Segmented, Skeleton, Switch, cx } from '../components/ui';
import { ApiError, get, patch, useApi } from '../lib/api';
import { L, NBSP, num, payText, typeText } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { nav, useMainButton, useOnFocus } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { openLink } from '../lib/tg';

const CHART = 'var(--chart)';
const UZ_DOW = ['Ya', 'Du', 'Se', 'Ch', 'Pa', 'Ju', 'Sh'];
const RU_DOW = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'];

export const compact = (n: number, lang: Lang) => {
  const ru = lang === 'ru';
  if (n >= 1e9) return `${(n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace('.', ',')}${NBSP}${ru ? 'млрд' : 'mlrd'}`;
  if (n >= 1e6) return `${(n / 1e6).toFixed(n >= 1e7 ? 1 : 2).replace(/\.?0+$/, '').replace('.', ',')}${NBSP}${ru ? 'млн' : 'mln'}`;
  if (n >= 1e3) return `${Math.round(n / 1e3)}${NBSP}${ru ? 'тыс' : 'ming'}`;
  return String(Math.round(n));
};

const niceStep = (raw: number) => {
  if (raw <= 0) return 1;
  const p = 10 ** Math.floor(Math.log10(raw));
  const f = raw / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};

const xLabel = (label: string, range: string, lang: Lang) => {
  if (range === 'today') return label;
  const d = new Date(`${label}T12:00:00Z`);
  if (range === '7d') return (lang === 'ru' ? RU_DOW : UZ_DOW)[d.getUTCDay()];
  return `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** Single-series column chart (revenue). Tap or hover a column to read it; a table view is one tap away. */
const RevenueChart = ({ series, range, lang }: { series: StatsResponse['series']; range: string; lang: Lang }) => {
  const t = useT();
  const wrap = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(340);
  const [active, setActive] = useState<number | null>(null);
  const [table, setTable] = useState(false);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(240, Math.floor(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const H = 170;
  const top = 18;
  const bottom = 22;
  const left = 46;
  const right = 6;
  const plotW = w - left - right;
  const plotH = H - top - bottom;
  const max = Math.max(0, ...series.map((s) => s.revenue));
  const step = niceStep(max / 3 || 1);
  const yMax = Math.max(step, Math.ceil(max / step) * step);
  const ticks = Array.from({ length: Math.round(yMax / step) + 1 }, (_, i) => i * step);
  const band = plotW / Math.max(1, series.length);
  const bw = Math.max(3, Math.min(24, band - 2));
  const maxIdx = series.findIndex((s) => s.revenue === max && max > 0);
  const every = range === 'today' ? 3 : range === '30d' ? 5 : 1;
  const y = (v: number) => top + plotH - (v / yMax) * plotH;

  const bar = (i: number, v: number) => {
    const x = left + i * band + (band - bw) / 2;
    const h = Math.max(0, (v / yMax) * plotH);
    if (h <= 0) return null;
    const r = Math.min(4, bw / 2, h);
    const yy = top + plotH - h;
    return `M${x},${top + plotH}V${yy + r}Q${x},${yy} ${x + r},${yy}H${x + bw - r}Q${x + bw},${yy} ${x + bw},${yy + r}V${top + plotH}Z`;
  };

  const lx = maxIdx >= 0 ? left + maxIdx * band + band / 2 : 0;
  const lAnchor = lx > w - right - 26 ? 'end' : lx < left + 26 ? 'start' : 'middle';
  const lxx = lAnchor === 'end' ? Math.min(w - right, lx + bw / 2) : lAnchor === 'start' ? Math.max(left, lx - bw / 2) : lx;
  const a = active !== null ? series[active] : null;
  const tipX = active !== null ? Math.min(Math.max(left + active * band + band / 2, 70), w - 70) : 0;

  return (
    <div className="chart" ref={wrap}>
      <div className="chart-head">
        <b>{t('Tushum', 'Выручка')}</b>
        <button className="link" onClick={() => setTable(!table)}>
          {table ? t('Grafik', 'График') : t('Jadval', 'Таблица')}
        </button>
      </div>
      {table ? (
        <table className="chart-table">
          <thead>
            <tr>
              <th>{range === 'today' ? t('Soat', 'Час') : t('Kun', 'День')}</th>
              <th>{t('Buyurtma', 'Заказы')}</th>
              <th>{t('Tushum', 'Выручка')}</th>
            </tr>
          </thead>
          <tbody>
            {series
              .filter((s) => s.orders > 0)
              .map((s) => (
                <tr key={s.label}>
                  <td>{range === 'today' ? `${s.label}:00` : xLabel(s.label, '30d', lang)}</td>
                  <td>{s.orders}</td>
                  <td>{num(s.revenue)}</td>
                </tr>
              ))}
            {!series.some((s) => s.orders > 0) && (
              <tr>
                <td colSpan={3} className="muted">
                  {t('Maʼlumot yoʻq', 'Нет данных')}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      ) : (
        <div className="chart-plot" onPointerLeave={() => setActive(null)}>
          <svg width={w} height={H} role="img" aria-label={t('Tushum grafigi', 'График выручки')}>
            {ticks.map((v) => (
              <g key={v}>
                <line x1={left} x2={w - right} y1={y(v)} y2={y(v)} className="chart-grid" />
                <text x={left - 6} y={y(v) + 4} textAnchor="end" className="chart-tick">
                  {v === 0 ? '0' : compact(v, lang)}
                </text>
              </g>
            ))}
            {series.map((s, i) => {
              const d = bar(i, s.revenue);
              return d ? <path key={s.label} d={d} fill={CHART} opacity={active === null || active === i ? 1 : 0.45} /> : null;
            })}
            {maxIdx >= 0 && active === null && (
              <text x={lxx} y={y(max) - 6} textAnchor={lAnchor} className="chart-label">
                {compact(max, lang)}
              </text>
            )}
            {series.map((s, i) =>
              i % every === 0 ? (
                <text key={s.label} x={left + i * band + band / 2} y={H - 6} textAnchor="middle" className="chart-tick">
                  {xLabel(s.label, range, lang)}
                </text>
              ) : null,
            )}
            {series.map((s, i) => (
              <rect
                key={s.label}
                x={left + i * band}
                y={top}
                width={band}
                height={plotH}
                fill="transparent"
                tabIndex={0}
                aria-label={`${s.label}: ${num(s.revenue)}`}
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              />
            ))}
          </svg>
          {a && (
            <div className="chart-tip" style={{ left: tipX }}>
              <b>
                {num(a.revenue)} {lang === 'ru' ? 'сум' : 'soʻm'}
              </b>
              <span>
                {range === 'today' ? `${a.label}:00–${a.label}:59` : xLabel(a.label, '30d', lang)} · {a.orders} {t('ta buyurtma', 'заказ.')}
              </span>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

const Delta = ({ cur, prev, label, none }: { cur: number; prev: number; label: string; none: string }) => {
  if (!prev && !cur) return <span className="delta">—</span>;
  if (!prev) return <span className="delta delta-up">↑ {none}</span>;
  const p = Math.round(((cur - prev) / prev) * 100);
  return (
    <span className={cx('delta', p > 0 ? 'delta-up' : p < 0 ? 'delta-down' : '')}>
      {p > 0 ? '↑' : p < 0 ? '↓' : '='} {p > 0 ? '+' : ''}
      {p}% {label}
    </span>
  );
};

const Tile = ({ label, value, unit, children }: { label: string; value: string; unit?: string; children?: React.ReactNode }) => (
  <div className="tile">
    <span className="tile-label">{label}</span>
    <span className="tile-value">
      {value}
      {unit && <small>{unit}</small>}
    </span>
    {children}
  </div>
);

const Kpis = ({ s, range }: { s: StatsResponse; range: string }) => {
  const t = useT();
  const lang = useApp((st) => st.lang);
  const vs = range === 'today' ? t('kechaga nisbatan', 'к вчера') : t('oldingi davrga', 'к прошлому периоду');
  const none = range === 'today' ? t('kecha 0 edi', 'вчера было 0') : t('oldingi davrda 0 edi', 'в прошлом периоде 0');
  const sum = lang === 'ru' ? 'сум' : 'soʻm';
  /** Big sums turn into "5,49" + "mln soʻm" so the tile never truncates. */
  const money = (n: number): [string, string] => {
    if (n < 1_000_000) return [num(n), sum];
    const [v, u] = compact(n, lang).split(NBSP);
    return [v, `${u} ${sum}`];
  };
  const [rev, revUnit] = money(s.kpi.revenue);
  const [avg, avgUnit] = money(s.kpi.avg);
  const prevAvg = s.kpi.prevOrders ? Math.round(s.kpi.prevRevenue / s.kpi.prevOrders) : 0;
  return (
    <div className="tiles">
      <Tile label={t('Tushum', 'Выручка')} value={rev} unit={revUnit}>
        <Delta cur={s.kpi.revenue} prev={s.kpi.prevRevenue} label={vs} none={none} />
      </Tile>
      <Tile label={t('Buyurtmalar', 'Заказы')} value={String(s.kpi.orders)}>
        <Delta cur={s.kpi.orders} prev={s.kpi.prevOrders} label={vs} none={none} />
      </Tile>
      <Tile label={t('Oʻrtacha chek', 'Средний чек')} value={avg} unit={avgUnit}>
        <Delta cur={s.kpi.avg} prev={prevAvg} label={vs} none={none} />
      </Tile>
      <Tile label={t('Yangi mijozlar', 'Новые клиенты')} value={String(s.kpi.newCustomers)}>
        <span className="delta">
          {s.kpi.cancelled > 0 ? t(`${s.kpi.cancelled} ta bekor qilingan`, `${s.kpi.cancelled} отменено`) : t('Bekor qilinganlar yoʻq', 'Отмен нет')}
        </span>
      </Tile>
    </div>
  );
};

const Split = ({ rows }: { rows: { label: string; value: number; note?: string }[] }) => {
  const total = rows.reduce((n, r) => n + r.value, 0) || 1;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="split">
      {rows.map((r) => (
        <div key={r.label} className="split-row">
          <div className="split-top">
            <span>{r.label}</span>
            <b>
              {r.note ?? r.value} <small>{Math.round((r.value / total) * 100)}%</small>
            </b>
          </div>
          <span className="split-bar">
            <span style={{ width: `${(r.value / max) * 100}%` }} />
          </span>
        </div>
      ))}
    </div>
  );
};

export function AdminStats() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [range, setRange] = useState<'today' | '7d' | '30d'>('today');
  const { data, loading } = useApi<StatsResponse>(`/api/admin/stats?range=${range}`, { interval: 60_000 });
  useMainButton(null);
  const maxQty = Math.max(1, ...(data?.top || []).map((x) => x.qty));
  return (
    <div className="page">
      <PageHeader title={t('Statistika', 'Статистика')} />
      <div className="pad">
        <Segmented
          value={range}
          onChange={setRange}
          options={[
            { value: 'today', label: t('Bugun', 'Сегодня') },
            { value: '7d', label: t('7 kun', '7 дней') },
            { value: '30d', label: t('30 kun', '30 дней') },
          ]}
        />
      </div>
      {!data ? (
        <div className="pad stack-gap">
          <Skeleton h={180} r={18} />
          <Skeleton h={200} r={18} />
        </div>
      ) : (
        <div className={cx('stats', loading && 'is-refetch')}>
          <Kpis s={data} range={range} />
          <div className="card">
            <RevenueChart series={data.series} range={range} lang={lang} />
          </div>
          <Section title={t('Eng koʻp sotilgan taomlar', 'Топ блюд')}>
            {data.top.length ? (
              <div className="rank">
                {data.top.map((d, i) => (
                  <div key={d.dishId} className="rank-row">
                    <span className="rank-n">{i + 1}</span>
                    <div className="rank-main">
                      <div className="rank-top">
                        <span>{L(d.name, lang)}</span>
                        <b>× {d.qty}</b>
                      </div>
                      <span className="split-bar">
                        <span style={{ width: `${(d.qty / maxQty) * 100}%` }} />
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="pad-lg muted">{t('Bu davrda sotuv boʻlmadi', 'За период продаж не было')}</div>
            )}
          </Section>
          <Section title={t('Toʻlov usullari', 'Способы оплаты')}>
            {data.payments.length ? (
              <Split rows={data.payments.map((p) => ({ label: payText(p.method as 'cash', lang), value: p.count, note: `${p.count} · ${compact(p.revenue, lang)}` }))} />
            ) : (
              <div className="pad-lg muted">—</div>
            )}
          </Section>
          <Section title={t('Buyurtma turlari', 'Типы заказов')}>
            {data.types.length ? <Split rows={data.types.map((p) => ({ label: typeText(p.type as 'delivery', lang), value: p.count }))} /> : <div className="pad-lg muted">—</div>}
          </Section>
          <Section title={t('Umumiy', 'Всего')}>
            <div className="kv kv-plain">
              <div>
                <span>{t('Mijozlar', 'Клиенты')}</span>
                <b>{data.totals.users}</b>
              </div>
              <div>
                <span>{t('Menyudagi taomlar', 'Блюд в меню')}</span>
                <b>{data.totals.dishes}</b>
              </div>
              <div>
                <span>{t('Faol buyurtmalar', 'Активные заказы')}</span>
                <b>{data.totals.activeOrders}</b>
              </div>
            </div>
          </Section>
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export function AdminHome() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const boot = useApp((s) => s.boot!);
  const me = useApp((s) => s.me);
  const stats = useApi<StatsResponse>('/api/admin/stats?range=today', { interval: 30_000 });
  const [paused, setPaused] = useState(boot.settings.ordersPaused);
  useMainButton({
    text: stats.data?.totals.newOrders ? t(`Yangi buyurtmalar · ${stats.data.totals.newOrders}`, `Новые заказы · ${stats.data.totals.newOrders}`) : t('Buyurtmalar', 'Заказы'),
    onClick: () => nav.push('admin-orders'),
  });
  useOnFocus(() => void stats.reload(true));

  const togglePause = async (open: boolean) => {
    setPaused(!open);
    try {
      await patch('/api/admin/settings', { settings: { ordersPaused: !open } });
      toast(open ? t('Buyurtmalar qabul qilinmoqda', 'Приём заказов включён') : t('Buyurtma qabul qilish toʻxtatildi', 'Приём заказов остановлен'), 'ok');
      void useApp.getState().loadBoot(true);
    } catch (e) {
      setPaused(open);
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    }
  };

  const share = async () => {
    try {
      const bot = boot.bot ? `https://t.me/${boot.bot}` : (await get<{ url: string }>('/api/admin/link')).url;
      openLink(`https://t.me/share/url?url=${encodeURIComponent(bot)}&text=${encodeURIComponent(`${boot.settings.name} — ${L(boot.settings.slogan, lang)}`)}`);
    } catch {
      /* ignore */
    }
  };

  const tiles = [
    { name: 'admin-orders', icon: <ShoppingBag size={22} />, label: t('Buyurtmalar', 'Заказы'), badge: stats.data?.totals.newOrders, color: '#FF6A00' },
    { name: 'admin-menu', icon: <UtensilsCrossed size={22} />, label: t('Menyu', 'Меню'), color: '#34C759' },
    { name: 'admin-stats', icon: <BarChart3 size={22} />, label: t('Statistika', 'Статистика'), color: '#007AFF' },
    { name: 'admin-promos', icon: <Tag size={22} />, label: t('Aksiyalar', 'Акции'), color: '#FF2D55' },
    { name: 'admin-reviews', icon: <MessageSquare size={22} />, label: t('Sharhlar', 'Отзывы'), color: '#FF9F0A' },
    { name: 'admin-customers', icon: <Users size={22} />, label: t('Mijozlar', 'Клиенты'), color: '#5856D6' },
    { name: 'admin-broadcast', icon: <Megaphone size={22} />, label: t('Xabarnoma', 'Рассылка'), color: '#AF52DE' },
    { name: 'admin-settings', icon: <Settings size={22} />, label: t('Sozlamalar', 'Настройки'), color: '#8E8E93' },
    { name: 'admin-admins', icon: <ShieldCheck size={22} />, label: t('Adminlar', 'Админы'), color: '#30B0C7' },
  ];

  return (
    <div className="page">
      <PageHeader title={t('Boshqaruv', 'Управление')} subtitle={`${boot.settings.name}${me?.isOwner ? ` · ${t('egasi', 'владелец')}` : ''}`} />
      <div className={cx('card pause-card', paused && 'is-paused')}>
        <span className="row-icon" style={{ background: paused ? '#FF3B30' : '#34C759', color: '#fff' }}>
          <Bell size={18} />
        </span>
        <span className="row-main">
          <span className="row-title">{paused ? t('Buyurtma qabuli toʻxtagan', 'Приём заказов на паузе') : t('Buyurtma qabuli ochiq', 'Приём заказов открыт')}</span>
          <span className="row-sub">{paused ? t('Mijozlar buyurtma bera olmaydi', 'Клиенты не могут заказать') : t('Toʻxtatish uchun oʻchiring', 'Выключите, чтобы приостановить')}</span>
        </span>
        <Switch on={!paused} onChange={togglePause} label="orders" />
      </div>

      {stats.data ? (
        <button className="today-card" onClick={() => nav.push('admin-stats')}>
          <div className="today-head">
            <span>{t('Bugun', 'Сегодня')}</span>
            <ChevronRight size={18} />
          </div>
          <div className="today-grid">
            <div>
              <b>{num(stats.data.kpi.revenue)}</b>
              <span>{t('tushum, soʻm', 'выручка, сум')}</span>
            </div>
            <div>
              <b>{stats.data.kpi.orders}</b>
              <span>{t('buyurtma', 'заказов')}</span>
            </div>
            <div>
              <b>{stats.data.totals.activeOrders}</b>
              <span>{t('jarayonda', 'в работе')}</span>
            </div>
          </div>
        </button>
      ) : (
        <div className="pad">
          <Skeleton h={112} r={18} />
        </div>
      )}

      <div className="admin-tiles">
        {tiles.map((x) => (
          <button key={x.name} className="admin-tile" onClick={() => nav.push(x.name)}>
            <span className="admin-tile-icon" style={{ background: x.color }}>
              {x.icon}
            </span>
            <span>{x.label}</span>
            {x.badge ? <span className="badge">{x.badge}</span> : null}
          </button>
        ))}
      </div>

      <Section>
        <button className="row row-tap" onClick={share}>
          <span className="row-icon" style={{ background: '#2AABEE', color: '#fff' }}>
            <Share2 size={18} />
          </span>
          <span className="row-main">
            <span className="row-title">{t('Ilovani ulashish', 'Поделиться приложением')}</span>
            <span className="row-sub">{boot.bot ? `t.me/${boot.bot}` : ''}</span>
          </span>
          <ChevronRight size={18} className="row-chev" />
        </button>
      </Section>
      <div className="bottom-space" />
    </div>
  );
}

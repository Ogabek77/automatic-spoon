import { Clock, MapPin, MessageCircle, Phone, Store, Truck, UtensilsCrossed } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Order, OrderStatus, OrderType } from '../../api/_lib/types';
import { SheetFrame } from '../components/Sheet';
import { Btn, Chip, Empty, PageHeader, Pill, Radio, Skeleton, TextArea, cx } from '../components/ui';
import { ApiError, get, invalidate, post, useApi } from '../lib/api';
import { L, dateTime, hm, money, num, payText, prettyPhone, statusText, statusTone, typeText } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { nav, useLayer, useMainButton, useNav, useOnFocus, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { callPhone, haptic, openLink } from '../lib/tg';

type ListResp = { orders: Order[]; counts: { new: number; active: number; unpaid: number } };

const NEXT: Record<OrderType, OrderStatus[]> = {
  delivery: ['new', 'accepted', 'cooking', 'delivering', 'done'],
  pickup: ['new', 'accepted', 'cooking', 'ready', 'done'],
  dinein: ['new', 'accepted', 'cooking', 'ready', 'done'],
};
const nextOf = (o: Order): OrderStatus | null => {
  const f = NEXT[o.type];
  const i = f.indexOf(o.status);
  return i >= 0 && i < f.length - 1 ? f[i + 1] : null;
};

const ACTION: Record<string, [string, string]> = {
  accepted: ['✅ Qabul qilish', '✅ Принять'],
  cooking: ['👨‍🍳 Tayyorlashni boshlash', '👨‍🍳 Начать готовить'],
  delivering: ['🛵 Yoʻlga chiqdi', '🛵 Передан курьеру'],
  ready: ['🛎️ Tayyor', '🛎️ Готов'],
  done: ['✔️ Yakunlash', '✔️ Завершить'],
};

const TypeIcon = ({ type }: { type: OrderType }) => (type === 'delivery' ? <Truck size={15} /> : type === 'pickup' ? <Store size={15} /> : <UtensilsCrossed size={15} />);

const AdminOrderCard = ({ o }: { o: Order }) => {
  const lang = useApp((s) => s.lang);
  const t = useT();
  const items = o.items.map((i) => `${L(i.name, lang)} ×${i.qty}`).join(', ');
  return (
    <button className={cx('ocard', 'ocard-admin', o.status === 'new' && 'is-new')} onClick={() => nav.push('admin-order', { id: o.id })}>
      <div className="ocard-top">
        <b>
          #{o.id} <span className="muted">· {hm(o.createdAt)}</span>
        </b>
        <Pill tone={statusTone(o.status)}>{statusText(o.status, lang, o.type)}</Pill>
      </div>
      <div className="ocard-title">{items}</div>
      <div className="ocard-bottom">
        <span className="ocard-meta">
          <TypeIcon type={o.type} />
          {o.type === 'dinein' ? `${t('Stol', 'Стол')} ${o.tableNo}` : o.customer.name}
          {o.scheduleAt && (
            <>
              {' · '}
              <Clock size={13} /> {dateTime(o.scheduleAt, lang)}
            </>
          )}
        </span>
        <b>
          {money(o.total, lang)}
          {o.paymentStatus === 'paid' && <span className="paid-dot" title="paid" />}
        </b>
      </div>
    </button>
  );
};

const GROUPS = ['new', 'active', 'done', 'cancelled', 'unpaid', 'all'] as const;

export function AdminOrders() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [group, setGroup] = useState<(typeof GROUPS)[number]>('new');
  const { data, loading, reload, mutate } = useApi<ListResp>(`/api/admin/orders?group=${group}`, { interval: 10_000 });
  const lastNew = useRef<number | null>(null);
  const [more, setMore] = useState(false);
  useMainButton(null);
  useOnFocus(() => void reload(true));

  useEffect(() => {
    const n = data?.counts.new;
    if (n === undefined) return;
    if (lastNew.current !== null && n > lastNew.current) {
      haptic.notify('warning');
      toast(t('🔔 Yangi buyurtma!', '🔔 Новый заказ!'), 'info');
    }
    lastNew.current = n;
  }, [data?.counts.new, t]);

  const label: Record<string, string> = {
    new: t('Yangi', 'Новые'),
    active: t('Jarayonda', 'В работе'),
    done: t('Bajarilgan', 'Выполненные'),
    cancelled: t('Bekor qilingan', 'Отменённые'),
    unpaid: t('Toʻlanmagan', 'Не оплачены'),
    all: t('Hammasi', 'Все'),
  };
  const count = (g: string) => (g === 'new' ? data?.counts.new : g === 'active' ? data?.counts.active : g === 'unpaid' ? data?.counts.unpaid : undefined);

  const loadMore = async () => {
    if (!data?.orders.length) return;
    setMore(true);
    try {
      const r = await get<ListResp>(`/api/admin/orders?group=${group}&before=${data.orders[data.orders.length - 1].id}`);
      mutate({ ...r, orders: [...data.orders, ...r.orders] });
    } finally {
      setMore(false);
    }
  };

  return (
    <div className="page">
      <PageHeader title={t('Buyurtmalar', 'Заказы')} />
      <div className="chips-scroll pad-x sticky-chips">
        {GROUPS.map((g) => (
          <Chip key={g} on={group === g} onClick={() => setGroup(g)}>
            {label[g]}
            {count(g) ? <span className="chip-count">{count(g)}</span> : null}
          </Chip>
        ))}
      </div>
      {loading && !data ? (
        <div className="pad stack-gap">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h={104} r={18} />
          ))}
        </div>
      ) : !data?.orders.length ? (
        <Empty emoji={group === 'new' ? '☕' : '📭'} title={group === 'new' ? t('Yangi buyurtmalar yoʻq', 'Новых заказов нет') : t('Bu yerda hozircha boʻsh', 'Здесь пока пусто')} text={group === 'new' ? t('Yangi buyurtma kelishi bilan bot sizga xabar beradi', 'Бот сообщит, как только придёт новый заказ') : undefined} />
      ) : (
        <div className="pad stack-gap">
          {data.orders.map((o) => (
            <AdminOrderCard key={o.id} o={o} />
          ))}
          {data.orders.length >= 30 && data.orders.length % 30 === 0 && (
            <Btn variant="soft" block loading={more} onClick={loadMore}>
              {t('Yana koʻrsatish', 'Показать ещё')}
            </Btn>
          )}
        </div>
      )}
      <p className="hint-center">{lang === 'ru' ? 'Список обновляется автоматически' : 'Roʻyxat avtomatik yangilanadi'}</p>
      <div className="bottom-space" />
    </div>
  );
}

export function AdminOrder({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const id = Number(params.id);
  const path = `/api/admin/orders/${id}`;
  const { data, error, mutate, reload } = useApi<{ order: Order; customer: { orders: number; spent: number; bonus: number } }>(path, { interval: 10_000 });
  const [busy, setBusy] = useState(false);
  const o = data?.order;
  useOnFocus(() => void reload(true));

  const setStatus = async (status: OrderStatus) => {
    setBusy(true);
    try {
      const r = await post<{ order: Order; customer: { orders: number; spent: number; bonus: number } }>(`${path}/status`, { status });
      mutate(r);
      invalidate('/api/admin/orders?');
      haptic.notify('success');
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
      void reload(true);
    } finally {
      setBusy(false);
    }
  };

  const next = o ? nextOf(o) : null;
  useMainButton(o && next ? { text: lang === 'ru' ? ACTION[next][1] : ACTION[next][0], loading: busy, onClick: () => setStatus(next) } : null);

  if (error && !o) return <Empty emoji="🔍" title={errorText(error.code, lang)} />;
  if (!o)
    return (
      <div className="page">
        <PageHeader title={`#${id}`} />
        <div className="pad stack-gap">
          <Skeleton h={120} r={18} />
          <Skeleton h={200} r={18} />
        </div>
      </div>
    );

  const c = data!.customer;
  const addr = o.address;
  const mapUrl = addr?.lat != null ? `https://yandex.uz/maps/?pt=${addr.lon},${addr.lat}&z=17&l=map` : addr?.text ? `https://yandex.uz/maps/?text=${encodeURIComponent(addr.text)}` : '';
  return (
    <div className="page">
      <PageHeader title={`${t('Buyurtma', 'Заказ')} #${o.id}`} subtitle={`${dateTime(o.createdAt, lang)} · ${typeText(o.type, lang)}`} right={<Pill tone={statusTone(o.status)}>{statusText(o.status, lang, o.type)}</Pill>} />

      {o.paymentStatus === 'refund' && (
        <div className="notice notice-red">{t(`Mijoz ${payText(o.paymentMethod, lang)} orqali toʻlagan. Pulni ${payText(o.paymentMethod, lang)} kabineti orqali qaytaring.`, `Клиент оплатил через ${payText(o.paymentMethod, lang)}. Верните деньги через кабинет ${payText(o.paymentMethod, lang)}.`)}</div>
      )}
      {o.scheduleAt && (
        <div className="notice notice-amber">
          <Clock size={18} /> {t('Oldindan buyurtma', 'Предзаказ')}: <b>{dateTime(o.scheduleAt, lang)}</b>
        </div>
      )}

      <div className="card">
        <div className="cust">
          <div>
            <b>{o.customer.name}</b>
            <div className="muted">
              {c.orders > 0 ? t(`${c.orders} ta buyurtma · ${money(c.spent, lang)}`, `${c.orders} заказов · ${money(c.spent, lang)}`) : t('Yangi mijoz ✨', 'Новый клиент ✨')}
            </div>
          </div>
          <div className="cust-actions">
            {o.customer.phone && (
              <Btn size="sm" variant="soft" icon={<Phone size={16} />} onClick={() => callPhone(o.customer.phone)}>
                {prettyPhone(o.customer.phone)}
              </Btn>
            )}
            {o.customer.username && (
              <Btn size="sm" variant="soft" icon={<MessageCircle size={16} />} onClick={() => openLink(`https://t.me/${o.customer.username}`)}>
                @{o.customer.username}
              </Btn>
            )}
          </div>
        </div>
        {o.type === 'delivery' && addr && (
          <button className="row row-tap" onClick={() => mapUrl && openLink(mapUrl)}>
            <span className="row-icon tone-green">
              <MapPin size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">{addr.text || t('Joylashuv boʻyicha', 'По геолокации')}</span>
              <span className="row-sub">
                {[addr.entrance && `${t('podyezd', 'подъезд')} ${addr.entrance}`, addr.floor && `${t('qavat', 'этаж')} ${addr.floor}`, addr.apartment && `${t('xonadon', 'кв.')} ${addr.apartment}`, addr.landmark].filter(Boolean).join(', ') || t('Xaritada ochish', 'Открыть на карте')}
              </span>
            </span>
          </button>
        )}
        {o.type === 'dinein' && (
          <div className="row">
            <span className="row-icon tone-accent">
              <UtensilsCrossed size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">
                {t('Stol', 'Стол')} № {o.tableNo}
              </span>
            </span>
          </div>
        )}
      </div>

      <div className="card">
        {o.items.map((it, i) => (
          <div key={i} className="oline">
            <span className="oline-qty">{it.qty}×</span>
            <div className="oline-main">
              <div className="oline-name">{L(it.name, lang)}</div>
              {it.options.length > 0 && <div className="oline-opts">{it.options.map((x) => L(x.name, lang)).join(', ')}</div>}
            </div>
            <div className="oline-sum">{num(it.total)}</div>
          </div>
        ))}
        <div className="summary">
          {o.discount > 0 && (
            <div className="sum-row">
              <span>
                {t('Promokod', 'Промокод')} {o.promoCode}
              </span>
              <span>−{num(o.discount)}</span>
            </div>
          )}
          {o.bonusUsed > 0 && (
            <div className="sum-row">
              <span>{t('Bonus bilan', 'Бонусами')}</span>
              <span>−{num(o.bonusUsed)}</span>
            </div>
          )}
          {o.type === 'delivery' && (
            <div className="sum-row">
              <span>{t('Yetkazib berish', 'Доставка')}</span>
              <span>{o.deliveryFee ? num(o.deliveryFee) : t('bepul', 'бесплатно')}</span>
            </div>
          )}
          <div className="sum-row sum-total">
            <span>{t('Jami', 'Итого')}</span>
            <span>{money(o.total, lang)}</span>
          </div>
          <div className="sum-row">
            <span>{payText(o.paymentMethod, lang)}</span>
            <span>{o.paymentStatus === 'paid' ? <span className="text-green">✓ {t('toʻlangan', 'оплачен')}</span> : o.paymentStatus === 'refund' ? t('qaytarish kerak', 'нужен возврат') : t('toʻlanmagan', 'не оплачен')}</span>
          </div>
        </div>
      </div>

      {(o.comment || o.cutlery > 0) && (
        <div className="card kv">
          {o.comment && (
            <div>
              <span>{t('Izoh', 'Комментарий')}</span>
              <b>{o.comment}</b>
            </div>
          )}
          {o.cutlery > 0 && (
            <div>
              <span>{t('Vilka-qoshiq', 'Приборы')}</span>
              <b>{o.cutlery}</b>
            </div>
          )}
        </div>
      )}

      <div className="card timeline">
        {[...o.history].reverse().map((h, i) => (
          <div key={i} className="tl-row">
            <span className="tl-time">{hm(h.at)}</span>
            <span className={cx('tl-dot', i === 0 && 'is-cur')} />
            <span className="tl-text">
              {statusText(h.status, lang, o.type)}
              {h.note && h.status === 'cancelled' ? ` — ${h.note}` : ''}
            </span>
          </div>
        ))}
      </div>

      {!['done', 'cancelled'].includes(o.status) && (
        <div className="pad">
          <Btn variant="danger-soft" block onClick={() => nav.sheet('admin-cancel', { id: o.id })}>
            {t('Buyurtmani bekor qilish', 'Отменить заказ')}
          </Btn>
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export function CancelSheet({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { id: layerId } = useLayer();
  const reasons = [
    t('Taom tugab qolgan', 'Блюдо закончилось'),
    t('Mijoz bilan bogʻlanib boʻlmadi', 'Не удалось связаться с клиентом'),
    t('Manzil yetkazib berish hududidan tashqarida', 'Адрес вне зоны доставки'),
    t('Mijozning iltimosi bilan', 'По просьбе клиента'),
    t('Kafe yopiq', 'Кафе закрыто'),
  ];
  const [pick, setPick] = useState(0);
  const [other, setOther] = useState('');
  const [busy, setBusy] = useState(false);
  const reason = pick === -1 ? other.trim() : reasons[pick];

  const confirm = async () => {
    setBusy(true);
    try {
      await post(`/api/admin/orders/${params.id}/status`, { status: 'cancelled', reason });
      invalidate('/api/admin/orders');
      toast(t('Buyurtma bekor qilindi, mijozga xabar yuborildi', 'Заказ отменён, клиент уведомлён'), 'ok');
      useNav.getState().close(layerId);
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };

  useMainButton({ text: t('Bekor qilishni tasdiqlash', 'Подтвердить отмену'), color: '#FF3B30', textColor: '#ffffff', disabled: !reason, loading: busy, onClick: confirm });

  return (
    <SheetFrame title={`${t('Bekor qilish', 'Отмена')} #${params.id}`}>
      <div className="pad stack-gap-sm">
        <p className="muted">{t('Sababni tanlang — u mijozga yuboriladi.', 'Выберите причину — она будет отправлена клиенту.')}</p>
        {reasons.map((r, i) => (
          <button key={r} className={cx('opt', pick === i && 'is-on')} onClick={() => setPick(i)}>
            <Radio on={pick === i} />
            <span className="opt-name">{r}</span>
          </button>
        ))}
        <button className={cx('opt', pick === -1 && 'is-on')} onClick={() => setPick(-1)}>
          <Radio on={pick === -1} />
          <span className="opt-name">{t('Boshqa sabab', 'Другая причина')}</span>
        </button>
        {pick === -1 && <TextArea autoFocus rows={2} maxLength={200} value={other} onChange={(e) => setOther(e.target.value)} placeholder={t('Sababni yozing', 'Опишите причину')} />}
      </div>
    </SheetFrame>
  );
}

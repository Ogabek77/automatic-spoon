import { Check, ChevronRight, Phone, RotateCcw, Star } from 'lucide-react';
import { useState } from 'react';
import type { Order, OrderStatus, OrderSummary, OrderType } from '../../api/_lib/types';
import { DishImage } from '../components/DishImage';
import { Btn, Empty, PageHeader, Pill, Skeleton, StarInput, TextArea, cx } from '../components/ui';
import { ApiError, post, useApi } from '../lib/api';
import { L, dateTime, hm, money, payText, pieces, prettyPhone, statusText, statusTone, typeText } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { useMenu } from '../lib/menu';
import { nav, useMainButton, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { callPhone, confirmDialog, haptic, openInvoice, openLink } from '../lib/tg';

const FLOWS: Record<OrderType, OrderStatus[]> = {
  delivery: ['new', 'accepted', 'cooking', 'delivering', 'done'],
  pickup: ['new', 'accepted', 'cooking', 'ready', 'done'],
  dinein: ['new', 'accepted', 'cooking', 'ready', 'done'],
};

const STEP_LABEL: Record<OrderStatus, [string, string]> = {
  pending_payment: ['Toʻlov', 'Оплата'],
  new: ['Qabul', 'Принят'],
  accepted: ['Tasdiq', 'Подтверждён'],
  cooking: ['Oshxona', 'Кухня'],
  delivering: ['Yoʻlda', 'В пути'],
  ready: ['Tayyor', 'Готов'],
  done: ['Yakun', 'Готово'],
  cancelled: ['Bekor', 'Отменён'],
};

const HERO: Record<OrderStatus, string> = {
  pending_payment: '💳',
  new: '🧾',
  accepted: '✅',
  cooking: '👨‍🍳',
  delivering: '🛵',
  ready: '🛎️',
  done: '🎉',
  cancelled: '😔',
};

export const useRepeat = () => {
  const add = useApp((s) => s.add);
  const { byId } = useMenu();
  const t = useT();
  return (o: Order) => {
    let n = 0;
    for (const it of o.items) {
      const d = byId.get(it.dishId);
      if (!d || !d.available || !d.visible) continue;
      // map stored option names back to option ids
      const opts: Record<string, string[]> = {};
      for (const sel of it.options) {
        for (const g of d.options) {
          const found = g.options.find((x) => x.name.uz === sel.name.uz && g.name.uz === sel.group.uz);
          if (found) opts[g.id] = [...(opts[g.id] || []), found.id];
        }
      }
      add({ dishId: d.id, qty: it.qty, options: opts });
      n++;
    }
    if (n) {
      toast(t('Taomlar savatga qoʻshildi', 'Блюда добавлены в корзину'), 'ok');
      nav.push('cart');
    } else toast(t('Bu taomlar hozir mavjud emas', 'Эти блюда сейчас недоступны'), 'error');
  };
};

export const Progress = ({ o }: { o: Pick<Order, 'status' | 'type'> }) => {
  const lang = useApp((s) => s.lang);
  if (o.status === 'cancelled' || o.status === 'pending_payment') return null;
  const flow = FLOWS[o.type];
  const idx = flow.indexOf(o.status);
  return (
    <div className="steps">
      {flow.map((st, i) => (
        <div key={st} className={cx('step', i < idx && 'is-done', i === idx && 'is-cur')}>
          <span className="step-dot">{i < idx || o.status === 'done' ? <Check size={12} strokeWidth={3.4} /> : null}</span>
          <span className="step-label">{lang === 'ru' ? STEP_LABEL[st][1] : STEP_LABEL[st][0]}</span>
        </div>
      ))}
    </div>
  );
};

const heroText = (o: Order, lang: 'uz' | 'ru', eta: string) => {
  const ru = lang === 'ru';
  switch (o.status) {
    case 'pending_payment':
      return ru ? 'Заказ будет отправлен в кафе после оплаты' : 'Toʻlovdan soʻng buyurtma kafega yuboriladi';
    case 'new':
      return o.scheduleAt
        ? ru
          ? `Предзаказ на ${dateTime(o.scheduleAt, lang)}`
          : `Oldindan buyurtma: ${dateTime(o.scheduleAt, lang)}`
        : ru
          ? 'Кафе скоро подтвердит ваш заказ'
          : 'Kafe tez orada buyurtmangizni tasdiqlaydi';
    case 'accepted':
      return ru ? 'Заказ подтверждён и скоро начнёт готовиться' : 'Buyurtma tasdiqlandi va tez orada tayyorlanadi';
    case 'cooking':
      return ru ? `Повара готовят ваш заказ · ~${eta} мин` : `Oshpazlar buyurtmangizni tayyorlamoqda · ~${eta} daq`;
    case 'delivering':
      return ru ? 'Курьер уже едет к вам' : 'Kuryer sizga yoʻl oldi';
    case 'ready':
      return o.type === 'dinein' ? (ru ? 'Сейчас принесём к вашему столу' : 'Hozir stolingizga olib boramiz') : ru ? 'Можно забирать!' : 'Olib ketishingiz mumkin!';
    case 'done':
      return ru ? 'Приятного аппетита! Спасибо, что выбрали нас' : 'Yoqimli ishtaha! Bizni tanlaganingiz uchun rahmat';
    case 'cancelled':
      return o.cancelReason === 'payment_timeout'
        ? ru
          ? 'Заказ отменён: оплата не поступила за 30 минут'
          : 'Buyurtma bekor qilindi: 30 daqiqa ichida toʻlov qilinmadi'
        : ru
          ? 'Заказ отменён'
          : 'Buyurtma bekor qilindi';
  }
};

export function OrderDetail({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const boot = useApp((s) => s.boot!);
  const repeat = useRepeat();
  const id = Number(params.id);
  const { data, error, mutate, reload } = useApi<{ order: Order }>(`/api/orders/${id}`, { interval: 8000 });
  const [busy, setBusy] = useState<string | null>(null);
  const o = data?.order;
  const s = boot.settings;

  const pay = async (method?: 'cash' | 'click' | 'payme') => {
    if (!o) return;
    setBusy(method || 'pay');
    try {
      const r = await post<{ order: Order; invoiceLink?: string }>(`/api/orders/${o.id}/pay`, { method: method || o.paymentMethod });
      if (r.invoiceLink) {
        const st = await openInvoice(r.invoiceLink);
        if (st === 'paid') {
          haptic.notify('success');
          toast(t('Toʻlov qabul qilindi', 'Оплата прошла'), 'ok');
          window.setTimeout(() => void reload(true), 1500);
        }
      } else {
        mutate({ order: r.order });
        toast(t('Buyurtma kafega yuborildi', 'Заказ отправлен в кафе'), 'ok');
      }
      void useApp.getState().loadMe();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(null);
    }
  };

  const cancel = async () => {
    if (!o || !(await confirmDialog(t('Buyurtmani bekor qilmoqchimisiz?', 'Отменить заказ?')))) return;
    setBusy('cancel');
    try {
      const r = await post<{ order: Order }>(`/api/orders/${o.id}/cancel`);
      mutate({ order: r.order });
      toast(t('Buyurtma bekor qilindi', 'Заказ отменён'));
      void useApp.getState().loadMe();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(null);
    }
  };

  useMainButton(
    !o
      ? null
      : o.status === 'pending_payment' && o.paymentMethod !== 'cash'
        ? { text: `${t('Toʻlash', 'Оплатить')} · ${money(o.total, lang)}`, onClick: () => pay(), loading: busy === 'pay', shine: true }
        : o.status === 'done' && !o.rated
          ? { text: t('⭐ Taomlarni baholash', '⭐ Оценить блюда'), onClick: () => nav.push('rate', { id: o.id }) }
          : o.status === 'done' || o.status === 'cancelled'
            ? { text: t('Yana buyurtma berish', 'Повторить заказ'), onClick: () => repeat(o) }
            : null,
  );

  if (error && !o)
    return (
      <div className="page">
        <PageHeader title={`${t('Buyurtma', 'Заказ')} #${id}`} />
        <Empty emoji="🔍" title={error.code === 'not_found' ? t('Buyurtma topilmadi', 'Заказ не найден') : errorText(error.code, lang)} />
      </div>
    );

  if (!o)
    return (
      <div className="page">
        <PageHeader title={`${t('Buyurtma', 'Заказ')} #${id}`} />
        <div className="card pad-lg">
          <Skeleton h={60} w={60} r={30} />
          <Skeleton h={20} w="60%" />
          <Skeleton h={14} w="80%" />
        </div>
      </div>
    );

  const canCancel = o.status === 'pending_payment' || (o.status === 'new' && o.paymentStatus !== 'paid');
  return (
    <div className="page">
      <PageHeader title={`${t('Buyurtma', 'Заказ')} #${o.id}`} subtitle={dateTime(o.createdAt, lang)} />

      <div className={cx('card status-hero', `tone-${statusTone(o.status)}`)}>
        <div className="status-emoji" key={o.status}>
          {HERO[o.status]}
        </div>
        <div className="status-title">{statusText(o.status, lang, o.type)}</div>
        <div className="status-sub">{heroText(o, lang, s[o.type].eta)}</div>
        <Progress o={o} />
        {o.status === 'pending_payment' && (
          <div className="status-actions">
            {s.payments.cash && (
              <Btn variant="secondary" loading={busy === 'cash'} onClick={() => pay('cash')}>
                {t('Naqd toʻlayman', 'Оплачу наличными')}
              </Btn>
            )}
            {o.paymentMethod === 'cash' && (
              <Btn loading={busy === 'pay'} onClick={() => pay()}>
                {t('Toʻlash', 'Оплатить')}
              </Btn>
            )}
          </div>
        )}
      </div>

      <div className="card">
        {o.items.map((it, i) => (
          <div key={i} className="oline">
            <DishImage image={it.image} emoji={it.emoji} hue={it.hue} size="xs" />
            <div className="oline-main">
              <div className="oline-name">
                {L(it.name, lang)} <span className="muted">× {it.qty}</span>
              </div>
              {it.options.length > 0 && <div className="oline-opts">{it.options.map((x) => L(x.name, lang)).join(', ')}</div>}
            </div>
            <div className="oline-sum">{money(it.total, lang)}</div>
          </div>
        ))}
        <div className="summary">
          <div className="sum-row">
            <span>{t('Taomlar', 'Блюда')}</span>
            <span>{money(o.subtotal, lang)}</span>
          </div>
          {o.discount > 0 && (
            <div className="sum-row text-green">
              <span>
                {t('Promokod', 'Промокод')} {o.promoCode}
              </span>
              <span>−{money(o.discount, lang)}</span>
            </div>
          )}
          {o.bonusUsed > 0 && (
            <div className="sum-row text-green">
              <span>{t('Bonus', 'Бонусы')}</span>
              <span>−{money(o.bonusUsed, lang)}</span>
            </div>
          )}
          {o.type === 'delivery' && (
            <div className="sum-row">
              <span>{t('Yetkazib berish', 'Доставка')}</span>
              <span>{o.deliveryFee > 0 ? money(o.deliveryFee, lang) : t('Bepul', 'Бесплатно')}</span>
            </div>
          )}
          <div className="sum-row sum-total">
            <span>{t('Jami', 'Итого')}</span>
            <span>{money(o.total, lang)}</span>
          </div>
          {o.bonusEarned > 0 && <div className="sum-earn">💎 +{money(o.bonusEarned, lang)} {t('bonus hisobingizga tushdi', 'бонусов начислено')}</div>}
        </div>
      </div>

      <div className="card kv">
        <div>
          <span>{t('Turi', 'Тип')}</span>
          <b>{typeText(o.type, lang)}</b>
        </div>
        {o.address && (
          <div>
            <span>{t('Manzil', 'Адрес')}</span>
            <b>
              {[o.address.text, o.address.entrance && `${t('podyezd', 'подъезд')} ${o.address.entrance}`, o.address.floor && `${t('qavat', 'этаж')} ${o.address.floor}`, o.address.apartment && `${t('xonadon', 'кв.')} ${o.address.apartment}`]
                .filter(Boolean)
                .join(', ') || t('Joylashuv boʻyicha', 'По геолокации')}
            </b>
          </div>
        )}
        {o.tableNo && (
          <div>
            <span>{t('Stol', 'Стол')}</span>
            <b>№ {o.tableNo}</b>
          </div>
        )}
        {o.scheduleAt && (
          <div>
            <span>{t('Vaqti', 'Время')}</span>
            <b>{dateTime(o.scheduleAt, lang)}</b>
          </div>
        )}
        <div>
          <span>{t('Toʻlov', 'Оплата')}</span>
          <b>
            {payText(o.paymentMethod, lang)} ·{' '}
            {o.paymentStatus === 'paid' ? (
              <span className="text-green">{t('toʻlangan', 'оплачен')}</span>
            ) : o.paymentStatus === 'refund' ? (
              t('qaytariladi', 'возврат')
            ) : (
              t('toʻlanmagan', 'не оплачен')
            )}
          </b>
        </div>
        {o.comment && (
          <div>
            <span>{t('Izoh', 'Комментарий')}</span>
            <b>{o.comment}</b>
          </div>
        )}
      </div>

      <div className="card">
        {s.phone && (
          <button className="row row-tap" onClick={() => callPhone(s.phone)}>
            <span className="row-icon tone-green">
              <Phone size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">{t('Kafega qoʻngʻiroq qilish', 'Позвонить в кафе')}</span>
              <span className="row-sub">{prettyPhone(s.phone)}</span>
            </span>
            <ChevronRight size={18} className="row-chev" />
          </button>
        )}
        {s.socials.telegram && (
          <button className="row row-tap" onClick={() => openLink(`https://t.me/${s.socials.telegram}`)}>
            <span className="row-icon tone-blue">✈️</span>
            <span className="row-main">
              <span className="row-title">{t('Telegram orqali yozish', 'Написать в Telegram')}</span>
              <span className="row-sub">@{s.socials.telegram}</span>
            </span>
            <ChevronRight size={18} className="row-chev" />
          </button>
        )}
        {(o.status === 'done' || o.status === 'cancelled') && (
          <button className="row row-tap" onClick={() => repeat(o)}>
            <span className="row-icon tone-accent">
              <RotateCcw size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">{t('Shu buyurtmani takrorlash', 'Повторить этот заказ')}</span>
            </span>
            <ChevronRight size={18} className="row-chev" />
          </button>
        )}
        {o.status === 'done' && !o.rated && (
          <button className="row row-tap" onClick={() => nav.push('rate', { id: o.id })}>
            <span className="row-icon tone-amber">
              <Star size={18} />
            </span>
            <span className="row-main">
              <span className="row-title">{t('Taomlarni baholang', 'Оцените блюда')}</span>
              <span className="row-sub">{t('Fikringiz biz uchun muhim', 'Нам важно ваше мнение')}</span>
            </span>
            <ChevronRight size={18} className="row-chev" />
          </button>
        )}
      </div>

      {canCancel && (
        <div className="pad">
          <Btn variant="danger-soft" block loading={busy === 'cancel'} onClick={cancel}>
            {t('Buyurtmani bekor qilish', 'Отменить заказ')}
          </Btn>
        </div>
      )}

      {o.history.length > 0 && (
        <div className="card timeline">
          {[...o.history].reverse().map((h, i) => (
            <div key={i} className="tl-row">
              <span className="tl-time">{hm(h.at)}</span>
              <span className={cx('tl-dot', i === 0 && 'is-cur')} />
              <span className="tl-text">{statusText(h.status, lang, o.type)}</span>
            </div>
          ))}
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export const OrderCard = ({ o, onClick }: { o: OrderSummary; onClick: () => void }) => {
  const lang = useApp((s) => s.lang);
  return (
    <button className="ocard" onClick={onClick}>
      <div className="ocard-top">
        <b>#{o.id}</b>
        <Pill tone={statusTone(o.status)}>{statusText(o.status, lang, o.type)}</Pill>
      </div>
      <div className="ocard-title">{o.title}</div>
      <div className="ocard-bottom">
        <span>
          {dateTime(o.createdAt, lang)} · {typeText(o.type, lang)}
        </span>
        <b>{money(o.total, lang)}</b>
      </div>
    </button>
  );
};

export function Orders() {
  const t = useT();
  const { data, loading } = useApi<{ orders: OrderSummary[] }>('/api/orders', { interval: 15000 });
  const orders = data?.orders || [];
  const active = orders.filter((o) => !['done', 'cancelled'].includes(o.status));
  const past = orders.filter((o) => ['done', 'cancelled'].includes(o.status));
  useMainButton(null);
  return (
    <div className="page">
      <PageHeader title={t('Buyurtmalarim', 'Мои заказы')} />
      {loading && !data ? (
        <div className="pad stack-gap">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} h={96} r={18} />
          ))}
        </div>
      ) : !orders.length ? (
        <Empty
          emoji="🧾"
          title={t('Hali buyurtma bermagansiz', 'Заказов пока нет')}
          text={t('Birinchi buyurtmangizga SALOM15 promokodi bilan chegirma oling', 'Получите скидку на первый заказ по промокоду SALOM15')}
          action={<Btn onClick={() => nav.reset('home')}>{t('Menyuni ochish', 'Открыть меню')}</Btn>}
        />
      ) : (
        <>
          {active.length > 0 && <h2 className="list-h">{t('Faol', 'Активные')}</h2>}
          <div className="pad stack-gap">
            {active.map((o) => (
              <OrderCard key={o.id} o={o} onClick={() => nav.push('order', { id: o.id })} />
            ))}
          </div>
          {past.length > 0 && <h2 className="list-h">{t('Tarix', 'История')}</h2>}
          <div className="pad stack-gap">
            {past.map((o) => (
              <OrderCard key={o.id} o={o} onClick={() => nav.push('order', { id: o.id })} />
            ))}
          </div>
        </>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export function Success({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const boot = useApp((s) => s.boot!);
  const { data } = useApi<{ order: Order }>(`/api/orders/${params.id}`);
  const o = data?.order;
  useMainButton({ text: t('Buyurtmani kuzatish', 'Отслеживать заказ'), onClick: () => nav.replace('order', { id: params.id }) });
  const eta = o ? boot.settings[o.type].eta : boot.settings.delivery.eta;
  return (
    <div className="page success">
      <div className="success-badge">
        <svg viewBox="0 0 52 52">
          <circle cx="26" cy="26" r="24" />
          <path d="M15 27l7 7 15-16" />
        </svg>
      </div>
      <h1>{params.paid ? t('Toʻlov qabul qilindi!', 'Оплата прошла!') : t('Buyurtma qabul qilindi!', 'Заказ принят!')}</h1>
      <p className="success-sub">
        {t('Buyurtma raqami', 'Номер заказа')} <b>#{params.id}</b>
      </p>
      <div className="card success-card">
        <div className="sum-row">
          <span>{t('Taxminiy vaqt', 'Примерное время')}</span>
          <b>{o?.scheduleAt ? dateTime(o.scheduleAt, lang) : `${eta} ${t('daqiqa', 'мин')}`}</b>
        </div>
        {o && (
          <>
            <div className="sum-row">
              <span>{pieces(o.items.reduce((n, i) => n + i.qty, 0), lang)}</span>
              <b>{money(o.total, lang)}</b>
            </div>
            {o.bonusUsed > 0 && (
              <div className="sum-row text-green">
                <span>{t('Bonus ishlatildi', 'Списано бонусов')}</span>
                <b>{money(o.bonusUsed, lang)}</b>
              </div>
            )}
          </>
        )}
      </div>
      <p className="hint-center">
        {t('Buyurtma holati oʻzgarganda bot sizga xabar yuboradi.', 'Бот сообщит вам, когда статус заказа изменится.')}
      </p>
      <Btn variant="ghost" onClick={() => nav.reset('home')}>
        {t('Menyuga qaytish', 'Вернуться в меню')}
      </Btn>
    </div>
  );
}

export function Rate({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { data } = useApi<{ order: Order }>(`/api/orders/${params.id}`);
  const [ratings, setRatings] = useState<Record<number, { rating: number; text: string }>>({});
  const [busy, setBusy] = useState(false);
  const items = data?.order.items.filter((it, i, a) => a.findIndex((x) => x.dishId === it.dishId) === i) || [];
  const rated = Object.values(ratings).filter((r) => r.rating > 0).length;

  const submit = async () => {
    setBusy(true);
    try {
      await post(`/api/orders/${params.id}/review`, {
        ratings: Object.entries(ratings)
          .filter(([, r]) => r.rating > 0)
          .map(([dishId, r]) => ({ dishId: Number(dishId), rating: r.rating, text: r.text })),
      });
      toast(t('Rahmat! Bahoyingiz saqlandi', 'Спасибо! Ваша оценка сохранена'), 'ok');
      void useApp.getState().loadBoot(true);
      nav.back();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };

  useMainButton(
    data?.order.rated
      ? null
      : { text: rated ? t('Yuborish', 'Отправить') : t('Yulduzchani tanlang', 'Поставьте оценку'), disabled: !rated, loading: busy, onClick: submit },
  );

  if (data?.order.rated)
    return (
      <div className="page">
        <PageHeader title={t('Baholash', 'Оценка')} />
        <Empty emoji="💛" title={t('Siz bu buyurtmani baholagansiz', 'Вы уже оценили этот заказ')} text={t('Fikringiz uchun rahmat!', 'Спасибо за отзыв!')} />
      </div>
    );

  return (
    <div className="page">
      <PageHeader title={t('Taomlar sizga yoqdimi?', 'Как вам блюда?')} subtitle={`${t('Buyurtma', 'Заказ')} #${params.id}`} />
      {!data ? (
        <div className="pad stack-gap">
          <Skeleton h={140} r={18} />
          <Skeleton h={140} r={18} />
        </div>
      ) : (
        <div className="pad stack-gap">
          {items.map((it) => {
            const r = ratings[it.dishId] || { rating: 0, text: '' };
            return (
              <div key={it.dishId} className="card rate-card">
                <div className="rate-head">
                  <DishImage image={it.image} emoji={it.emoji} hue={it.hue} size="sm" />
                  <b>{L(it.name, lang)}</b>
                </div>
                <StarInput value={r.rating} onChange={(v) => setRatings((x) => ({ ...x, [it.dishId]: { ...r, rating: v } }))} />
                {r.rating > 0 && (
                  <TextArea
                    rows={2}
                    maxLength={500}
                    placeholder={r.rating >= 4 ? t('Nimasi yoqdi? (ixtiyoriy)', 'Что понравилось? (необязательно)') : t('Nimani yaxshilashimiz kerak?', 'Что нам улучшить?')}
                    value={r.text}
                    onChange={(e) => setRatings((x) => ({ ...x, [it.dishId]: { ...r, text: e.target.value } }))}
                  />
                )}
              </div>
            );
          })}
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

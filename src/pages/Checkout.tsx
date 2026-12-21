import { Banknote, Clock, Gem, LocateFixed, MapPin, Phone, Store, User, UtensilsCrossed, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Address, Order, PaymentMethod } from '../../api/_lib/types';
import { Btn, Chip, Field, Input, PageHeader, Radio, Section, Stepper, TextArea, cx } from '../components/ui';
import { ApiError, patch, post } from '../lib/api';
import { L, dayLabel, hm, money, normPhone, pieces, typePhone } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { isOpenAt, timeSlots, useCartTotals } from '../lib/menu';
import { nav, useMainButton } from '../lib/nav';
import { useQuote } from '../lib/quote';
import { toast, useApp } from '../lib/store';
import { atLeast, getLocation, haptic, openInvoice, openLink, requestContact } from '../lib/tg';
import { TypeSwitch, useOrderType } from './Cart';

const PayIcon = ({ m }: { m: PaymentMethod }) =>
  m === 'cash' ? (
    <span className="pay-logo pay-cash">
      <Banknote size={20} />
    </span>
  ) : (
    <span className={cx('pay-logo', `pay-${m}`)}>{m === 'click' ? 'click' : 'payme'}</span>
  );

export default function Checkout() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const cart = useApp((s) => s.cart);
  const draft = useApp((s) => s.draft);
  const me = useApp((s) => s.me);
  const boot = useApp((s) => s.boot!);
  const setDraft = useApp((s) => s.setDraft);
  const clearCart = useApp((s) => s.clearCart);
  const setMe = useApp((s) => s.setMe);
  const totals = useCartTotals();
  const type = useOrderType();
  const s = boot.settings;
  const { q, loading } = useQuote({ items: cart, type, promo: draft.promo, useBonus: draft.useBonus }, true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [locating, setLocating] = useState(false);
  const openNow = isOpenAt(s.hours) && !s.ordersPaused;
  const slots = useMemo(() => timeSlots(s.hours), [s.hours]);
  const [pickTime, setPickTime] = useState(Boolean(draft.when) || !openNow);

  const pays = (
    [
      { m: 'cash', on: s.payments.cash, sub: type === 'delivery' ? t('Kuryerga naqd yoki karta orqali', 'Курьеру наличными или картой') : t('Kassada naqd yoki karta orqali', 'На кассе наличными или картой') },
      { m: 'click', on: s.online.click, sub: t('Hoziroq ilovada toʻlash', 'Оплата сейчас в приложении') },
      { m: 'payme', on: s.online.payme, sub: t('Hoziroq ilovada toʻlash', 'Оплата сейчас в приложении') },
    ] as { m: PaymentMethod; on: boolean; sub: string }[]
  ).filter((p) => p.on);

  useEffect(() => {
    if (pays.length && !pays.some((p) => p.m === draft.payment)) setDraft({ payment: pays[0].m });
  }, [pays.length, draft.payment]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!cart.length) nav.reset('home');
  }, [cart.length]);

  const setAddr = (p: Partial<Address>) => setDraft({ address: { ...draft.address, ...p } });
  const total = q?.total ?? totals.sum;
  const online = draft.payment !== 'cash';

  const validate = () => {
    const e: Record<string, string> = {};
    if (type !== 'dinein' && !normPhone(draft.phone)) e.phone = errorText('bad_phone', lang);
    if (type === 'delivery' && draft.address.text.trim().length < 3 && draft.address.lat == null) e.address = errorText('bad_address', lang);
    if (type === 'dinein' && !draft.tableNo.trim()) e.table = errorText('bad_table', lang);
    if (pickTime && !draft.when) e.time = t('Vaqtni tanlang', 'Выберите время');
    if (!pays.length) e.pay = errorText('payment_disabled', lang);
    setErrors(e);
    if (Object.keys(e).length) {
      haptic.notify('error');
      const first = document.querySelector(`[data-err="${Object.keys(e)[0]}"]`);
      first?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return false;
    }
    return true;
  };

  const rememberAddress = async () => {
    if (type !== 'delivery' || !me) return;
    const a = draft.address;
    const list = [a, ...me.addresses.filter((x) => x.text.trim() !== a.text.trim())].slice(0, 5);
    try {
      setMe(await patch('/api/me', { addresses: list }));
    } catch {
      /* not critical */
    }
  };

  const submit = async () => {
    if (busy || !validate()) return;
    setBusy(true);
    try {
      const r = await post<{ order: Order; invoiceLink?: string }>('/api/orders', {
        items: cart.map((l) => ({ dishId: l.dishId, qty: l.qty, options: l.options })),
        type,
        promo: q?.promo?.ok ? draft.promo : undefined,
        useBonus: draft.useBonus,
        payment: draft.payment,
        name: draft.name,
        phone: draft.phone,
        address: type === 'delivery' ? draft.address : null,
        tableNo: draft.tableNo,
        comment: draft.comment,
        cutlery: draft.cutlery,
        scheduleAt: pickTime ? draft.when : null,
      });
      void rememberAddress();
      clearCart();
      if (r.invoiceLink) {
        const st = await openInvoice(r.invoiceLink);
        if (st === 'paid') {
          haptic.notify('success');
          nav.reset('success', { id: r.order.id, paid: true });
        } else nav.reset('order', { id: r.order.id });
      } else {
        haptic.notify('success');
        nav.reset('success', { id: r.order.id });
      }
      void useApp.getState().loadMe();
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'network';
      toast(errorText(code, lang), 'error');
      if (code === 'closed') setPickTime(true);
      if (code === 'cart_changed') {
        await useApp.getState().loadBoot();
        nav.back();
      }
    } finally {
      setBusy(false);
    }
  };

  useMainButton({
    text: online ? `${t('Toʻlash', 'Оплатить')} · ${money(total, lang)}` : `${t('Buyurtma berish', 'Заказать')} · ${money(total, lang)}`,
    onClick: submit,
    loading: busy || (loading && !q),
    shine: true,
  });

  const slotDays = useMemo(() => {
    const m = new Map<string, Date[]>();
    for (const d of slots) {
      const k = dayLabel(d, lang);
      if (!m.has(k)) m.set(k, []);
      m.get(k)!.push(d);
    }
    return [...m.entries()];
  }, [slots, lang]);

  return (
    <div className="page">
      <PageHeader title={t('Rasmiylashtirish', 'Оформление')} subtitle={`${pieces(totals.count, lang)} · ${money(total, lang)}`} />
      <div className="pad">
        <TypeSwitch value={type} onChange={(v) => setDraft({ type: v })} />
      </div>

      {type === 'delivery' && (
        <Section title={t('Yetkazib berish manzili', 'Адрес доставки')}>
          <div className="form" data-err="address">
            {me && me.addresses.length > 0 && (
              <div className="chips-scroll">
                {me.addresses.map((a, i) => (
                  <Chip key={i} on={a.text === draft.address.text} onClick={() => setDraft({ address: { ...a } })}>
                    <MapPin size={14} /> {a.text || t('Joylashuv', 'Геолокация')}
                  </Chip>
                ))}
              </div>
            )}
            <Field error={errors.address}>
              <Input
                prefix={<MapPin size={17} />}
                placeholder={t('Koʻcha, uy raqami', 'Улица, номер дома')}
                value={draft.address.text}
                onChange={(e) => setAddr({ text: e.target.value })}
              />
            </Field>
            <div className="form-3">
              <Input placeholder={t('Podyezd', 'Подъезд')} inputMode="numeric" value={draft.address.entrance || ''} onChange={(e) => setAddr({ entrance: e.target.value })} />
              <Input placeholder={t('Qavat', 'Этаж')} inputMode="numeric" value={draft.address.floor || ''} onChange={(e) => setAddr({ floor: e.target.value })} />
              <Input placeholder={t('Xonadon', 'Кв.')} inputMode="numeric" value={draft.address.apartment || ''} onChange={(e) => setAddr({ apartment: e.target.value })} />
            </div>
            <Input placeholder={t('Moʻljal (masalan: maktab yonida)', 'Ориентир (например: рядом со школой)')} value={draft.address.landmark || ''} onChange={(e) => setAddr({ landmark: e.target.value })} />
            {draft.address.lat != null ? (
              <div className="loc-chip">
                <LocateFixed size={16} />
                <span>{t('Joylashuv biriktirildi', 'Геолокация прикреплена')}</span>
                <button
                  className="link"
                  onClick={() => openLink(`https://yandex.uz/maps/?pt=${draft.address.lon},${draft.address.lat}&z=17&l=map`)}
                >
                  {t('Xaritada', 'На карте')}
                </button>
                <button aria-label="×" onClick={() => setAddr({ lat: null, lon: null })}>
                  <X size={16} />
                </button>
              </div>
            ) : (
              <Btn
                variant="soft"
                block
                loading={locating}
                icon={<LocateFixed size={18} />}
                onClick={async () => {
                  setLocating(true);
                  const loc = await getLocation();
                  setLocating(false);
                  if (loc) {
                    setAddr({ lat: loc.lat, lon: loc.lon });
                    toast(t('Joylashuv qoʻshildi', 'Геолокация добавлена'), 'ok');
                  } else toast(t('Joylashuvni aniqlab boʻlmadi. Telegram sozlamalarida ruxsat bering.', 'Не удалось определить геолокацию. Разрешите доступ в настройках Telegram.'), 'error');
                }}
              >
                {t('Joylashuvimni yuborish', 'Отправить геолокацию')}
              </Btn>
            )}
          </div>
        </Section>
      )}

      {type === 'pickup' && (
        <Section title={t('Olib ketish manzili', 'Адрес самовывоза')}>
          <div className="pickup-card">
            <span className="row-icon tone-accent">
              <Store size={18} />
            </span>
            <div>
              <b>{s.name}</b>
              <div>{L(s.address, lang)}</div>
              <div className="muted">
                {t('Tayyor boʻladi', 'Будет готов через')} {s.pickup.eta} {t('daqiqada', 'мин')}
              </div>
            </div>
            {s.mapUrl && (
              <Btn size="sm" variant="soft" onClick={() => openLink(s.mapUrl)}>
                {t('Xarita', 'Карта')}
              </Btn>
            )}
          </div>
        </Section>
      )}

      {type === 'dinein' && (
        <Section title={t('Stol raqami', 'Номер стола')} footer={t('Stol raqami stol ustidagi belgida yozilgan', 'Номер указан на табличке на столе')}>
          <div className="form" data-err="table">
            <Field error={errors.table}>
              <Input
                className="input-xl"
                prefix={<UtensilsCrossed size={18} />}
                inputMode="numeric"
                placeholder="12"
                value={draft.tableNo}
                onChange={(e) => setDraft({ tableNo: e.target.value.slice(0, 8) })}
              />
            </Field>
          </div>
        </Section>
      )}

      <Section title={t('Qachonga?', 'Когда?')}>
        <div className="form" data-err="time">
          <div className="time-choice">
            <button
              className={cx('time-opt', !pickTime && 'is-on')}
              disabled={!openNow}
              onClick={() => {
                haptic.select();
                setPickTime(false);
                setDraft({ when: '' });
              }}
            >
              <Clock size={18} />
              <span>
                <b>{t('Imkon qadar tez', 'Как можно скорее')}</b>
                <small>{openNow ? `${s[type].eta} ${t('daqiqa', 'мин')}` : t('Hozir yopiqmiz', 'Сейчас закрыто')}</small>
              </span>
            </button>
            <button
              className={cx('time-opt', pickTime && 'is-on')}
              onClick={() => {
                haptic.select();
                setPickTime(true);
              }}
            >
              <Clock size={18} />
              <span>
                <b>{t('Vaqtini tanlash', 'Ко времени')}</b>
                <small>{draft.when ? `${dayLabel(draft.when, lang)}, ${hm(draft.when)}` : t('Oldindan buyurtma', 'Предзаказ')}</small>
              </span>
            </button>
          </div>
          {pickTime && (
            <div className="slots">
              {slotDays.map(([day, list]) => (
                <div key={day} className="slot-day">
                  <div className="slot-day-label">{day}</div>
                  <div className="chips-scroll">
                    {list.map((d) => (
                      <Chip key={d.toISOString()} on={draft.when === d.toISOString()} onClick={() => setDraft({ when: d.toISOString() })}>
                        {hm(d)}
                      </Chip>
                    ))}
                  </div>
                </div>
              ))}
              {errors.time && <div className="field-error">{errors.time}</div>}
            </div>
          )}
        </div>
      </Section>

      <Section title={t('Aloqa uchun', 'Контакты')}>
        <div className="form" data-err="phone">
          <Input prefix={<User size={17} />} placeholder={t('Ismingiz', 'Ваше имя')} value={draft.name} onChange={(e) => setDraft({ name: e.target.value })} />
          <Field error={errors.phone}>
            <Input
              prefix={
                <>
                  <Phone size={17} /> +998
                </>
              }
              inputMode="tel"
              placeholder="90 123 45 67"
              value={typePhone(draft.phone)}
              onChange={(e) => setDraft({ phone: typePhone(e.target.value) })}
            />
          </Field>
          {atLeast('6.9') && !normPhone(draft.phone) && (
            <Btn
              variant="soft"
              block
              icon={<Phone size={17} />}
              onClick={async () => {
                const p = await requestContact();
                if (p) setDraft({ phone: typePhone(p) });
              }}
            >
              {t('Telegramdagi raqamni yuborish', 'Отправить номер из Telegram')}
            </Btn>
          )}
        </div>
      </Section>

      <Section title={t('Toʻlov usuli', 'Способ оплаты')}>
        <div className="pay-list" data-err="pay">
          {pays.map((p) => (
            <button
              key={p.m}
              className={cx('pay-opt', draft.payment === p.m && 'is-on')}
              onClick={() => {
                haptic.select();
                setDraft({ payment: p.m });
              }}
            >
              <PayIcon m={p.m} />
              <span className="pay-text">
                <b>{p.m === 'cash' ? t('Naqd yoki karta', 'Наличные или карта') : p.m === 'click' ? 'Click' : 'Payme'}</b>
                <small>{p.sub}</small>
              </span>
              <Radio on={draft.payment === p.m} />
            </button>
          ))}
          {errors.pay && <div className="field-error">{errors.pay}</div>}
        </div>
      </Section>

      <Section title={t('Qoʻshimcha', 'Дополнительно')}>
        <div className="form">
          <TextArea
            placeholder={t('Izoh: masalan, domofon kodi yoki piyozsiz', 'Комментарий: например, код домофона или без лука')}
            value={draft.comment}
            maxLength={500}
            onChange={(e) => setDraft({ comment: e.target.value })}
          />
          <div className="inline-row">
            <span>
              <UtensilsCrossed size={17} /> {t('Vilka-qoshiq', 'Приборы')}
            </span>
            <Stepper size="sm" value={draft.cutlery} max={20} onChange={(v) => setDraft({ cutlery: v })} />
          </div>
        </div>
      </Section>

      <div className="card summary">
        <div className="sum-row">
          <span>{t('Taomlar', 'Блюда')}</span>
          <span>{money(q?.subtotal ?? totals.sum, lang)}</span>
        </div>
        {q && q.discount > 0 && (
          <div className="sum-row text-green">
            <span>{t('Chegirma', 'Скидка')}</span>
            <span>−{money(q.discount, lang)}</span>
          </div>
        )}
        {q && q.bonusUsed > 0 && (
          <div className="sum-row text-green">
            <span>{t('Bonus', 'Бонусы')}</span>
            <span>−{money(q.bonusUsed, lang)}</span>
          </div>
        )}
        {type === 'delivery' && q && (
          <div className="sum-row">
            <span>{t('Yetkazib berish', 'Доставка')}</span>
            <span>{q.deliveryFee > 0 ? money(q.deliveryFee, lang) : <span className="text-green">{t('Bepul', 'Бесплатно')}</span>}</span>
          </div>
        )}
        <div className="sum-row sum-total">
          <span>{t('Jami', 'Итого')}</span>
          <span>{money(total, lang)}</span>
        </div>
        {q && q.bonusEarn > 0 && (
          <div className="sum-earn">
            <Gem size={14} /> +{money(q.bonusEarn, lang)} {t('bonus olasiz', 'бонусов')}
          </div>
        )}
      </div>
      <p className="hint-center">
        {online
          ? t('Tugmani bosgach Telegramning xavfsiz toʻlov oynasi ochiladi.', 'После нажатия откроется защищённое окно оплаты Telegram.')
          : t('Buyurtmani kafe tasdiqlagach sizga Telegram orqali xabar keladi.', 'Когда кафе подтвердит заказ, вы получите сообщение в Telegram.')}
      </p>
      <div className="bottom-space" />
    </div>
  );
}

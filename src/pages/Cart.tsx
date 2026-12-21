import { Gem, Tag, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Dish, OrderType } from '../../api/_lib/types';
import { MiniDish } from '../components/DishCard';
import { DishImage } from '../components/DishImage';
import { Btn, Empty, IconBtn, Input, PageHeader, Segmented, Stepper, Switch, cx } from '../components/ui';
import { L, money, pieces } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { unitPrice, useCartTotals, useMenu } from '../lib/menu';
import { nav, useMainButton } from '../lib/nav';
import { useQuote } from '../lib/quote';
import { useApp } from '../lib/store';
import { confirmDialog, inTelegram, openLink } from '../lib/tg';

const SIDE_EMOJI = ['🥤', '🍰', '🧃', '☕', '🍹', '🍨', '🧁', '🍩', '🍮', '🥛', '🧋', '🍵', '🥗', '🍞'];

export const optionsLabel = (dish: Dish, opts: Record<string, string[]>, lang: 'uz' | 'ru') => {
  const names: string[] = [];
  for (const g of dish.options) {
    for (const id of opts[g.id] || []) {
      const o = g.options.find((x) => x.id === id);
      if (o) names.push(L(o.name, lang));
    }
  }
  return names.join(', ');
};

export const TypeSwitch = ({ value, onChange }: { value: OrderType; onChange: (t: OrderType) => void }) => {
  const t = useT();
  const s = useApp((st) => st.boot!.settings);
  const opts = (
    [
      { value: 'delivery', label: t('Yetkazib berish', 'Доставка'), on: s.delivery.enabled },
      { value: 'pickup', label: t('Olib ketish', 'Самовывоз'), on: s.pickup.enabled },
      { value: 'dinein', label: t('Zalda', 'В зале'), on: s.dinein.enabled },
    ] as { value: OrderType; label: string; on: boolean }[]
  ).filter((o) => o.on);
  if (opts.length < 2) return null;
  return <Segmented value={value} options={opts} onChange={onChange} className="type-switch" />;
};

export const useOrderType = () => {
  const s = useApp((st) => st.boot!.settings);
  const type = useApp((st) => st.draft.type);
  const enabled = (t: OrderType) => s[t].enabled;
  if (enabled(type)) return type;
  return (['delivery', 'pickup', 'dinein'] as OrderType[]).find(enabled) || 'delivery';
};

export default function Cart() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const cart = useApp((s) => s.cart);
  const draft = useApp((s) => s.draft);
  const me = useApp((s) => s.me);
  const boot = useApp((s) => s.boot!);
  const setQty = useApp((s) => s.setQty);
  const setDraft = useApp((s) => s.setDraft);
  const clearCart = useApp((s) => s.clearCart);
  const { byId } = useMenu();
  const totals = useCartTotals();
  const type = useOrderType();
  const s = boot.settings;
  const [promoInput, setPromoInput] = useState(draft.promo);
  const [promoOpen, setPromoOpen] = useState(Boolean(draft.promo));
  const authed = inTelegram() && Boolean(me);
  const { q, loading } = useQuote({ items: cart, type, promo: draft.promo, useBonus: draft.useBonus }, authed);

  const minOrder = s[type].minOrder;
  const subtotal = q?.subtotal ?? totals.sum;
  const unavailable = cart.filter((l) => {
    const d = byId.get(l.dishId);
    return !d || !d.available || !d.visible;
  });
  const deliveryFee = q ? q.deliveryFee : type === 'delivery' ? (s.delivery.freeFrom > 0 && subtotal >= s.delivery.freeFrom ? 0 : s.delivery.fee) : 0;
  const total = q?.total ?? subtotal + deliveryFee;
  const belowMin = subtotal < minOrder;

  const suggestions = useMemo(() => {
    const inCart = new Set(cart.map((l) => l.dishId));
    const sideCats = new Set(boot.categories.filter((c) => SIDE_EMOJI.includes(c.emoji)).map((c) => c.id));
    return boot.dishes
      .filter((d) => d.visible && d.available && !inCart.has(d.id) && d.categoryId !== null && sideCats.has(d.categoryId))
      .sort((a, b) => b.sold - a.sold || a.price - b.price)
      .slice(0, 10);
  }, [boot, cart]);

  useMainButton(
    cart.length === 0
      ? null
      : !authed
        ? {
            text: t('Telegram orqali buyurtma berish', 'Заказать через Telegram'),
            onClick: () => boot.bot && openLink(`https://t.me/${boot.bot}`),
            disabled: !boot.bot,
          }
        : unavailable.length
          ? { text: t('Mavjud boʻlmaganlarini olib tashlang', 'Уберите недоступные блюда'), disabled: true, onClick: () => undefined }
          : belowMin
            ? { text: `${t('Minimal buyurtma', 'Минимальный заказ')} — ${money(minOrder, lang)}`, disabled: true, onClick: () => undefined }
            : {
                text: `${t('Rasmiylashtirish', 'Оформить')} · ${money(total, lang)}`,
                loading: loading && !q,
                onClick: () => nav.push('checkout'),
              },
  );

  if (!cart.length)
    return (
      <div className="page">
        <PageHeader title={t('Savat', 'Корзина')} />
        <Empty
          emoji="🛒"
          title={t('Savat hozircha boʻsh', 'Корзина пока пуста')}
          text={t('Menyudan yoqqan taomlarni qoʻshing', 'Добавьте блюда из меню')}
          action={
            <Btn size="lg" onClick={() => nav.reset('home')}>
              {t('Menyuga oʻtish', 'Перейти в меню')}
            </Btn>
          }
        />
      </div>
    );

  const promoState = q?.promo;
  const promoMsg =
    promoState && !promoState.ok
      ? promoState.message === 'promo_min_order'
        ? t(`Bu promokod ${money(promoState.discount, lang)} dan ortiq buyurtmaga ishlaydi`, `Промокод действует от ${money(promoState.discount, lang)}`)
        : errorText(promoState.message, lang)
      : null;

  const progress =
    belowMin && minOrder > 0
      ? {
          text: t(`Minimal buyurtma ${money(minOrder, lang)}. Yana ${money(minOrder - subtotal, lang)}lik taom qoʻshing`, `Минимальный заказ ${money(minOrder, lang)}. Добавьте ещё на ${money(minOrder - subtotal, lang)}`),
          value: subtotal / minOrder,
          tone: 'amber',
        }
      : type === 'delivery' && s.delivery.fee > 0 && s.delivery.freeFrom > 0
        ? subtotal < s.delivery.freeFrom
          ? {
              text: t(`Yana ${money(s.delivery.freeFrom - subtotal, lang)} — va yetkazib berish bepul`, `Ещё ${money(s.delivery.freeFrom - subtotal, lang)} — и доставка бесплатно`),
              value: subtotal / s.delivery.freeFrom,
              tone: 'accent',
            }
          : { text: t('Yetkazib berish bepul 🎉', 'Доставка бесплатно 🎉'), value: 1, tone: 'green' }
        : null;

  return (
    <div className="page">
      <PageHeader
        title={t('Savat', 'Корзина')}
        subtitle={pieces(totals.count, lang)}
        right={
          <IconBtn
            label={t('Savatni tozalash', 'Очистить корзину')}
            onClick={async () => {
              if (await confirmDialog(t('Savatdagi barcha taomlar oʻchirilsinmi?', 'Удалить все блюда из корзины?'))) clearCart();
            }}
          >
            <Trash2 size={19} />
          </IconBtn>
        }
      />

      <div className="pad">
        <TypeSwitch value={type} onChange={(v) => setDraft({ type: v })} />
      </div>

      <div className="card cart-lines">
        {cart.map((l) => {
          const d = byId.get(l.dishId);
          if (!d) return null;
          const off = !d.available || !d.visible;
          const unit = unitPrice(d, l.options);
          const opt = optionsLabel(d, l.options, lang);
          return (
            <div key={l.key} className={cx('cline', off && 'is-off')}>
              <button className="cline-img" onClick={() => nav.sheet('dish', { id: d.id })}>
                <DishImage image={d.image} emoji={d.emoji} hue={d.hue} size="sm" />
              </button>
              <div className="cline-main">
                <div className="cline-name">{L(d.name, lang)}</div>
                {opt && <div className="cline-opts">{opt}</div>}
                <div className="cline-price">{off ? <span className="text-red">{t('Hozir mavjud emas', 'Сейчас нет в наличии')}</span> : money(unit * l.qty, lang)}</div>
              </div>
              {off ? (
                <IconBtn label="×" onClick={() => setQty(l.key, 0)}>
                  <X size={18} />
                </IconBtn>
              ) : (
                <Stepper size="sm" value={l.qty} onChange={(v) => setQty(l.key, v)} />
              )}
            </div>
          );
        })}
      </div>

      {progress && (
        <div className={cx('progress-card', `tone-${progress.tone}`)}>
          <span>{progress.text}</span>
          <span className="bar">
            <span style={{ width: `${Math.min(100, Math.round(progress.value * 100))}%` }} />
          </span>
        </div>
      )}

      {suggestions.length > 0 && (
        <section className="hits">
          <h2 className="sec-h">{t('Yana nimadir qoʻshasizmi?', 'Добавить что-нибудь ещё?')}</h2>
          <div className="hscroll">
            {suggestions.map((d) => (
              <MiniDish key={d.id} dish={d} />
            ))}
          </div>
        </section>
      )}

      {authed && (
        <div className="card">
          {promoOpen || draft.promo ? (
            <div className="promo-box">
              <div className="promo-row">
                <Input
                  prefix={<Tag size={17} />}
                  placeholder={t('Promokod', 'Промокод')}
                  value={promoInput}
                  autoCapitalize="characters"
                  onChange={(e) => setPromoInput(e.target.value.toUpperCase().replace(/\s/g, ''))}
                  onKeyDown={(e) => e.key === 'Enter' && setDraft({ promo: promoInput.trim() })}
                />
                {draft.promo && draft.promo === promoInput ? (
                  <Btn
                    variant="soft"
                    onClick={() => {
                      setDraft({ promo: '' });
                      setPromoInput('');
                    }}
                  >
                    {t('Bekor', 'Убрать')}
                  </Btn>
                ) : (
                  <Btn variant="soft" disabled={promoInput.trim().length < 3} onClick={() => setDraft({ promo: promoInput.trim() })}>
                    {t('Qoʻllash', 'Применить')}
                  </Btn>
                )}
              </div>
              {promoState?.ok && draft.promo && (
                <div className="promo-ok">
                  ✓ {t('Promokod qoʻllanildi', 'Промокод применён')}: −{money(promoState.discount, lang)}
                </div>
              )}
              {promoMsg && draft.promo && <div className="promo-err">{promoMsg}</div>}
            </div>
          ) : (
            <button className="row row-tap" onClick={() => setPromoOpen(true)}>
              <span className="row-icon tone-accent">
                <Tag size={18} />
              </span>
              <span className="row-main">
                <span className="row-title">{t('Promokodingiz bormi?', 'Есть промокод?')}</span>
              </span>
              <span className="row-value link">{t('Kiritish', 'Ввести')}</span>
            </button>
          )}
          {s.bonus.enabled && (me?.bonus || 0) > 0 && (
            <div className="row">
              <span className="row-icon tone-violet">
                <Gem size={18} />
              </span>
              <span className="row-main">
                <span className="row-title">{t('Bonus bilan toʻlash', 'Оплатить бонусами')}</span>
                <span className="row-sub">
                  {t('Mavjud', 'Доступно')}: {money(me!.bonus, lang)}
                  {draft.useBonus && q && q.bonusUsed > 0 ? ` · ${t('ishlatiladi', 'спишется')} ${money(q.bonusUsed, lang)}` : ''}
                </span>
              </span>
              <Switch on={draft.useBonus} onChange={(v) => setDraft({ useBonus: v })} label="bonus" />
            </div>
          )}
        </div>
      )}

      <div className="card summary">
        <div className="sum-row">
          <span>
            {t('Taomlar', 'Блюда')} · {pieces(totals.count, lang)}
          </span>
          <span>{money(subtotal, lang)}</span>
        </div>
        {q && q.discount > 0 && (
          <div className="sum-row text-green">
            <span>
              {t('Promokod', 'Промокод')} {q.promo?.code}
            </span>
            <span>−{money(q.discount, lang)}</span>
          </div>
        )}
        {q && q.bonusUsed > 0 && (
          <div className="sum-row text-green">
            <span>{t('Bonus', 'Бонусы')}</span>
            <span>−{money(q.bonusUsed, lang)}</span>
          </div>
        )}
        {type === 'delivery' && (
          <div className="sum-row">
            <span>{t('Yetkazib berish', 'Доставка')}</span>
            <span>{deliveryFee > 0 ? money(deliveryFee, lang) : <span className="text-green">{t('Bepul', 'Бесплатно')}</span>}</span>
          </div>
        )}
        <div className="sum-row sum-total">
          <span>{t('Jami', 'Итого')}</span>
          <span>{money(total, lang)}</span>
        </div>
        {q && q.bonusEarn > 0 && (
          <div className="sum-earn">
            <Gem size={14} /> {t(`Bu buyurtmadan +${money(q.bonusEarn, lang)} bonus olasiz`, `За этот заказ вы получите +${money(q.bonusEarn, lang)} бонусов`)}
          </div>
        )}
      </div>
      {!authed && (
        <p className="hint-center">
          {t('Buyurtma berish uchun ilovani Telegram ichida oching.', 'Чтобы оформить заказ, откройте приложение в Telegram.')}
        </p>
      )}
      <div className="bottom-space" />
    </div>
  );
}

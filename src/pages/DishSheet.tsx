import { useMemo, useState } from 'react';
import type { Dish, OptionGroup } from '../../api/_lib/types';
import { BadgeTags, FavButton } from '../components/DishCard';
import { DishImage } from '../components/DishImage';
import { SheetFrame } from '../components/Sheet';
import { Check, Pill, Radio, Stars, Stepper, cx } from '../components/ui';
import { useApi } from '../lib/api';
import { L, dayLabel, money } from '../lib/format';
import { useT } from '../lib/i18n';
import { unitPrice, useMenu } from '../lib/menu';
import { nav, useLayer, useMainButton, useNav, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { haptic } from '../lib/tg';

const defaults = (dish: Dish) => {
  const o: Record<string, string[]> = {};
  for (const g of dish.options) if (g.type === 'single' && g.required && g.options[0]) o[g.id] = [g.options[0].id];
  return o;
};

const Group = ({ g, value, onChange }: { g: OptionGroup; value: string[]; onChange: (v: string[]) => void }) => {
  const lang = useApp((s) => s.lang);
  const t = useT();
  const limit = g.type === 'single' ? 1 : g.max || g.options.length;
  return (
    <div className="opt-group">
      <div className="opt-head">
        <b>{L(g.name, lang)}</b>
        {g.required ? (
          <Pill tone="accent">{t('Majburiy', 'Обязательно')}</Pill>
        ) : g.type === 'multi' && g.max ? (
          <Pill>{t(`${g.max} tagacha`, `до ${g.max}`)}</Pill>
        ) : (
          <Pill>{t('Ixtiyoriy', 'По желанию')}</Pill>
        )}
      </div>
      {g.options.map((o) => {
        const on = value.includes(o.id);
        return (
          <button
            key={o.id}
            className={cx('opt', on && 'is-on')}
            onClick={() => {
              haptic.select();
              if (g.type === 'single') onChange(on && !g.required ? [] : [o.id]);
              else if (on) onChange(value.filter((x) => x !== o.id));
              else if (value.length < limit) onChange([...value, o.id]);
              else toast(t(`Koʻpi bilan ${limit} ta tanlash mumkin`, `Можно выбрать не больше ${limit}`));
            }}
          >
            {g.type === 'single' ? <Radio on={on} /> : <Check on={on} />}
            <span className="opt-name">{L(o.name, lang)}</span>
            {o.price > 0 && <span className="opt-price">+{money(o.price, lang)}</span>}
          </button>
        );
      })}
    </div>
  );
};

type ReviewLite = { id: number; userName: string; rating: number; text: string; createdAt: string };

export default function DishSheet({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const add = useApp((s) => s.add);
  const { byId } = useMenu();
  const { id: layerId } = useLayer();
  const dish = byId.get(Number(params.id));
  const [opts, setOpts] = useState<Record<string, string[]>>(() => (dish ? defaults(dish) : {}));
  const [qty, setQty] = useState(1);
  const reviews = useApi<{ reviews: ReviewLite[] }>(dish && dish.ratingCount > 0 ? `/api/dishes/${dish.id}/reviews` : null);
  const unit = useMemo(() => (dish ? unitPrice(dish, opts) : 0), [dish, opts]);

  useMainButton(
    dish
      ? dish.available
        ? {
            text: `${t('Savatga qoʻshish', 'В корзину')} · ${money(unit * qty, lang)}`,
            shine: false,
            onClick: () => {
              add({ dishId: dish.id, qty, options: opts });
              toast(t('Savatga qoʻshildi', 'Добавлено в корзину'), 'ok');
              useNav.getState().close(layerId);
            },
          }
        : { text: t('Hozir mavjud emas', 'Сейчас нет в наличии'), disabled: true, onClick: () => undefined }
      : null,
  );

  if (!dish)
    return (
      <SheetFrame>
        <div className="empty">
          <div className="empty-emoji">🍽️</div>
          <div className="empty-title">{t('Taom topilmadi', 'Блюдо не найдено')}</div>
        </div>
      </SheetFrame>
    );

  const desc = L(dish.description, lang);
  return (
    <SheetFrame hero className="dish-sheet">
      <div className="dish-hero">
        <DishImage image={dish.image} emoji={dish.emoji} hue={dish.hue} size="xl" />
        <BadgeTags dish={dish} />
        <FavButton id={dish.id} className="fav-lg" />
      </div>
      <div className="dish-body">
        <h2 className="dish-title">{L(dish.name, lang)}</h2>
        <div className="dish-meta">
          <span className="dish-price">
            {money(dish.price, lang)}
            {dish.oldPrice && <s>{money(dish.oldPrice, lang)}</s>}
          </span>
          {dish.weight && <span className="dot-sep">{dish.weight}</span>}
          {dish.ratingCount > 0 && (
            <span className="dot-sep dish-rating">
              ★ {dish.rating.toFixed(1)} <small>({dish.ratingCount})</small>
            </span>
          )}
        </div>
        {desc && <p className="dish-desc">{desc}</p>}

        {dish.options.map((g) => (
          <Group key={g.id} g={g} value={opts[g.id] || []} onChange={(v) => setOpts((o) => ({ ...o, [g.id]: v }))} />
        ))}

        {dish.available && (
          <div className="dish-qty">
            <span>{t('Soni', 'Количество')}</span>
            <Stepper size="lg" min={1} value={qty} onChange={setQty} />
          </div>
        )}

        {reviews.data && reviews.data.reviews.length > 0 && (
          <div className="dish-reviews">
            <h3>
              {t('Sharhlar', 'Отзывы')} <span className="sec-count">{dish.ratingCount}</span>
            </h3>
            {reviews.data.reviews.slice(0, 6).map((r) => (
              <div key={r.id} className="review">
                <div className="review-head">
                  <b>{r.userName}</b>
                  <Stars value={r.rating} size={13} />
                  <span className="review-date">{dayLabel(r.createdAt, lang)}</span>
                </div>
                {r.text && <p>{r.text}</p>}
              </div>
            ))}
          </div>
        )}
        <button className="dish-close-link" onClick={() => nav.closeSheets()}>
          {t('Menyuga qaytish', 'Вернуться в меню')}
        </button>
      </div>
    </SheetFrame>
  );
}

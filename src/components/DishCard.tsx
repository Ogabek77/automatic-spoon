import { Heart, Plus } from 'lucide-react';
import { memo } from 'react';
import type { Dish } from '../../api/_lib/types';
import { L, money } from '../lib/format';
import { useT } from '../lib/i18n';
import { lineKey, useApp } from '../lib/store';
import { nav } from '../lib/nav';
import { useDishQty } from '../lib/menu';
import { DishImage } from './DishImage';
import { cx, Stepper } from './ui';

export const BadgeTags = ({ dish }: { dish: Dish }) => {
  const t = useT();
  const discount = dish.oldPrice && dish.oldPrice > dish.price ? Math.floor((1 - dish.price / dish.oldPrice) * 100) : 0;
  const tags: { cls: string; text: string }[] = [];
  if (discount) tags.push({ cls: 'tag-sale', text: `−${discount}%` });
  if (dish.badges.includes('hit')) tags.push({ cls: 'tag-hit', text: t('🔥 Xit', '🔥 Хит') });
  if (dish.badges.includes('new')) tags.push({ cls: 'tag-new', text: t('Yangi', 'Новинка') });
  if (dish.badges.includes('spicy')) tags.push({ cls: 'tag-plain', text: '🌶️' });
  if (dish.badges.includes('veg')) tags.push({ cls: 'tag-plain', text: '🌿' });
  if (!tags.length) return null;
  return (
    <span className="tags">
      {tags.slice(0, 3).map((x) => (
        <span key={x.text} className={cx('tag', x.cls)}>
          {x.text}
        </span>
      ))}
    </span>
  );
};

export const FavButton = ({ id, className }: { id: number; className?: string }) => {
  const on = useApp((s) => s.favs.includes(id));
  const toggle = useApp((s) => s.toggleFav);
  return (
    <button
      className={cx('fav', on && 'is-on', className)}
      aria-label="♥️"
      onClick={(e) => {
        e.stopPropagation();
        toggle(id);
      }}
    >
      <Heart size={17} strokeWidth={2.4} fill={on ? 'currentColor' : 'none'} />
    </button>
  );
};

/** Add / quantity control for a dish. Dishes with options open the dish sheet instead. */
export const AddControl = ({ dish, size = 'md' }: { dish: Dish; size?: 'sm' | 'md' }) => {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const qty = useDishQty(dish.id);
  const add = useApp((s) => s.add);
  const setQty = useApp((s) => s.setQty);
  const hasOptions = dish.options.length > 0;

  if (!dish.available)
    return (
      <button className={cx('add', `add-${size}`, 'is-off')} disabled>
        {t('Tugagan', 'Нет в наличии')}
      </button>
    );

  if (qty > 0 && !hasOptions) {
    const key = lineKey(dish.id, {});
    return <Stepper size={size === 'sm' ? 'sm' : 'md'} className="add-stepper" value={qty} onChange={(v) => setQty(key, v)} />;
  }

  return (
    <button
      className={cx('add', `add-${size}`, qty > 0 && 'is-in')}
      onClick={(e) => {
        e.stopPropagation();
        if (hasOptions) nav.sheet('dish', { id: dish.id });
        else add({ dishId: dish.id, qty: 1, options: {} });
      }}
    >
      {qty > 0 ? (
        <span className="add-qty">{qty}</span>
      ) : (
        <Plus size={size === 'sm' ? 16 : 18} strokeWidth={2.6} />
      )}
      <span>{money(dish.price, lang)}</span>
    </button>
  );
};

export const DishCard = memo(({ dish }: { dish: Dish }) => {
  const lang = useApp((s) => s.lang);
  return (
    <article className={cx('dcard', !dish.available && 'is-off')} onClick={() => nav.sheet('dish', { id: dish.id })}>
      <div className="dcard-media">
        <DishImage image={dish.image} emoji={dish.emoji} hue={dish.hue} />
        <BadgeTags dish={dish} />
        <FavButton id={dish.id} />
      </div>
      <div className="dcard-body">
        <div className="dcard-name">{L(dish.name, lang)}</div>
        <div className="dcard-meta">
          {dish.oldPrice ? <s>{money(dish.oldPrice, lang)}</s> : null}
          {dish.weight && <span>{dish.weight}</span>}
          {dish.ratingCount > 0 && <span className="dcard-rating">★ {dish.rating.toFixed(1)}</span>}
        </div>
        <AddControl dish={dish} />
      </div>
    </article>
  );
});

/** Compact horizontal card used in carousels (hits, cart suggestions). */
export const MiniDish = memo(({ dish }: { dish: Dish }) => {
  const lang = useApp((s) => s.lang);
  return (
    <article className={cx('mdish', !dish.available && 'is-off')} onClick={() => nav.sheet('dish', { id: dish.id })}>
      <div className="mdish-media">
        <DishImage image={dish.image} emoji={dish.emoji} hue={dish.hue} size="sm" />
      </div>
      <div className="mdish-name">{L(dish.name, lang)}</div>
      <AddControl dish={dish} size="sm" />
    </article>
  );
});

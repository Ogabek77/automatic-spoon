import { Search as SearchIcon, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AddControl } from '../components/DishCard';
import { DishImage } from '../components/DishImage';
import { Chip, Empty } from '../components/ui';
import { L } from '../lib/format';
import { useT } from '../lib/i18n';
import { useMenu } from '../lib/menu';
import { nav, useMainButton } from '../lib/nav';
import { useApp } from '../lib/store';
import { money } from '../lib/format';
import { useCartTotals } from '../lib/menu';

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[ʻʼ'`‘’]/g, '')
    .replace(/ё/g, 'е')
    .trim();

export default function Search() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { boot, categories } = useMenu();
  const totals = useCartTotals();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<number | null>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const tm = window.setTimeout(() => input.current?.focus(), 320);
    return () => window.clearTimeout(tm);
  }, []);

  useMainButton(totals.count > 0 ? { text: `${t('Savat', 'Корзина')} · ${money(totals.sum, lang)}`, onClick: () => nav.push('cart') } : null);

  const results = useMemo(() => {
    const words = norm(q).split(/\s+/).filter(Boolean);
    return (boot?.dishes || [])
      .filter((d) => d.visible && (cat === null || d.categoryId === cat))
      .filter((d) => {
        if (!words.length) return cat !== null;
        const hay = norm(`${d.name.uz} ${d.name.ru || ''} ${d.description.uz} ${d.description.ru || ''}`);
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => Number(b.available) - Number(a.available) || b.sold - a.sold);
  }, [boot, q, cat]);

  const popular = useMemo(
    () => (boot?.dishes || []).filter((d) => d.visible && d.available).sort((a, b) => b.sold - a.sold || b.rating - a.rating).slice(0, 8),
    [boot],
  );
  const list = q || cat !== null ? results : popular;

  return (
    <div className="page">
      <div className="search-bar">
        <span className="input">
          <span className="input-affix">
            <SearchIcon size={18} />
          </span>
          <input ref={input} type="search" enterKeyHint="search" placeholder={t('Taom qidirish…', 'Поиск блюд…')} value={q} onChange={(e) => setQ(e.target.value)} />
          {q && (
            <button className="input-affix" onClick={() => setQ('')} aria-label="×">
              <X size={18} />
            </button>
          )}
        </span>
      </div>
      <div className="chips-scroll pad-x">
        <Chip on={cat === null} onClick={() => setCat(null)}>
          {t('Hammasi', 'Все')}
        </Chip>
        {categories.map((c) => (
          <Chip key={c.id} on={cat === c.id} onClick={() => setCat(cat === c.id ? null : c.id)}>
            {c.emoji} {L(c.name, lang)}
          </Chip>
        ))}
      </div>
      {!q && cat === null && <h2 className="list-h">{t('Koʻp buyurtma qilinadi', 'Часто заказывают')}</h2>}
      {list.length === 0 ? (
        <Empty emoji="🔎" title={t('Hech narsa topilmadi', 'Ничего не найдено')} text={t('Boshqa soʻz bilan qidirib koʻring', 'Попробуйте другой запрос')} />
      ) : (
        <div className="card list-card">
          {list.map((d) => (
            <div key={d.id} className="srow" onClick={() => nav.sheet('dish', { id: d.id })}>
              <DishImage image={d.image} emoji={d.emoji} hue={d.hue} size="sm" />
              <div className="srow-main">
                <div className="srow-name">{L(d.name, lang)}</div>
                <div className="srow-desc">{L(d.description, lang)}</div>
              </div>
              <AddControl dish={d} size="sm" />
            </div>
          ))}
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

import { ChevronRight, Clock, Gem, MapPin, Search, Truck } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Banner, OrderSummary } from '../../api/_lib/types';
import { DishCard, MiniDish } from '../components/DishCard';
import { DishImage } from '../components/DishImage';
import { Avatar, cx } from '../components/ui';
import { imgUrl } from '../lib/api';
import { L, money, statusText } from '../lib/format';
import { useT } from '../lib/i18n';
import { openStatus, useCartTotals, useMenu } from '../lib/menu';
import { nav, useMainButton } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { haptic, tgUser } from '../lib/tg';
import { useScroller } from '../Stack';

const FLOW = ['new', 'accepted', 'cooking', 'delivering', 'done'];
const flowPos = (o: OrderSummary) => {
  const flow = o.type === 'delivery' ? FLOW : ['new', 'accepted', 'cooking', 'ready', 'done'];
  if (o.status === 'pending_payment') return 0.06;
  return Math.max(0.12, (flow.indexOf(o.status) + 0.5) / flow.length);
};

const ActiveOrder = ({ o }: { o: OrderSummary }) => {
  const lang = useApp((s) => s.lang);
  const t = useT();
  const icon = { pending_payment: '💳', new: '🧾', accepted: '✅', cooking: '👨‍🍳', delivering: '🛵', ready: '🛎️', done: '🎉', cancelled: '✖️' }[o.status];
  return (
    <button className="active-order" onClick={() => nav.push('order', { id: o.id })}>
      <span className="active-order-icon">{icon}</span>
      <span className="active-order-main">
        <span className="active-order-title">
          {t('Buyurtma', 'Заказ')} #{o.id} · {statusText(o.status, lang, o.type)}
        </span>
        <span className="active-order-bar">
          <span style={{ width: `${flowPos(o) * 100}%` }} />
        </span>
      </span>
      <ChevronRight size={18} className="row-chev" />
    </button>
  );
};

const Banners = ({ items, onOpen }: { items: Banner[]; onOpen: (b: Banner) => void }) => {
  const lang = useApp((s) => s.lang);
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  const touched = useRef(0);

  useEffect(() => {
    const el = ref.current;
    if (!el || items.length < 2) return;
    const t = window.setInterval(() => {
      if (Date.now() - touched.current < 6000 || document.visibilityState !== 'visible') return;
      const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 12 : el.clientWidth;
      const next = (Math.round(el.scrollLeft / w) + 1) % items.length;
      el.scrollTo({ left: next * w, behavior: 'smooth' });
    }, 4500);
    return () => window.clearInterval(t);
  }, [items.length]);

  return (
    <div className="banners-wrap">
      <div
        className="banners"
        ref={ref}
        onPointerDown={() => (touched.current = Date.now())}
        onScroll={(e) => {
          const el = e.currentTarget;
          const w = el.firstElementChild ? (el.firstElementChild as HTMLElement).offsetWidth + 12 : el.clientWidth;
          setIdx(Math.round(el.scrollLeft / w));
        }}
      >
        {items.map((b) => (
          <button
            key={b.id}
            className={cx('banner', b.image && 'has-img')}
            style={{ ['--h' as string]: b.hue, backgroundImage: b.image ? `url(${imgUrl(b.image)})` : undefined }}
            onClick={() => onOpen(b)}
          >
            <span className="banner-text">
              <span className="banner-title">{L(b.title, lang)}</span>
              {L(b.subtitle, lang) && <span className="banner-sub">{L(b.subtitle, lang)}</span>}
            </span>
            {!b.image && <span className="banner-emoji">{b.emoji}</span>}
          </button>
        ))}
      </div>
      {items.length > 1 && (
        <div className="dots">
          {items.map((b, i) => (
            <span key={b.id} className={cx(i === idx && 'is-on')} />
          ))}
        </div>
      )}
    </div>
  );
};

export default function Home() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const me = useApp((s) => s.me);
  const setDraft = useApp((s) => s.setDraft);
  const { boot, sections, byId } = useMenu();
  const totals = useCartTotals();
  const scroller = useScroller();
  const [active, setActive] = useState<number>(sections[0]?.cat.id ?? 0);
  const lock = useRef(0);
  const chipsRef = useRef<HTMLDivElement>(null);
  const s = boot!.settings;
  const status = openStatus(s, lang);
  const user = tgUser();

  useMainButton(
    totals.count > 0
      ? {
          text: `${t('Savat', 'Корзина')} · ${money(totals.sum, lang)}`,
          onClick: () => nav.push('cart'),
        }
      : null,
  );

  const hits = useMemo(
    () =>
      (boot?.dishes || [])
        .filter((d) => d.visible && d.available && d.badges.includes('hit'))
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 10),
    [boot],
  );

  // scroll-spy for the category bar
  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        if (Date.now() < lock.current) return;
        const y = el.scrollTop + 120;
        let cur = sections[0]?.cat.id ?? 0;
        for (const sec of sections) {
          const node = document.getElementById(`cat-${sec.cat.id}`);
          if (node && node.offsetTop <= y) cur = sec.cat.id;
        }
        setActive(cur);
      });
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      el.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, [scroller, sections]);

  // keep the active chip in view
  useEffect(() => {
    const bar = chipsRef.current;
    const chip = bar?.querySelector<HTMLElement>(`[data-cat="${active}"]`);
    if (bar && chip) bar.scrollTo({ left: chip.offsetLeft - bar.clientWidth / 2 + chip.offsetWidth / 2, behavior: 'smooth' });
  }, [active]);

  const goCat = useCallback(
    (id: number) => {
      const el = scroller.current;
      const node = document.getElementById(`cat-${id}`);
      if (!el || !node) return;
      haptic.select();
      setActive(id);
      lock.current = Date.now() + 700;
      el.scrollTo({ top: node.offsetTop - 56, behavior: 'smooth' });
    },
    [scroller],
  );

  const openBanner = (b: Banner) => {
    haptic.impact('light');
    if (b.linkType === 'category') goCat(Number(b.linkValue));
    else if (b.linkType === 'dish' && byId.has(Number(b.linkValue))) nav.sheet('dish', { id: Number(b.linkValue) });
    else if (b.linkType === 'promo' && b.linkValue) {
      setDraft({ promo: b.linkValue.toUpperCase() });
      toast(t(`Promokod ${b.linkValue} savatda qoʻllanadi`, `Промокод ${b.linkValue} применится в корзине`), 'ok');
    }
  };

  const banners = (boot?.banners || []).filter((b) => b.active);
  const logo = s.logo ? imgUrl(s.logo) : '';

  return (
    <div className="home">
      <header className="home-head">
        <button className="brand" onClick={() => nav.push('about')}>
          <span className="brand-logo">{logo ? <img src={logo} alt="" /> : s.name.slice(0, 1)}</span>
          <span className="brand-text">
            <span className="brand-name">{s.name}</span>
            <span className={cx('brand-status', status.open ? 'is-open' : 'is-closed')}>
              <i />
              {status.text}
            </span>
          </span>
        </button>
        <button className="home-avatar" onClick={() => nav.push('profile')} aria-label={t('Profil', 'Профиль')}>
          <Avatar src={me?.photoUrl || user?.photo_url} name={me?.firstName || user?.first_name || s.name} size={40} />
          {me && me.bonus > 0 && <span className="home-avatar-badge">{money(me.bonus, lang).replace(/\s?(soʻm|сум)$/, '')}</span>}
        </button>
      </header>

      {me?.activeOrders.slice(0, 2).map((o) => <ActiveOrder key={o.id} o={o} />)}

      {!status.open && (
        <div className={cx('notice', s.ordersPaused ? 'notice-red' : 'notice-amber')}>
          <Clock size={18} />
          <span>
            {s.ordersPaused
              ? t('Hozir buyurtmalar qabul qilinmayapti. Birozdan soʻng urinib koʻring.', 'Сейчас заказы не принимаются. Попробуйте чуть позже.')
              : t(
                  `Hozir yopiqmiz. Oldindan buyurtma bering — ${s.hours.open} da tayyorlaymiz.`,
                  `Сейчас мы закрыты. Оформите предзаказ — приготовим к ${s.hours.open}.`,
                )}
          </span>
        </div>
      )}

      <div className="info-strip">
        {s.delivery.enabled && (
          <span className="info-chip">
            <Truck size={15} />
            {s.delivery.eta} {t('daq', 'мин')}
          </span>
        )}
        {s.delivery.enabled && (
          <span className="info-chip">
            <MapPin size={15} />
            {s.delivery.fee > 0
              ? s.delivery.freeFrom > 0
                ? t(`${money(s.delivery.freeFrom, lang)} dan bepul`, `Бесплатно от ${money(s.delivery.freeFrom, lang)}`)
                : money(s.delivery.fee, lang)
              : t('Bepul yetkazish', 'Бесплатная доставка')}
          </span>
        )}
        {s.bonus.enabled && s.bonus.percent > 0 && (
          <span className="info-chip info-chip-accent" onClick={() => nav.push('bonus')}>
            <Gem size={15} />
            {s.bonus.percent}% {t('keshbek', 'кешбэк')}
          </span>
        )}
      </div>

      {banners.length > 0 && <Banners items={banners} onOpen={openBanner} />}

      <div className="catbar">
        <button className="catbar-search" onClick={() => nav.push('search')} aria-label={t('Qidirish', 'Поиск')}>
          <Search size={19} strokeWidth={2.4} />
        </button>
        <div className="catbar-chips" ref={chipsRef}>
          {sections.map(({ cat }) => (
            <button key={cat.id} data-cat={cat.id} className={cx('catchip', active === cat.id && 'is-on')} onClick={() => goCat(cat.id)}>
              <span>{cat.emoji}</span>
              {L(cat.name, lang)}
            </button>
          ))}
        </div>
      </div>

      {hits.length > 2 && (
        <section className="hits">
          <h2 className="sec-h">
            {t('Eng mazalilari', 'Самое вкусное')} <span>🔥</span>
          </h2>
          <div className="hscroll">
            {hits.map((d) => (
              <MiniDish key={d.id} dish={d} />
            ))}
          </div>
        </section>
      )}

      {sections.map(({ cat, dishes }) => (
        <section key={cat.id} id={`cat-${cat.id}`} className="menu-sec">
          <h2 className="sec-h">
            {L(cat.name, lang)} <span className="sec-count">{dishes.length}</span>
          </h2>
          <div className="grid">
            {dishes.map((d) => (
              <DishCard key={d.id} dish={d} />
            ))}
          </div>
        </section>
      ))}

      <footer className="home-foot" onClick={() => nav.push('about')}>
        <div className="home-foot-logo">
          <DishImage image={null} emoji="🍽️" hue={28} size="xs" />
        </div>
        <div>
          <b>{s.name}</b>
          <div>{L(s.address, lang)}</div>
          <div>
            {s.hours.open === s.hours.close ? t('Kecha-kunduz', 'Круглосуточно') : `${t('Har kuni', 'Ежедневно')} ${s.hours.open}–${s.hours.close}`}
          </div>
        </div>
        <ChevronRight size={18} className="row-chev" />
      </footer>
    </div>
  );
}

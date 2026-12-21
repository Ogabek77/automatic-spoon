import { Camera, Clock, Gem, Globe, Heart, Info, MapPin, Phone, Receipt, Send, Settings2, ShieldCheck, Trash2, Truck, Wallet } from 'lucide-react';
import type { Address } from '../../api/_lib/types';
import { DishCard } from '../components/DishCard';
import { Avatar, Btn, Empty, IconBtn, PageHeader, Row, Section, Segmented, Skeleton, cx } from '../components/ui';
import { imgUrl, patch, useApi } from '../lib/api';
import { L, dateTime, money, prettyPhone } from '../lib/format';
import { useT } from '../lib/i18n';
import { openStatus, useMenu } from '../lib/menu';
import { nav, useMainButton } from '../lib/nav';
import { useApp } from '../lib/store';
import { callPhone, confirmDialog, inTelegram, openLink, tgUser } from '../lib/tg';

const DAYS: [string, string][] = [
  ['Du', 'Пн'],
  ['Se', 'Вт'],
  ['Ch', 'Ср'],
  ['Pa', 'Чт'],
  ['Ju', 'Пт'],
  ['Sh', 'Сб'],
  ['Ya', 'Вс'],
];

export function Profile() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const me = useApp((s) => s.me);
  const favs = useApp((s) => s.favs);
  const setLang = useApp((s) => s.setLang);
  const boot = useApp((s) => s.boot!);
  const s = boot.settings;
  const u = tgUser();
  const name = me ? [me.firstName, me.lastName].filter(Boolean).join(' ') : u?.first_name || t('Mehmon', 'Гость');
  useMainButton(null);

  return (
    <div className="page">
      <div className="profile-head">
        <Avatar src={me?.photoUrl || u?.photo_url} name={name} size={76} />
        <h1>{name}</h1>
        <div className="muted">{[me?.username && `@${me.username}`, me?.phone && prettyPhone(me.phone)].filter(Boolean).join(' · ') || (inTelegram() ? '' : t('Telegram orqali kiring', 'Войдите через Telegram'))}</div>
      </div>

      {s.bonus.enabled && (
        <button className="bonus-card" onClick={() => nav.push('bonus')}>
          <span className="bonus-card-label">
            <Gem size={16} /> {t('Bonus hisobi', 'Бонусный счёт')}
          </span>
          <span className="bonus-card-value">{money(me?.bonus || 0, lang)}</span>
          <span className="bonus-card-hint">{t(`Har buyurtmadan ${s.bonus.percent}% qaytadi`, `${s.bonus.percent}% возвращается с каждого заказа`)}</span>
          <span className="bonus-card-orb" aria-hidden>
            💎
          </span>
        </button>
      )}

      <Section>
        <Row icon={<Receipt size={18} />} iconBg="#FF8A00" title={t('Buyurtmalarim', 'Мои заказы')} value={me?.ordersCount ? String(me.ordersCount) : undefined} chevron onClick={() => nav.push('orders')} />
        <Row icon={<Heart size={18} />} iconBg="#FF3B5C" title={t('Sevimlilar', 'Избранное')} value={favs.length ? String(favs.length) : undefined} chevron onClick={() => nav.push('favorites')} />
        <Row icon={<MapPin size={18} />} iconBg="#34C759" title={t('Manzillarim', 'Мои адреса')} value={me?.addresses.length ? String(me.addresses.length) : undefined} chevron onClick={() => nav.push('addresses')} />
        <Row icon={<Wallet size={18} />} iconBg="#AF52DE" title={t('Bonuslar tarixi', 'История бонусов')} chevron onClick={() => nav.push('bonus')} />
      </Section>

      <Section>
        <Row
          icon={<Globe size={18} />}
          iconBg="#007AFF"
          title={t('Til', 'Язык')}
          right={
            <Segmented
              className="seg-sm"
              value={lang}
              options={[
                { value: 'uz', label: 'Oʻzbekcha' },
                { value: 'ru', label: 'Русский' },
              ]}
              onChange={(v) => setLang(v)}
            />
          }
        />
        <Row icon={<Info size={18} />} iconBg="#5AC8FA" title={t('Biz haqimizda', 'О нас')} chevron onClick={() => nav.push('about')} />
        {s.phone && <Row icon={<Phone size={18} />} iconBg="#30B0C7" title={t('Qoʻngʻiroq qilish', 'Позвонить')} value={prettyPhone(s.phone)} onClick={() => callPhone(s.phone)} />}
      </Section>

      {me?.isAdmin && (
        <Section>
          <Row icon={<Settings2 size={18} />} iconBg="#1C1C1E" title={t('Admin panel', 'Админ-панель')} subtitle={t('Buyurtmalar, menyu, statistika', 'Заказы, меню, статистика')} chevron onClick={() => nav.push('admin')} />
        </Section>
      )}

      <p className="foot-note">
        {s.name} · Telegram Mini App
        {me && <span> · ID {me.id}</span>}
      </p>
    </div>
  );
}

const REASONS: Record<string, [string, string]> = {
  cashback: ['Keshbek', 'Кешбэк'],
  spend: ['Toʻlovda ishlatildi', 'Оплата бонусами'],
  refund: ['Qaytarildi', 'Возврат'],
  welcome: ['Xush kelibsiz bonusi', 'Приветственный бонус'],
};

export function Bonus() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const s = useApp((st) => st.boot!.settings);
  const { data, loading } = useApi<{ balance: number; log: { id: number; amount: number; reason: string; orderId: number | null; at: string }[] }>(inTelegram() ? '/api/bonus' : null);
  useMainButton(null);
  return (
    <div className="page">
      <PageHeader title={t('Bonuslar', 'Бонусы')} />
      <div className="bonus-card bonus-card-big">
        <span className="bonus-card-label">
          <Gem size={16} /> {t('Balans', 'Баланс')}
        </span>
        <span className="bonus-card-value">{money(data?.balance || 0, lang)}</span>
        <span className="bonus-card-hint">1 {t('bonus', 'бонус')} = 1 {lang === 'ru' ? 'сум' : 'soʻm'}</span>
        <span className="bonus-card-orb" aria-hidden>
          💎
        </span>
      </div>
      <Section title={t('Qanday ishlaydi?', 'Как это работает?')}>
        <div className="how">
          <div>
            <span>1</span>
            <p>{t('Ilova orqali buyurtma bering', 'Делайте заказы в приложении')}</p>
          </div>
          <div>
            <span>2</span>
            <p>{t(`Buyurtma summasining ${s.bonus.percent}% bonus boʻlib qaytadi`, `${s.bonus.percent}% от суммы вернётся бонусами`)}</p>
          </div>
          <div>
            <span>3</span>
            <p>{t(`Keyingi buyurtmaning ${s.bonus.maxSpendPercent}% gachasini bonus bilan toʻlang`, `Оплачивайте бонусами до ${s.bonus.maxSpendPercent}% следующего заказа`)}</p>
          </div>
        </div>
      </Section>
      <Section title={t('Tarix', 'История')}>
        {loading && !data ? (
          <div className="pad-lg">
            <Skeleton h={16} w="70%" />
          </div>
        ) : !data?.log.length ? (
          <div className="pad-lg muted">{t('Hozircha bonus harakatlari yoʻq', 'Пока нет операций с бонусами')}</div>
        ) : (
          data.log.map((l) => (
            <Row
              key={l.id}
              title={(lang === 'ru' ? REASONS[l.reason]?.[1] : REASONS[l.reason]?.[0]) || (l.reason.startsWith('admin') ? t('Kafe tomonidan', 'От кафе') : l.reason)}
              subtitle={`${dateTime(l.at, lang)}${l.orderId ? ` · #${l.orderId}` : ''}`}
              value={<b className={l.amount > 0 ? 'text-green' : ''}>{`${l.amount > 0 ? '+' : '−'}${money(Math.abs(l.amount), lang)}`}</b>}
            />
          ))
        )}
      </Section>
      <div className="bottom-space" />
    </div>
  );
}

export function Favorites() {
  const t = useT();
  const favs = useApp((s) => s.favs);
  const { byId } = useMenu();
  const list = favs.map((id) => byId.get(id)).filter((d): d is NonNullable<typeof d> => Boolean(d && d.visible));
  useMainButton(null);
  return (
    <div className="page">
      <PageHeader title={t('Sevimlilar', 'Избранное')} />
      {list.length ? (
        <div className="grid pad">
          {list.map((d) => (
            <DishCard key={d.id} dish={d} />
          ))}
        </div>
      ) : (
        <Empty emoji="🤍" title={t('Sevimlilar roʻyxati boʻsh', 'В избранном пусто')} text={t('Taom kartochkasidagi ♥ belgisini bosing', 'Нажмите ♥ на карточке блюда')} action={<Btn onClick={() => nav.reset('home')}>{t('Menyuga oʻtish', 'Перейти в меню')}</Btn>} />
      )}
    </div>
  );
}

export function Addresses() {
  const t = useT();
  const me = useApp((s) => s.me);
  const setMe = useApp((s) => s.setMe);
  useMainButton(null);
  const remove = async (a: Address) => {
    if (!me || !(await confirmDialog(t('Manzil oʻchirilsinmi?', 'Удалить адрес?')))) return;
    setMe(await patch('/api/me', { addresses: me.addresses.filter((x) => x !== a) }));
  };
  return (
    <div className="page">
      <PageHeader title={t('Manzillarim', 'Мои адреса')} />
      {me?.addresses.length ? (
        <Section footer={t('Yangi manzil buyurtma berishda avtomatik saqlanadi', 'Новый адрес сохраняется автоматически при заказе')}>
          {me.addresses.map((a, i) => (
            <Row
              key={i}
              icon={<MapPin size={18} />}
              iconBg="#34C759"
              title={a.text || t('Joylashuv boʻyicha', 'По геолокации')}
              subtitle={[a.entrance && `${t('podyezd', 'подъезд')} ${a.entrance}`, a.floor && `${t('qavat', 'этаж')} ${a.floor}`, a.apartment && `${t('xonadon', 'кв.')} ${a.apartment}`, a.landmark].filter(Boolean).join(', ') || undefined}
              right={
                <IconBtn label={t('Oʻchirish', 'Удалить')} onClick={() => remove(a)}>
                  <Trash2 size={18} />
                </IconBtn>
              }
            />
          ))}
        </Section>
      ) : (
        <Empty emoji="📍" title={t('Saqlangan manzillar yoʻq', 'Нет сохранённых адресов')} text={t('Manzil birinchi buyurtmada saqlanadi', 'Адрес сохранится при первом заказе')} />
      )}
    </div>
  );
}

export function About() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const s = useApp((st) => st.boot!.settings);
  const st = openStatus(s, lang);
  const offDays = s.hours.daysOff || [];
  useMainButton(s.phone ? { text: t('Qoʻngʻiroq qilish', 'Позвонить'), onClick: () => callPhone(s.phone) } : null);
  return (
    <div className="page">
      <div className="about-head">
        <span className="brand-logo brand-logo-xl">{s.logo ? <img src={imgUrl(s.logo)} alt="" /> : s.name.slice(0, 1)}</span>
        <h1>{s.name}</h1>
        <p>{L(s.slogan, lang)}</p>
        <span className={cx('brand-status', st.open ? 'is-open' : 'is-closed')}>
          <i />
          {st.text}
        </span>
      </div>
      <Section>
        <Row
          icon={<Clock size={18} />}
          iconBg="#FF9500"
          title={t('Ish vaqti', 'Часы работы')}
          subtitle={offDays.length ? `${t('Dam olish', 'Выходные')}: ${offDays.map((d) => (lang === 'ru' ? DAYS[d][1] : DAYS[d][0])).join(', ')}` : t('Har kuni', 'Ежедневно')}
          value={s.hours.open === s.hours.close ? '24/7' : `${s.hours.open} – ${s.hours.close}`}
        />
        <Row icon={<MapPin size={18} />} iconBg="#34C759" title={L(s.address, lang) || '—'} subtitle={s.mapUrl ? t('Xaritada ochish', 'Открыть на карте') : undefined} chevron={Boolean(s.mapUrl)} onClick={s.mapUrl ? () => openLink(s.mapUrl) : undefined} multiline />
        {s.phone && <Row icon={<Phone size={18} />} iconBg="#30B0C7" title={prettyPhone(s.phone)} subtitle={t('Qoʻngʻiroq qilish', 'Позвонить')} onClick={() => callPhone(s.phone)} />}
        {s.socials.instagram && <Row icon={<Camera size={18} />} iconBg="#E1306C" title={`@${s.socials.instagram}`} subtitle="Instagram" chevron onClick={() => openLink(`https://instagram.com/${s.socials.instagram}`)} />}
        {s.socials.telegram && <Row icon={<Send size={18} />} iconBg="#2AABEE" title={`@${s.socials.telegram}`} subtitle="Telegram" chevron onClick={() => openLink(`https://t.me/${s.socials.telegram}`)} />}
      </Section>
      <Section title={t('Buyurtma shartlari', 'Условия заказа')}>
        {s.delivery.enabled && (
          <Row
            icon={<Truck size={18} />}
            iconBg="#FF6A00"
            title={t('Yetkazib berish', 'Доставка')}
            subtitle={[
              `${s.delivery.eta} ${t('daqiqa', 'мин')}`,
              s.delivery.fee > 0 ? money(s.delivery.fee, lang) : t('bepul', 'бесплатно'),
              s.delivery.freeFrom > 0 && s.delivery.fee > 0 ? t(`${money(s.delivery.freeFrom, lang)} dan bepul`, `бесплатно от ${money(s.delivery.freeFrom, lang)}`) : '',
            ]
              .filter(Boolean)
              .join(' · ')}
            multiline
          />
        )}
        <Row icon={<Receipt size={18} />} iconBg="#8E8E93" title={t('Minimal buyurtma', 'Минимальный заказ')} value={money(s.delivery.minOrder, lang)} />
        <Row
          icon={<ShieldCheck size={18} />}
          iconBg="#5856D6"
          title={t('Toʻlov usullari', 'Способы оплаты')}
          subtitle={[s.payments.cash && t('Naqd / karta', 'Наличные / карта'), s.online.click && 'Click', s.online.payme && 'Payme'].filter(Boolean).join(', ')}
        />
      </Section>
      <div className="bottom-space" />
    </div>
  );
}

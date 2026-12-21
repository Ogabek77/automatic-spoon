import { Check, KeyRound, Unlink } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Lang, Settings } from '../../api/_lib/types';
import { Btn, Chip, Field, Input, MoneyInput, PageHeader, Pill, Section, Segmented, Skeleton, Switch, cx } from '../components/ui';
import { ApiError, patch, useApi } from '../lib/api';
import { errorText, useT } from '../lib/i18n';
import { useMainButton } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { setAccent } from '../lib/theme';
import { confirmDialog, openLink } from '../lib/tg';
import { L10nFields, PhotoField } from './Menu';

type PayInfo = { set: boolean; test: boolean; masked: string };
type Resp = { settings: Settings; payments: { click: PayInfo; payme: PayInfo }; bot: string | null };

const SWATCHES = ['#FF6A00', '#E11D48', '#16A34A', '#2563EB', '#7C3AED', '#D97706', '#0EA5E9', '#111827'];
const DAYS: [string, string][] = [
  ['Du', 'Пн'],
  ['Se', 'Вт'],
  ['Ch', 'Ср'],
  ['Pa', 'Чт'],
  ['Ju', 'Пт'],
  ['Sh', 'Сб'],
  ['Ya', 'Вс'],
];

const TokenField = ({ name, info, value, onChange }: { name: string; info: PayInfo; value: string; onChange: (v: string) => void }) => {
  const t = useT();
  return (
    <div className="token-field">
      {info.set ? (
        <div className="token-state">
          <KeyRound size={16} />
          <code>{info.masked}</code>
          <Pill tone={info.test ? 'amber' : 'green'}>{info.test ? t('Test rejim', 'Тестовый') : t('Haqiqiy', 'Боевой')}</Pill>
        </div>
      ) : (
        <div className="muted small">{t(`${name} hali ulanmagan`, `${name} ещё не подключён`)}</div>
      )}
      <Input placeholder={info.set ? t('Yangi token (almashtirish uchun)', 'Новый токен (для замены)') : '398062629:TEST:…'} value={value} spellCheck={false} autoComplete="off" onChange={(e) => onChange(e.target.value.trim())} />
    </div>
  );
};

export function AdminSettings() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { data, mutate } = useApi<Resp>('/api/admin/settings');
  const [s, setS] = useState<Settings | null>(null);
  const [click, setClick] = useState('');
  const [payme, setPayme] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (data && !s) setS(structuredClone(data.settings));
  }, [data, s]);

  const dirty = useMemo(() => Boolean(data && s && (JSON.stringify(data.settings) !== JSON.stringify(s) || click || payme)), [data, s, click, payme]);
  const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => (x ? { ...x, [k]: v } : x));

  const save = async (extra: Record<string, unknown> = {}) => {
    if (!s) return;
    setBusy(true);
    try {
      const body: Record<string, unknown> = { settings: { ...s, ...extra } };
      if (click) body.clickToken = click;
      if (payme) body.paymeToken = payme;
      const r = await patch<Resp>('/api/admin/settings', body);
      mutate(r);
      setS(structuredClone(r.settings));
      setClick('');
      setPayme('');
      setAccent(r.settings.accent);
      void useApp.getState().loadBoot(true);
      toast(t('Sozlamalar saqlandi', 'Настройки сохранены'), 'ok');
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };

  const removeToken = async (k: 'clickToken' | 'paymeToken') => {
    if (!(await confirmDialog(t('Token oʻchirilsinmi? Bu toʻlov usuli oʻchadi.', 'Удалить токен? Этот способ оплаты отключится.')))) return;
    try {
      const r = await patch<Resp>('/api/admin/settings', { [k]: '' });
      mutate(r);
      void useApp.getState().loadBoot(true);
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    }
  };

  useMainButton(s ? { text: dirty ? t('Saqlash', 'Сохранить') : t('Saqlangan ✓', 'Сохранено ✓'), disabled: !dirty, loading: busy, onClick: () => save() } : null);

  if (!data || !s)
    return (
      <div className="page">
        <PageHeader title={t('Sozlamalar', 'Настройки')} />
        <div className="pad stack-gap">
          <Skeleton h={200} r={18} />
          <Skeleton h={200} r={18} />
        </div>
      </div>
    );

  const sum = lang === 'ru' ? 'сум' : 'soʻm';
  const typeBlock = (k: 'delivery' | 'pickup' | 'dinein', title: string) => (
    <div className="type-block">
      <div className="inline-row">
        <b>{title}</b>
        <Switch on={s[k].enabled} onChange={(enabled) => set(k, { ...s[k], enabled } as Settings[typeof k])} />
      </div>
      {s[k].enabled && (
        <div className="form-2">
          <Field label={t('Minimal buyurtma', 'Мин. заказ')}>
            <MoneyInput value={s[k].minOrder} onChange={(v) => set(k, { ...s[k], minOrder: v || 0 } as Settings[typeof k])} suffix={sum} />
          </Field>
          <Field label={t('Vaqti (daqiqa)', 'Время (мин)')}>
            <Input value={s[k].eta} maxLength={16} placeholder="30–40" onChange={(e) => set(k, { ...s[k], eta: e.target.value } as Settings[typeof k])} />
          </Field>
          {k === 'delivery' && (
            <>
              <Field label={t('Yetkazish narxi', 'Стоимость доставки')}>
                <MoneyInput value={s.delivery.fee} onChange={(v) => set('delivery', { ...s.delivery, fee: v || 0 })} suffix={sum} />
              </Field>
              <Field label={t('…dan bepul', 'Бесплатно от')} hint={t('0 — hech qachon', '0 — никогда')}>
                <MoneyInput value={s.delivery.freeFrom} onChange={(v) => set('delivery', { ...s.delivery, freeFrom: v || 0 })} suffix={sum} />
              </Field>
            </>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="page">
      <PageHeader title={t('Sozlamalar', 'Настройки')} />

      <Section title={t('Kafe', 'Кафе')}>
        <div className="form">
          <Field label={t('Nomi', 'Название')}>
            <Input value={s.name} maxLength={40} onChange={(e) => set('name', e.target.value)} />
          </Field>
          <L10nFields label={t('Shior', 'Слоган')} value={s.slogan} onChange={(v) => set('slogan', v)} />
          <Field label={t('Logotip', 'Логотип')}>
            <PhotoField image={s.logo} emoji="🍽️" hue={28} onChange={(v) => set('logo', v)} />
          </Field>
          <Field label={t('Asosiy rang', 'Основной цвет')}>
            <div className="swatches">
              {SWATCHES.map((c) => (
                <button key={c} className={cx('swatch', s.accent.toUpperCase() === c && 'is-on')} style={{ background: c }} onClick={() => set('accent', c)} aria-label={c}>
                  {s.accent.toUpperCase() === c && <Check size={16} color="#fff" strokeWidth={3} />}
                </button>
              ))}
              <Input className="hex-input" value={s.accent} maxLength={7} onChange={(e) => /^#?[0-9a-fA-F]{0,6}$/.test(e.target.value) && set('accent', e.target.value.startsWith('#') ? e.target.value : `#${e.target.value}`)} />
            </div>
          </Field>
        </div>
      </Section>

      <Section title={t('Aloqa', 'Контакты')}>
        <div className="form">
          <Field label={t('Telefon', 'Телефон')}>
            <Input inputMode="tel" placeholder="+998 90 123 45 67" value={s.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <L10nFields label={t('Manzil', 'Адрес')} value={s.address} onChange={(v) => set('address', v)} max={160} />
          <Field label={t('Xarita havolasi (Google yoki Yandex)', 'Ссылка на карту (Google или Яндекс)')}>
            <Input placeholder="https://yandex.uz/maps/…" value={s.mapUrl} onChange={(e) => set('mapUrl', e.target.value.trim())} />
          </Field>
          <div className="form-2">
            <Field label="Instagram">
              <Input prefix="@" value={s.socials.instagram} onChange={(e) => set('socials', { ...s.socials, instagram: e.target.value.replace(/^@/, '') })} />
            </Field>
            <Field label={t('Telegram kanal', 'Telegram-канал')}>
              <Input prefix="@" value={s.socials.telegram} onChange={(e) => set('socials', { ...s.socials, telegram: e.target.value.replace(/^@/, '') })} />
            </Field>
          </div>
        </div>
      </Section>

      <Section title={t('Ish vaqti', 'Часы работы')}>
        <div className="form">
          <div className="form-2">
            <Field label={t('Ochilish', 'Открытие')}>
              <Input type="time" value={s.hours.open} onChange={(e) => set('hours', { ...s.hours, open: e.target.value })} />
            </Field>
            <Field label={t('Yopilish', 'Закрытие')}>
              <Input type="time" value={s.hours.close} onChange={(e) => set('hours', { ...s.hours, close: e.target.value })} />
            </Field>
          </div>
          <p className="field-hint">
            {t(
              'Yarim tundan keyin yopilsa (masalan 10:00–02:00) ham ishlaydi. Ikkala vaqt bir xil boʻlsa — kecha-kunduz ochiq.',
              'Работа после полуночи (например 10:00–02:00) поддерживается. Одинаковое время — круглосуточно.',
            )}
          </p>
          <Field label={t('Dam olish kunlari', 'Выходные дни')}>
            <div className="chips-wrap">
              {DAYS.map((d, i) => (
                <Chip key={i} on={s.hours.daysOff.includes(i)} onClick={() => set('hours', { ...s.hours, daysOff: s.hours.daysOff.includes(i) ? s.hours.daysOff.filter((x) => x !== i) : [...s.hours.daysOff, i] })}>
                  {lang === 'ru' ? d[1] : d[0]}
                </Chip>
              ))}
            </div>
          </Field>
        </div>
      </Section>

      <Section title={t('Buyurtma turlari', 'Способы получения')}>
        <div className="form">
          {typeBlock('delivery', t('🛵 Yetkazib berish', '🛵 Доставка'))}
          {typeBlock('pickup', t('🛍️ Olib ketish', '🛍️ Самовывоз'))}
          {typeBlock('dinein', t('🍽️ Zalda (stol raqami bilan)', '🍽️ В зале (по номеру стола)'))}
        </div>
      </Section>

      <Section
        title={t('Toʻlov', 'Оплата')}
        footer={
          <>
            {t('Click/Payme tokenini olish: Telegramda @BotFather → /mybots → botingiz → Payments → Click yoki Payme → “Connect”. Avval “Test” tokenni sinab koʻring, shartnoma tuzilgach “Live” tokenni qoʻying.', 'Как получить токен Click/Payme: @BotFather → /mybots → ваш бот → Payments → Click или Payme → «Connect». Сначала проверьте тестовый токен, после договора вставьте боевой (Live).')}{' '}
            <button className="link" onClick={() => openLink('https://t.me/BotFather')}>
              @BotFather
            </button>
          </>
        }
      >
        <div className="form">
          <div className="inline-row">
            <b>{t('💵 Naqd yoki karta (joyida)', '💵 Наличные или карта (на месте)')}</b>
            <Switch on={s.payments.cash} onChange={(cash) => set('payments', { ...s.payments, cash })} />
          </div>
          <div className="inline-row">
            <b>Click</b>
            <Switch on={s.payments.click} onChange={(v) => set('payments', { ...s.payments, click: v })} />
          </div>
          <TokenField name="Click" info={data.payments.click} value={click} onChange={setClick} />
          {data.payments.click.set && (
            <Btn size="sm" variant="ghost" onClick={() => removeToken('clickToken')}>
              {t('Click tokenini oʻchirish', 'Удалить токен Click')}
            </Btn>
          )}
          <div className="inline-row">
            <b>Payme</b>
            <Switch on={s.payments.payme} onChange={(v) => set('payments', { ...s.payments, payme: v })} />
          </div>
          <TokenField name="Payme" info={data.payments.payme} value={payme} onChange={setPayme} />
          {data.payments.payme.set && (
            <Btn size="sm" variant="ghost" onClick={() => removeToken('paymeToken')}>
              {t('Payme tokenini oʻchirish', 'Удалить токен Payme')}
            </Btn>
          )}
        </div>
      </Section>

      <Section title={t('Bonus va keshbek', 'Бонусы и кешбэк')}>
        <div className="form">
          <div className="inline-row">
            <b>{t('Bonus tizimi', 'Бонусная система')}</b>
            <Switch on={s.bonus.enabled} onChange={(enabled) => set('bonus', { ...s.bonus, enabled })} />
          </div>
          {s.bonus.enabled && (
            <div className="form-2">
              <Field label={t('Keshbek, %', 'Кешбэк, %')}>
                <MoneyInput value={s.bonus.percent} onChange={(v) => set('bonus', { ...s.bonus, percent: Math.min(50, v || 0) })} suffix="%" />
              </Field>
              <Field label={t('Bonus bilan toʻlash, % gacha', 'Оплата бонусами, до %')}>
                <MoneyInput value={s.bonus.maxSpendPercent} onChange={(v) => set('bonus', { ...s.bonus, maxSpendPercent: Math.min(100, v || 0) })} suffix="%" />
              </Field>
              <Field label={t('Xush kelibsiz bonusi', 'Приветственный бонус')} hint={t('Yangi mijozga beriladi', 'Начисляется новым клиентам')}>
                <MoneyInput value={s.bonus.welcome} onChange={(v) => set('bonus', { ...s.bonus, welcome: v || 0 })} suffix={sum} />
              </Field>
            </div>
          )}
        </div>
      </Section>

      <Section
        title={t('Buyurtma xabarlari', 'Уведомления о заказах')}
        footer={t('Buyurtmalar xodimlar guruhiga kelishi uchun: botni guruhga qoʻshing (siz admin boʻlsangiz, guruh avtomatik ulanadi) yoki guruhda /bind yozing.', 'Чтобы заказы приходили в группу сотрудников, добавьте туда бота (если вы админ, группа подключится сама) или напишите в группе /bind.')}
      >
        <div className="form">
          {s.notifyChatId ? (
            <div className="inline-row">
              <span>
                👥 {t('Guruh', 'Группа')}: <b>{s.notifyChatTitle || s.notifyChatId}</b>
              </span>
              <Btn size="sm" variant="ghost" icon={<Unlink size={15} />} onClick={() => save({ unbindChat: true })}>
                {t('Uzish', 'Отвязать')}
              </Btn>
            </div>
          ) : (
            <div className="muted">{t('Hozir buyurtmalar adminlarning shaxsiy chatiga keladi.', 'Сейчас заказы приходят админам в личные сообщения.')}</div>
          )}
          <Field label={t('Bot xabarlari tili (adminlar uchun)', 'Язык сообщений бота (для админов)')}>
            <Segmented
              value={s.adminLang}
              onChange={(v: Lang) => set('adminLang', v)}
              options={[
                { value: 'uz', label: 'Oʻzbekcha' },
                { value: 'ru', label: 'Русский' },
              ]}
            />
          </Field>
        </div>
      </Section>
      <div className="bottom-space" />
    </div>
  );
}

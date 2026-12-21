import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { Banner, L10n, Promo } from '../../api/_lib/types';
import { Btn, Chip, Empty, Field, IconBtn, Input, MoneyInput, PageHeader, Pill, Section, Segmented, Skeleton, Switch, cx } from '../components/ui';
import { ApiError, del, imgUrl, invalidate, patch, post, useApi } from '../lib/api';
import { L, dayLabel, money } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { nav, useMainButton, useOnFocus, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { confirmDialog } from '../lib/tg';
import { EmojiPicker, HueField, L10nFields, MENU, PhotoField, refreshPublic, type MenuResp } from './Menu';

const PROMOS = '/api/admin/promos';

export function AdminPromos() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [tab, setTab] = useState<'promos' | 'banners'>('promos');
  const promos = useApi<{ promos: Promo[] }>(PROMOS);
  const menu = useApi<MenuResp>(MENU);
  useOnFocus(() => {
    void promos.reload(true);
    void menu.reload(true);
  });
  useMainButton(
    tab === 'promos'
      ? { text: t('+ Yangi promokod', '+ Новый промокод'), onClick: () => nav.push('admin-promo', { code: 'new' }) }
      : { text: t('+ Yangi banner', '+ Новый баннер'), onClick: () => nav.push('admin-banner', { id: 'new' }) },
  );

  const togglePromo = async (p: Promo, active: boolean) => {
    promos.mutate({ promos: (promos.data?.promos || []).map((x) => (x.code === p.code ? { ...x, active } : x)) });
    await patch(`${PROMOS}/${encodeURIComponent(p.code)}`, { ...p, active }).catch(() => promos.reload(true));
  };

  const toggleBanner = async (b: Banner, active: boolean) => {
    if (!menu.data) return;
    menu.mutate({ ...menu.data, banners: menu.data.banners.map((x) => (x.id === b.id ? { ...x, active } : x)) });
    await patch(`/api/admin/banners/${b.id}`, { active }).catch(() => menu.reload(true));
    refreshPublic();
  };

  const moveBanner = async (i: number, dir: -1 | 1) => {
    if (!menu.data) return;
    const list = [...menu.data.banners];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    menu.mutate({ ...menu.data, banners: list });
    await post('/api/admin/reorder', { table: 'banners', ids: list.map((b) => b.id) });
    refreshPublic();
  };

  const promoValue = (p: Promo) => (p.type === 'percent' ? `−${p.value}%` : `−${money(p.value, lang)}`);
  const promoCond = (p: Promo) =>
    [
      p.minOrder > 0 && t(`${money(p.minOrder, lang)} dan`, `от ${money(p.minOrder, lang)}`),
      p.firstOrderOnly && t('birinchi buyurtma', 'первый заказ'),
      p.perUserLimit && t(`har kimga ${p.perUserLimit} marta`, `${p.perUserLimit} раз на клиента`),
      p.expiresAt && t(`${dayLabel(p.expiresAt, lang)} gacha`, `до ${dayLabel(p.expiresAt, lang)}`),
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="page">
      <PageHeader title={t('Aksiyalar', 'Акции')} />
      <div className="pad">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'promos', label: t('Promokodlar', 'Промокоды') },
            { value: 'banners', label: t('Bannerlar', 'Баннеры') },
          ]}
        />
      </div>
      {tab === 'promos' ? (
        !promos.data ? (
          <div className="pad">
            <Skeleton h={80} r={16} />
          </div>
        ) : promos.data.promos.length ? (
          <Section>
            {promos.data.promos.map((p) => (
              <div key={p.code} className={cx('mrow promo-item', !p.active && 'is-off')} onClick={() => nav.push('admin-promo', { code: p.code })}>
                <div className="mrow-main">
                  <div className="promo-head">
                    <span className="promo-code">{p.code}</span>
                    <b>{promoValue(p)}</b>
                  </div>
                  <div className="mrow-sub mrow-wrap">{promoCond(p) || t('Shartsiz', 'Без условий')}</div>
                  <div className="mrow-sub">{t(`${p.usedCount} marta ishlatilgan`, `Использован ${p.usedCount} раз`)}</div>
                </div>
                <Switch on={p.active} onChange={(v) => togglePromo(p, v)} />
              </div>
            ))}
          </Section>
        ) : (
          <Empty emoji="🏷️" title={t('Promokodlar yoʻq', 'Промокодов нет')} />
        )
      ) : !menu.data ? (
        <div className="pad">
          <Skeleton h={120} r={16} />
        </div>
      ) : menu.data.banners.length ? (
        <div className="pad stack-gap">
          {menu.data.banners.map((b, i) => (
            <div key={b.id} className={cx('banner-admin', !b.active && 'is-off')}>
              <button className={cx('banner', b.image && 'has-img')} style={{ ['--h' as string]: b.hue, backgroundImage: b.image ? `url(${imgUrl(b.image)})` : undefined }} onClick={() => nav.push('admin-banner', { id: b.id })}>
                <span className="banner-text">
                  <span className="banner-title">{L(b.title, lang)}</span>
                  <span className="banner-sub">{L(b.subtitle, lang)}</span>
                </span>
                {!b.image && <span className="banner-emoji">{b.emoji}</span>}
              </button>
              <div className="banner-admin-bar">
                <Switch on={b.active} onChange={(v) => toggleBanner(b, v)} />
                <span className="muted small">{b.active ? t('Koʻrinadi', 'Показывается') : t('Yashirin', 'Скрыт')}</span>
                <span className="flex-1" />
                <IconBtn label="↑" disabled={i === 0} onClick={() => moveBanner(i, -1)}>
                  <ArrowUp size={16} />
                </IconBtn>
                <IconBtn label="↓" disabled={i === menu.data!.banners.length - 1} onClick={() => moveBanner(i, 1)}>
                  <ArrowDown size={16} />
                </IconBtn>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <Empty emoji="🖼️" title={t('Bannerlar yoʻq', 'Баннеров нет')} />
      )}
      <div className="bottom-space" />
    </div>
  );
}

type PromoForm = { code: string; type: 'percent' | 'fixed'; value: number | null; minOrder: number | null; maxDiscount: number | null; usageLimit: number | null; perUserLimit: number | null; firstOrderOnly: boolean; expiresAt: string; active: boolean; description: L10n };

export function PromoEditor({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const isNew = params.code === 'new';
  const { data } = useApi<{ promos: Promo[] }>(PROMOS);
  const [f, setF] = useState<PromoForm | null>(
    isNew ? { code: '', type: 'percent', value: 10, minOrder: 50000, maxDiscount: null, usageLimit: null, perUserLimit: 1, firstOrderOnly: false, expiresAt: '', active: true, description: { uz: '', ru: '' } } : null,
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (f || isNew) return;
    const p = data?.promos.find((x) => x.code === params.code);
    if (p) setF({ ...p, expiresAt: p.expiresAt ? p.expiresAt.slice(0, 10) : '' });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<PromoForm>) => setF((x) => (x ? { ...x, ...p } : x));
  const save = async () => {
    if (!f) return;
    setBusy(true);
    try {
      const body = { ...f, expiresAt: f.expiresAt ? `${f.expiresAt}T23:59:00+05:00` : null };
      if (isNew) await post(PROMOS, body);
      else await patch(`${PROMOS}/${encodeURIComponent(params.code)}`, body);
      invalidate(PROMOS);
      toast(t('Saqlandi', 'Сохранено'), 'ok');
      nav.back();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await confirmDialog(t('Promokod oʻchirilsinmi?', 'Удалить промокод?')))) return;
    await del(`${PROMOS}/${encodeURIComponent(params.code)}`);
    invalidate(PROMOS);
    nav.back();
  };
  useMainButton(f ? { text: t('Saqlash', 'Сохранить'), loading: busy, disabled: f.code.length < 3 || !f.value, onClick: save } : null);

  if (!f)
    return (
      <div className="page">
        <PageHeader title={t('Promokod', 'Промокод')} />
        <div className="pad">
          <Skeleton h={200} r={18} />
        </div>
      </div>
    );

  return (
    <div className="page">
      <PageHeader title={isNew ? t('Yangi promokod', 'Новый промокод') : f.code} />
      <Section>
        <div className="form">
          {isNew && (
            <Field label={t('Kod', 'Код')} hint={t('Lotin harflari va raqamlar, masalan: YOZ20', 'Латинские буквы и цифры, например: LETO20')}>
              <Input className="input-code" value={f.code} maxLength={24} placeholder="YOZ20" onChange={(e) => set({ code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '') })} />
            </Field>
          )}
          <Segmented
            value={f.type}
            onChange={(type) => set({ type, value: type === 'percent' ? 10 : 10000 })}
            options={[
              { value: 'percent', label: t('Foiz (%)', 'Процент (%)') },
              { value: 'fixed', label: t('Summa', 'Сумма') },
            ]}
          />
          <div className="form-2">
            <Field label={f.type === 'percent' ? t('Chegirma, %', 'Скидка, %') : t('Chegirma summasi', 'Сумма скидки')}>
              <MoneyInput value={f.value} onChange={(value) => set({ value: f.type === 'percent' && value ? Math.min(100, value) : value })} suffix={f.type === 'percent' ? '%' : lang === 'ru' ? 'сум' : 'soʻm'} />
            </Field>
            {f.type === 'percent' && (
              <Field label={t('Eng koʻpi bilan', 'Не более')}>
                <MoneyInput value={f.maxDiscount} placeholder="—" onChange={(maxDiscount) => set({ maxDiscount })} />
              </Field>
            )}
          </div>
          <Field label={t('Minimal buyurtma summasi', 'Минимальная сумма заказа')}>
            <MoneyInput value={f.minOrder} placeholder="0" onChange={(minOrder) => set({ minOrder })} suffix={lang === 'ru' ? 'сум' : 'soʻm'} />
          </Field>
          <div className="form-2">
            <Field label={t('Jami limit', 'Общий лимит')} hint={t('Boʻsh — cheksiz', 'Пусто — без лимита')}>
              <MoneyInput value={f.usageLimit} placeholder="∞" onChange={(usageLimit) => set({ usageLimit })} />
            </Field>
            <Field label={t('Bir kishiga', 'На клиента')}>
              <MoneyInput value={f.perUserLimit} placeholder="∞" onChange={(perUserLimit) => set({ perUserLimit })} />
            </Field>
          </div>
          <Field label={t('Amal qilish muddati', 'Действует до')} hint={t('Boʻsh — muddatsiz', 'Пусто — бессрочно')}>
            <Input type="date" value={f.expiresAt} onChange={(e) => set({ expiresAt: e.target.value })} />
          </Field>
          <div className="inline-row">
            <span>{t('Faqat birinchi buyurtma uchun', 'Только для первого заказа')}</span>
            <Switch on={f.firstOrderOnly} onChange={(firstOrderOnly) => set({ firstOrderOnly })} />
          </div>
          <div className="inline-row">
            <span>{t('Faol', 'Активен')}</span>
            <Switch on={f.active} onChange={(active) => set({ active })} />
          </div>
        </div>
      </Section>
      {!isNew && (
        <div className="pad">
          <Btn variant="danger-soft" block icon={<Trash2 size={17} />} onClick={remove}>
            {t('Promokodni oʻchirish', 'Удалить промокод')}
          </Btn>
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

type BannerForm = Omit<Banner, 'id' | 'sort'>;

export function BannerEditor({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const isNew = params.id === 'new';
  const { data } = useApi<MenuResp>(MENU);
  const promos = useApi<{ promos: Promo[] }>(PROMOS);
  const [f, setF] = useState<BannerForm | null>(isNew ? { title: { uz: '', ru: '' }, subtitle: { uz: '', ru: '' }, emoji: '🎁', hue: 24, image: null, linkType: 'none', linkValue: '', active: true } : null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (f || isNew) return;
    const b = data?.banners.find((x) => x.id === Number(params.id));
    if (b) setF({ ...b });
  }, [data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<BannerForm>) => setF((x) => (x ? { ...x, ...p } : x));
  const save = async () => {
    if (!f) return;
    setBusy(true);
    try {
      if (isNew) await post('/api/admin/banners', f);
      else await patch(`/api/admin/banners/${params.id}`, f);
      refreshPublic();
      toast(t('Saqlandi', 'Сохранено'), 'ok');
      nav.back();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    if (!(await confirmDialog(t('Banner oʻchirilsinmi?', 'Удалить баннер?')))) return;
    await del(`/api/admin/banners/${params.id}`);
    refreshPublic();
    nav.back();
  };
  useMainButton(f ? { text: t('Saqlash', 'Сохранить'), loading: busy, disabled: !f.title.uz.trim() && !f.title.ru?.trim(), onClick: save } : null);

  if (!f)
    return (
      <div className="page">
        <PageHeader title={t('Banner', 'Баннер')} />
        <div className="pad">
          <Skeleton h={200} r={18} />
        </div>
      </div>
    );

  return (
    <div className="page">
      <PageHeader title={isNew ? t('Yangi banner', 'Новый баннер') : t('Banner', 'Баннер')} />
      <div className="pad">
        <div className={cx('banner', 'banner-preview', f.image && 'has-img')} style={{ ['--h' as string]: f.hue, backgroundImage: f.image ? `url(${imgUrl(f.image)})` : undefined }}>
          <span className="banner-text">
            <span className="banner-title">{L(f.title, lang) || t('Sarlavha', 'Заголовок')}</span>
            <span className="banner-sub">{L(f.subtitle, lang)}</span>
          </span>
          {!f.image && <span className="banner-emoji">{f.emoji}</span>}
        </div>
      </div>
      <Section>
        <div className="form">
          <L10nFields label={t('Sarlavha', 'Заголовок')} value={f.title} onChange={(title) => set({ title })} />
          <L10nFields label={t('Qoʻshimcha matn', 'Подзаголовок')} value={f.subtitle} onChange={(subtitle) => set({ subtitle })} max={120} />
          <Field label="Emoji">
            <EmojiPicker value={f.emoji} onChange={(emoji) => set({ emoji })} />
          </Field>
          <HueField value={f.hue} onChange={(hue) => set({ hue })} />
          <Field label={t('Fon rasmi (ixtiyoriy)', 'Фоновое фото (необязательно)')}>
            <PhotoField image={f.image} emoji={f.emoji} hue={f.hue} aspect={2.4} onChange={(image) => set({ image })} />
          </Field>
        </div>
      </Section>
      <Section title={t('Bosilganda', 'При нажатии')}>
        <div className="form">
          <div className="chips-wrap">
            {(['none', 'category', 'dish', 'promo'] as const).map((k) => (
              <Chip key={k} on={f.linkType === k} onClick={() => set({ linkType: k, linkValue: '' })}>
                {{ none: t('Hech narsa', 'Ничего'), category: t('Kategoriya', 'Категория'), dish: t('Taom', 'Блюдо'), promo: t('Promokod', 'Промокод') }[k]}
              </Chip>
            ))}
          </div>
          {f.linkType === 'category' && (
            <div className="chips-wrap">
              {(data?.categories || []).map((c) => (
                <Chip key={c.id} on={f.linkValue === String(c.id)} onClick={() => set({ linkValue: String(c.id) })}>
                  {c.emoji} {L(c.name, lang)}
                </Chip>
              ))}
            </div>
          )}
          {f.linkType === 'dish' && (
            <div className="pick-list">
              {(data?.dishes || [])
                .filter((d) => d.visible)
                .map((d) => (
                  <Chip key={d.id} on={f.linkValue === String(d.id)} onClick={() => set({ linkValue: String(d.id) })}>
                    {d.emoji} {L(d.name, lang)}
                  </Chip>
                ))}
            </div>
          )}
          {f.linkType === 'promo' && (
            <div className="chips-wrap">
              {(promos.data?.promos || []).map((p) => (
                <Chip key={p.code} on={f.linkValue === p.code} onClick={() => set({ linkValue: p.code })}>
                  {p.code} {!p.active && <Pill>off</Pill>}
                </Chip>
              ))}
            </div>
          )}
        </div>
      </Section>
      {!isNew && (
        <div className="pad">
          <Btn variant="danger-soft" block icon={<Trash2 size={17} />} onClick={remove}>
            {t('Bannerni oʻchirish', 'Удалить баннер')}
          </Btn>
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

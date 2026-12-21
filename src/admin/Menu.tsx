import { ArrowDown, ArrowUp, Camera, ImageOff, Plus, Search, Trash2, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Badge, Banner, Category, Dish, L10n, OptionGroup } from '../../api/_lib/types';
import { DishImage } from '../components/DishImage';
import { SheetFrame } from '../components/Sheet';
import { Btn, Chip, Empty, Field, IconBtn, Input, MoneyInput, PageHeader, Section, Segmented, Skeleton, Switch, TextArea, cx } from '../components/ui';
import { ApiError, del, invalidate, patch, post, useApi } from '../lib/api';
import { L, money } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { pickFile, uploadPhoto } from '../lib/image';
import { nav, useLayer, useMainButton, useNav, useOnFocus, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { confirmDialog } from '../lib/tg';

export type MenuResp = { categories: Category[]; dishes: Dish[]; banners: Banner[] };
export const MENU = '/api/admin/menu';
export const refreshPublic = () => {
  invalidate(MENU);
  void useApp.getState().loadBoot(true);
};

const FOOD = ['🍛', '🍲', '🍢', '🥟', '🍕', '🍔', '🌯', '🥗', '🍜', '🍝', '🍗', '🥩', '🐟', '🍟', '🌭', '🥪', '🧆', '🍰', '🍨', '🧁', '🍩', '☕', '🍵', '🥤', '🧃', '🍹', '🍞', '🥘'];

export const L10nFields = ({ label, value, onChange, multiline, max = 80 }: { label: string; value: L10n; onChange: (v: L10n) => void; multiline?: boolean; max?: number }) => {
  const C = multiline ? TextArea : Input;
  return (
    <Field label={label}>
      <div className="l10n">
        <div className="l10n-item" data-lang="UZ">
          <C maxLength={max} placeholder="Oʻzbekcha" value={value.uz} onChange={(e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => onChange({ ...value, uz: e.target.value })} />
        </div>
        <div className="l10n-item" data-lang="RU">
          <C maxLength={max} placeholder="Русский" value={value.ru || ''} onChange={(e: React.ChangeEvent<HTMLInputElement & HTMLTextAreaElement>) => onChange({ ...value, ru: e.target.value })} />
        </div>
      </div>
    </Field>
  );
};

export const EmojiPicker = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <div className="emoji-pick">
    <Input className="emoji-input" value={value} maxLength={4} onChange={(e) => onChange(e.target.value)} />
    <div className="chips-scroll">
      {FOOD.map((e) => (
        <button key={e} className={cx('emoji-btn', value === e && 'is-on')} onClick={() => onChange(e)}>
          {e}
        </button>
      ))}
    </div>
  </div>
);

export const PhotoField = ({ image, emoji, hue, onChange, aspect = 1 }: { image: string | null; emoji: string; hue: number; onChange: (id: string | null) => void; aspect?: number }) => {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [busy, setBusy] = useState(false);
  const pick = async () => {
    const f = await pickFile();
    if (!f) return;
    setBusy(true);
    try {
      onChange(await uploadPhoto(f, { aspect, max: aspect > 1.5 ? 1280 : 900 }));
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'bad_image', lang), 'error');
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className={cx('photo-field', aspect > 1.5 && 'is-wide')}>
      <button className="photo-preview" onClick={pick} disabled={busy}>
        <DishImage image={image} emoji={emoji} hue={hue} size="lg" />
        <span className="photo-cta">{busy ? '…' : <Camera size={18} />}</span>
      </button>
      <div className="photo-actions">
        <Btn size="sm" variant="soft" loading={busy} icon={<Camera size={16} />} onClick={pick}>
          {image ? t('Rasmni almashtirish', 'Заменить фото') : t('Rasm yuklash', 'Загрузить фото')}
        </Btn>
        {image && (
          <Btn size="sm" variant="ghost" icon={<ImageOff size={16} />} onClick={() => onChange(null)}>
            {t('Olib tashlash', 'Убрать')}
          </Btn>
        )}
        <span className="muted small">{t('Rasm boʻlmasa, chiroyli rangli fon va emoji koʻrsatiladi', 'Без фото показывается цветной фон с эмодзи')}</span>
      </div>
    </div>
  );
};

export const HueField = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => {
  const t = useT();
  return (
    <Field label={t('Fon rangi', 'Цвет фона')}>
      <input className="hue" type="range" min={0} max={360} value={value} onChange={(e) => onChange(Number(e.target.value))} />
    </Field>
  );
};

export function AdminMenu() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { data, mutate, reload } = useApi<MenuResp>(MENU);
  const [tab, setTab] = useState<'dishes' | 'cats'>('dishes');
  const [q, setQ] = useState('');
  useOnFocus(() => void reload(true));

  useMainButton(
    tab === 'dishes'
      ? { text: t('+ Yangi taom', '+ Новое блюдо'), onClick: () => nav.push('admin-dish', { id: 'new' }) }
      : { text: t('+ Yangi kategoriya', '+ Новая категория'), onClick: () => nav.sheet('admin-category', { id: 'new' }) },
  );

  const toggle = async (d: Dish, available: boolean) => {
    if (!data) return;
    mutate({ ...data, dishes: data.dishes.map((x) => (x.id === d.id ? { ...x, available } : x)) });
    try {
      await patch(`/api/admin/dishes/${d.id}`, { available });
      refreshPublic();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
      void reload(true);
    }
  };

  const toggleCat = async (c: Category, visible: boolean) => {
    if (!data) return;
    mutate({ ...data, categories: data.categories.map((x) => (x.id === c.id ? { ...x, visible } : x)) });
    await patch(`/api/admin/categories/${c.id}`, { visible }).catch(() => reload(true));
    refreshPublic();
  };

  const move = async (i: number, dir: -1 | 1) => {
    if (!data) return;
    const list = [...data.categories];
    const j = i + dir;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    mutate({ ...data, categories: list });
    await post('/api/admin/reorder', { table: 'categories', ids: list.map((c) => c.id) }).catch(() => reload(true));
    refreshPublic();
  };

  const groups = useMemo(() => {
    if (!data) return [];
    const words = q.trim().toLowerCase();
    const match = (d: Dish) => !words || `${d.name.uz} ${d.name.ru || ''}`.toLowerCase().includes(words);
    const out = data.categories.map((c) => ({ cat: c as Category | null, dishes: data.dishes.filter((d) => d.categoryId === c.id && match(d)) }));
    const orphan = data.dishes.filter((d) => (d.categoryId === null || !data.categories.some((c) => c.id === d.categoryId)) && match(d));
    if (orphan.length) out.push({ cat: null, dishes: orphan });
    return out.filter((g) => g.dishes.length > 0);
  }, [data, q]);

  const stopped = data?.dishes.filter((d) => !d.available).length || 0;

  return (
    <div className="page">
      <PageHeader title={t('Menyu', 'Меню')} subtitle={data ? `${data.dishes.length} ${t('ta taom', 'блюд')}${stopped ? ` · ${stopped} ${t('ta tugagan', 'в стоп-листе')}` : ''}` : undefined} />
      <div className="pad">
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'dishes', label: t('Taomlar', 'Блюда') },
            { value: 'cats', label: t('Kategoriyalar', 'Категории') },
          ]}
        />
      </div>
      {!data ? (
        <div className="pad stack-gap">
          <Skeleton h={64} r={14} />
          <Skeleton h={64} r={14} />
          <Skeleton h={64} r={14} />
        </div>
      ) : tab === 'dishes' ? (
        <>
          <div className="pad">
            <Input prefix={<Search size={17} />} placeholder={t('Taom qidirish', 'Поиск блюда')} value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
          <p className="hint-left">{t('Oʻng tomondagi tugma — taom sotuvda bor yoki tugagan (stop-list).', 'Переключатель справа — блюдо в наличии или в стоп-листе.')}</p>
          {groups.map((g) => (
            <Section key={g.cat?.id ?? 'none'} title={g.cat ? `${g.cat.emoji} ${L(g.cat.name, lang)}` : t('Kategoriyasiz', 'Без категории')}>
              {g.dishes.map((d) => (
                <div key={d.id} className={cx('mrow', !d.visible && 'is-hidden')} onClick={() => nav.push('admin-dish', { id: d.id })}>
                  <DishImage image={d.image} emoji={d.emoji} hue={d.hue} size="xs" />
                  <div className="mrow-main">
                    <div className="mrow-name">{L(d.name, lang)}</div>
                    <div className="mrow-sub">
                      {money(d.price, lang)}
                      {!d.visible && ` · ${t('yashirin', 'скрыто')}`}
                      {!d.available && <span className="text-red"> · {t('tugagan', 'нет в наличии')}</span>}
                    </div>
                  </div>
                  <Switch on={d.available} onChange={(v) => toggle(d, v)} label={t('Sotuvda', 'В наличии')} />
                </div>
              ))}
            </Section>
          ))}
          {!groups.length && <Empty emoji="🍽️" title={t('Taom topilmadi', 'Ничего не найдено')} />}
        </>
      ) : (
        <Section footer={t('Strelkalar bilan tartibni oʻzgartiring. Tugma — kategoriya menyuda koʻrinadimi.', 'Стрелками меняйте порядок. Переключатель — видна ли категория в меню.')}>
          {data.categories.map((c, i) => (
            <div key={c.id} className="mrow" onClick={() => nav.sheet('admin-category', { id: c.id })}>
              <span className="mrow-emoji">{c.emoji}</span>
              <div className="mrow-main">
                <div className="mrow-name">{L(c.name, lang)}</div>
                <div className="mrow-sub">
                  {data.dishes.filter((d) => d.categoryId === c.id).length} {t('ta taom', 'блюд')}
                </div>
              </div>
              <div className="mrow-arrows" onClick={(e) => e.stopPropagation()}>
                <IconBtn label="↑" disabled={i === 0} onClick={() => move(i, -1)}>
                  <ArrowUp size={16} />
                </IconBtn>
                <IconBtn label="↓" disabled={i === data.categories.length - 1} onClick={() => move(i, 1)}>
                  <ArrowDown size={16} />
                </IconBtn>
              </div>
              <Switch on={c.visible} onChange={(v) => toggleCat(c, v)} label="visible" />
            </div>
          ))}
        </Section>
      )}
      <div className="bottom-space" />
    </div>
  );
}

const BADGES: { v: Badge; uz: string; ru: string }[] = [
  { v: 'hit', uz: '🔥 Xit', ru: '🔥 Хит' },
  { v: 'new', uz: '✨ Yangi', ru: '✨ Новинка' },
  { v: 'spicy', uz: '🌶️ Achchiq', ru: '🌶️ Острое' },
  { v: 'veg', uz: '🌿 Vegetarian', ru: '🌿 Вегетарианское' },
];

type DishForm = Omit<Dish, 'id' | 'rating' | 'ratingCount' | 'sold' | 'sort'>;
const emptyDish = (catId: number | null): DishForm => ({
  categoryId: catId,
  name: { uz: '', ru: '' },
  description: { uz: '', ru: '' },
  price: 0,
  oldPrice: null,
  image: null,
  emoji: '🍽️',
  hue: 28,
  weight: '',
  badges: [],
  options: [],
  available: true,
  visible: true,
});

const newGroup = (): OptionGroup => ({ id: Math.random().toString(36).slice(2, 7), name: { uz: '', ru: '' }, type: 'single', required: true, options: [{ id: Math.random().toString(36).slice(2, 7), name: { uz: '', ru: '' }, price: 0 }] });

const OptionsEditor = ({ value, onChange }: { value: OptionGroup[]; onChange: (v: OptionGroup[]) => void }) => {
  const t = useT();
  const setG = (i: number, g: OptionGroup) => onChange(value.map((x, j) => (j === i ? g : x)));
  return (
    <div className="opt-editor">
      {value.map((g, i) => (
        <div key={g.id} className="opt-ed-group">
          <div className="opt-ed-head">
            <b>
              {t('Variantlar guruhi', 'Группа вариантов')} {i + 1}
            </b>
            <IconBtn label={t('Oʻchirish', 'Удалить')} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              <Trash2 size={17} />
            </IconBtn>
          </div>
          <L10nFields label={t('Guruh nomi (masalan: Porsiya)', 'Название группы (например: Порция)')} value={g.name} onChange={(name) => setG(i, { ...g, name })} max={60} />
          <Segmented
            value={g.type}
            onChange={(type) => setG(i, { ...g, type, required: type === 'single' ? g.required : false })}
            options={[
              { value: 'single', label: t('Bittasini tanlash', 'Один вариант') },
              { value: 'multi', label: t('Bir nechtasi', 'Несколько') },
            ]}
          />
          {g.type === 'single' && (
            <div className="inline-row">
              <span>{t('Majburiy tanlov', 'Обязательный выбор')}</span>
              <Switch on={g.required} onChange={(required) => setG(i, { ...g, required })} />
            </div>
          )}
          {g.options.map((o, k) => (
            <div key={o.id} className="opt-ed-row">
              <Input placeholder="Oʻzbekcha" value={o.name.uz} onChange={(e) => setG(i, { ...g, options: g.options.map((x, m) => (m === k ? { ...x, name: { ...x.name, uz: e.target.value } } : x)) })} />
              <Input placeholder="Русский" value={o.name.ru || ''} onChange={(e) => setG(i, { ...g, options: g.options.map((x, m) => (m === k ? { ...x, name: { ...x.name, ru: e.target.value } } : x)) })} />
              <MoneyInput value={o.price || null} placeholder="+0" onChange={(price) => setG(i, { ...g, options: g.options.map((x, m) => (m === k ? { ...x, price: price || 0 } : x)) })} />
              <IconBtn label="×" disabled={g.options.length <= 1} onClick={() => setG(i, { ...g, options: g.options.filter((_, m) => m !== k) })}>
                <X size={16} />
              </IconBtn>
            </div>
          ))}
          <Btn size="sm" variant="ghost" icon={<Plus size={16} />} onClick={() => setG(i, { ...g, options: [...g.options, { id: Math.random().toString(36).slice(2, 7), name: { uz: '', ru: '' }, price: 0 }] })}>
            {t('Variant qoʻshish', 'Добавить вариант')}
          </Btn>
        </div>
      ))}
      <Btn variant="soft" block icon={<Plus size={17} />} onClick={() => onChange([...value, newGroup()])}>
        {t('Variantlar guruhini qoʻshish', 'Добавить группу вариантов')}
      </Btn>
      <p className="muted small">{t('Masalan: “Porsiya: Oddiy / Katta (+20 000)” yoki “Qoʻshimcha: Pishloq (+5 000)”.', 'Например: «Порция: Обычная / Большая (+20 000)» или «Добавки: Сыр (+5 000)».')}</p>
    </div>
  );
};

export function DishEditor({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { data } = useApi<MenuResp>(MENU);
  const isNew = params.id === 'new';
  const existing = data?.dishes.find((d) => d.id === Number(params.id));
  const [f, setF] = useState<DishForm | null>(isNew ? emptyDish(null) : null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!f && existing) setF({ ...existing, description: existing.description || { uz: '' } });
    if (isNew && f && f.categoryId === null && data?.categories[0]) setF({ ...f, categoryId: data.categories[0].id });
  }, [existing, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (p: Partial<DishForm>) => setF((x) => (x ? { ...x, ...p } : x));

  const save = async () => {
    if (!f) return;
    if (!f.name.uz.trim() && !f.name.ru?.trim()) return setErr(t('Taom nomini kiriting', 'Укажите название блюда'));
    if (!f.price) return setErr(t('Narxni kiriting', 'Укажите цену'));
    setErr(null);
    setBusy(true);
    try {
      const body = { ...f, options: f.options.map((g) => ({ ...g, options: g.options.filter((o) => o.name.uz.trim() || o.name.ru?.trim()) })).filter((g) => g.options.length && (g.name.uz.trim() || g.name.ru?.trim())) };
      if (isNew) await post('/api/admin/dishes', body);
      else await patch(`/api/admin/dishes/${params.id}`, body);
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
    if (!(await confirmDialog(t('Taom butunlay oʻchirilsinmi? Buni ortga qaytarib boʻlmaydi.', 'Удалить блюдо навсегда? Это нельзя отменить.')))) return;
    await del(`/api/admin/dishes/${params.id}`);
    refreshPublic();
    toast(t('Taom oʻchirildi', 'Блюдо удалено'));
    nav.back();
  };

  useMainButton(f ? { text: t('Saqlash', 'Сохранить'), loading: busy, onClick: save } : null);

  if (!f)
    return (
      <div className="page">
        <PageHeader title={t('Taom', 'Блюдо')} />
        <div className="pad stack-gap">
          <Skeleton h={160} r={18} />
          <Skeleton h={220} r={18} />
        </div>
      </div>
    );

  return (
    <div className="page">
      <PageHeader title={isNew ? t('Yangi taom', 'Новое блюдо') : L(f.name, lang) || t('Taom', 'Блюдо')} />
      <Section>
        <div className="form">
          <PhotoField image={f.image} emoji={f.emoji} hue={f.hue} onChange={(image) => set({ image })} />
        </div>
      </Section>
      <Section title={t('Asosiy', 'Основное')}>
        <div className="form">
          <L10nFields label={t('Nomi', 'Название')} value={f.name} onChange={(name) => set({ name })} />
          <L10nFields label={t('Tavsif', 'Описание')} value={f.description} onChange={(description) => set({ description })} multiline max={600} />
          <div className="form-2">
            <Field label={t('Narxi', 'Цена')}>
              <MoneyInput value={f.price || null} onChange={(v) => set({ price: v || 0 })} suffix={lang === 'ru' ? 'сум' : 'soʻm'} />
            </Field>
            <Field label={t('Eski narx', 'Старая цена')} hint={t('Chegirma koʻrsatish uchun', 'Для показа скидки')}>
              <MoneyInput value={f.oldPrice} onChange={(v) => set({ oldPrice: v })} placeholder="—" />
            </Field>
          </div>
          <Field label={t('Vazni yoki hajmi', 'Вес или объём')}>
            <Input placeholder="350 g · 0,5 l · 2 dona" value={f.weight} maxLength={24} onChange={(e) => set({ weight: e.target.value })} />
          </Field>
          {err && <div className="field-error">{err}</div>}
        </div>
      </Section>
      <Section title={t('Kategoriya', 'Категория')}>
        <div className="form">
          <div className="chips-wrap">
            {(data?.categories || []).map((c) => (
              <Chip key={c.id} on={f.categoryId === c.id} onClick={() => set({ categoryId: c.id })}>
                {c.emoji} {L(c.name, lang)}
              </Chip>
            ))}
          </div>
        </div>
      </Section>
      <Section title={t('Koʻrinishi', 'Оформление')}>
        <div className="form">
          <Field label="Emoji">
            <EmojiPicker value={f.emoji} onChange={(emoji) => set({ emoji })} />
          </Field>
          <HueField value={f.hue} onChange={(hue) => set({ hue })} />
          <Field label={t('Belgilar', 'Метки')}>
            <div className="chips-wrap">
              {BADGES.map((b) => (
                <Chip key={b.v} on={f.badges.includes(b.v)} onClick={() => set({ badges: f.badges.includes(b.v) ? f.badges.filter((x) => x !== b.v) : [...f.badges, b.v] })}>
                  {lang === 'ru' ? b.ru : b.uz}
                </Chip>
              ))}
            </div>
          </Field>
        </div>
      </Section>
      <Section title={t('Variantlar va qoʻshimchalar', 'Варианты и добавки')}>
        <div className="form">
          <OptionsEditor value={f.options} onChange={(options) => set({ options })} />
        </div>
      </Section>
      <Section>
        <div className="row">
          <span className="row-main">
            <span className="row-title">{t('Sotuvda bor', 'В наличии')}</span>
            <span className="row-sub">{t('Oʻchirsangiz “Tugagan” deb koʻrsatiladi', 'Если выключить — будет «Нет в наличии»')}</span>
          </span>
          <Switch on={f.available} onChange={(available) => set({ available })} />
        </div>
        <div className="row">
          <span className="row-main">
            <span className="row-title">{t('Menyuda koʻrinadi', 'Видно в меню')}</span>
            <span className="row-sub">{t('Oʻchirsangiz mijozlar koʻrmaydi', 'Если выключить — клиенты не увидят')}</span>
          </span>
          <Switch on={f.visible} onChange={(visible) => set({ visible })} />
        </div>
      </Section>
      {!isNew && (
        <div className="pad">
          <Btn variant="danger-soft" block icon={<Trash2 size={17} />} onClick={remove}>
            {t('Taomni oʻchirish', 'Удалить блюдо')}
          </Btn>
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export function CategorySheet({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { id: layerId } = useLayer();
  const { data } = useApi<MenuResp>(MENU);
  const isNew = params.id === 'new';
  const cur = data?.categories.find((c) => c.id === Number(params.id));
  const [name, setName] = useState<L10n>(cur?.name || { uz: '', ru: '' });
  const [emoji, setEmoji] = useState(cur?.emoji || '🍽️');
  const [busy, setBusy] = useState(false);
  const close = () => useNav.getState().close(layerId);

  const save = async () => {
    setBusy(true);
    try {
      if (isNew) await post('/api/admin/categories', { name, emoji });
      else await patch(`/api/admin/categories/${params.id}`, { name, emoji });
      refreshPublic();
      toast(t('Saqlandi', 'Сохранено'), 'ok');
      close();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!(await confirmDialog(t('Kategoriya oʻchirilsinmi?', 'Удалить категорию?')))) return;
    try {
      await del(`/api/admin/categories/${params.id}`);
      refreshPublic();
      close();
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    }
  };

  useMainButton({ text: t('Saqlash', 'Сохранить'), loading: busy, disabled: !name.uz.trim() && !name.ru?.trim(), onClick: save });

  return (
    <SheetFrame title={isNew ? t('Yangi kategoriya', 'Новая категория') : t('Kategoriya', 'Категория')}>
      <div className="form pad">
        <L10nFields label={t('Nomi', 'Название')} value={name} onChange={setName} max={60} />
        <Field label="Emoji">
          <EmojiPicker value={emoji} onChange={setEmoji} />
        </Field>
        {!isNew && (
          <Btn variant="danger-soft" block icon={<Trash2 size={17} />} onClick={remove}>
            {t('Kategoriyani oʻchirish', 'Удалить категорию')}
          </Btn>
        )}
      </div>
    </SheetFrame>
  );
}

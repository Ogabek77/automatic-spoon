import { Crown, Eye, EyeOff, ImagePlus, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type { Review } from '../../api/_lib/types';
import { SheetFrame } from '../components/Sheet';
import { Avatar, Btn, Empty, Field, IconBtn, Input, MoneyInput, PageHeader, Pill, Section, Segmented, Skeleton, Stars, Switch, TextArea, cx } from '../components/ui';
import { ApiError, del, imgUrl, invalidate, patch, post, useApi } from '../lib/api';
import { L, dateTime, dayLabel, money, prettyPhone } from '../lib/format';
import { errorText, useT } from '../lib/i18n';
import { pickFile, uploadPhoto } from '../lib/image';
import { nav, useLayer, useMainButton, useNav, type Params } from '../lib/nav';
import { toast, useApp } from '../lib/store';
import { callPhone, confirmDialog, openLink } from '../lib/tg';
import { refreshPublic } from './Menu';

export function AdminReviews() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const { data, mutate } = useApi<{ reviews: Review[] }>('/api/admin/reviews');
  const [filter, setFilter] = useState<'all' | 'low'>('all');
  useMainButton(null);
  const list = (data?.reviews || []).filter((r) => filter === 'all' || r.rating <= 3);
  const avg = data?.reviews.length ? data.reviews.reduce((n, r) => n + r.rating, 0) / data.reviews.length : 0;

  const toggle = async (r: Review) => {
    mutate({ reviews: (data?.reviews || []).map((x) => (x.id === r.id ? { ...x, visible: !r.visible } : x)) });
    await patch(`/api/admin/reviews/${r.id}`, { visible: !r.visible });
    refreshPublic();
  };

  return (
    <div className="page">
      <PageHeader title={t('Sharhlar', 'Отзывы')} subtitle={data?.reviews.length ? `★ ${avg.toFixed(1)} · ${data.reviews.length} ${t('ta baho', 'оценок')}` : undefined} />
      <div className="pad">
        <Segmented
          value={filter}
          onChange={setFilter}
          options={[
            { value: 'all', label: t('Hammasi', 'Все') },
            { value: 'low', label: t('Past baholar (1–3)', 'Низкие (1–3)') },
          ]}
        />
      </div>
      {!data ? (
        <div className="pad stack-gap">
          <Skeleton h={90} r={16} />
          <Skeleton h={90} r={16} />
        </div>
      ) : !list.length ? (
        <Empty emoji="⭐" title={t('Hali sharhlar yoʻq', 'Отзывов пока нет')} text={t('Buyurtma yakunlangach mijozga baholash taklif qilinadi', 'После завершения заказа клиенту предлагается оценить блюда')} />
      ) : (
        <div className="pad stack-gap">
          {list.map((r) => (
            <div key={r.id} className={cx('card review-admin', !r.visible && 'is-hidden')}>
              <div className="review-head">
                <b>{L(r.dishName, lang)}</b>
                <Stars value={r.rating} size={14} />
              </div>
              {r.text && <p>{r.text}</p>}
              <div className="review-foot">
                <span className="muted">
                  {r.userName} · {dayLabel(r.createdAt, lang)} · #{r.orderId}
                </span>
                <Btn size="sm" variant="ghost" icon={r.visible ? <EyeOff size={16} /> : <Eye size={16} />} onClick={() => toggle(r)}>
                  {r.visible ? t('Yashirish', 'Скрыть') : t('Koʻrsatish', 'Показать')}
                </Btn>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="bottom-space" />
    </div>
  );
}

type Customer = { id: number; name: string; username: string; phone: string; bonus: number; orders: number; spent: number; isAdmin: boolean; createdAt: string };

export function AdminCustomers() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [q, setQ] = useState('');
  const [query, setQuery] = useState('');
  const { data, loading } = useApi<{ customers: Customer[] }>(`/api/admin/customers?q=${encodeURIComponent(query)}`);
  useMainButton(null);
  return (
    <div className="page">
      <PageHeader title={t('Mijozlar', 'Клиенты')} />
      <div className="pad">
        <Input
          prefix={<Search size={17} />}
          placeholder={t('Ism, telefon yoki @username', 'Имя, телефон или @username')}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && setQuery(q.trim())}
          onBlur={() => setQuery(q.trim())}
        />
      </div>
      {loading && !data ? (
        <div className="pad stack-gap">
          <Skeleton h={60} r={14} />
          <Skeleton h={60} r={14} />
        </div>
      ) : !data?.customers.length ? (
        <Empty emoji="👥" title={t('Mijozlar topilmadi', 'Клиенты не найдены')} />
      ) : (
        <Section footer={t('Eng koʻp xarid qilganlar yuqorida', 'Сверху — те, кто купил больше всего')}>
          {data.customers.map((c) => (
            <div key={c.id} className="mrow" onClick={() => nav.sheet('admin-customer', { c })}>
              <Avatar name={c.name || '•'} size={40} />
              <div className="mrow-main">
                <div className="mrow-name">
                  {c.name || t('Nomsiz', 'Без имени')} {c.isAdmin && <Pill tone="blue">admin</Pill>}
                </div>
                <div className="mrow-sub">
                  {c.orders} {t('ta buyurtma', 'заказов')} · {money(c.spent, lang)}
                </div>
              </div>
              <span className="mrow-right">💎 {c.bonus}</span>
            </div>
          ))}
        </Section>
      )}
      <div className="bottom-space" />
    </div>
  );
}

export function CustomerSheet({ params }: { params: Params }) {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const c = params.c as Customer;
  const { id: layerId } = useLayer();
  const [amount, setAmount] = useState<number | null>(null);
  const [sign, setSign] = useState<'+' | '-'>('+');
  const [busy, setBusy] = useState(false);

  const apply = async () => {
    if (!amount) return;
    setBusy(true);
    try {
      await post(`/api/admin/customers/${c.id}/bonus`, { amount: sign === '+' ? amount : -amount });
      invalidate('/api/admin/customers');
      toast(t('Bonus balansi yangilandi', 'Бонусный баланс обновлён'), 'ok');
      useNav.getState().close(layerId);
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };
  useMainButton(amount ? { text: `${sign === '+' ? t('Bonus qoʻshish', 'Начислить') : t('Bonus ayirish', 'Списать')} · ${money(amount, lang)}`, loading: busy, onClick: apply } : null);

  return (
    <SheetFrame title={c.name || `ID ${c.id}`}>
      <div className="pad stack-gap">
        <div className="kv kv-plain">
          <div>
            <span>{t('Buyurtmalar', 'Заказы')}</span>
            <b>{c.orders}</b>
          </div>
          <div>
            <span>{t('Jami xarid', 'Всего покупок')}</span>
            <b>{money(c.spent, lang)}</b>
          </div>
          <div>
            <span>{t('Bonus', 'Бонусы')}</span>
            <b>{money(c.bonus, lang)}</b>
          </div>
          <div>
            <span>{t('Roʻyxatdan oʻtgan', 'С нами с')}</span>
            <b>{dateTime(c.createdAt, lang)}</b>
          </div>
          <div>
            <span>Telegram ID</span>
            <b>{c.id}</b>
          </div>
        </div>
        <div className="btn-row">
          {c.phone && (
            <Btn variant="soft" onClick={() => callPhone(c.phone)}>
              📞 {prettyPhone(c.phone)}
            </Btn>
          )}
          {c.username && (
            <Btn variant="soft" onClick={() => openLink(`https://t.me/${c.username}`)}>
              ✈️ @{c.username}
            </Btn>
          )}
        </div>
        <Field label={t('Bonusni qoʻlda oʻzgartirish', 'Изменить бонусы вручную')}>
          <div className="form-2">
            <Segmented
              value={sign}
              onChange={setSign}
              options={[
                { value: '+', label: t('+ Qoʻshish', '+ Начислить') },
                { value: '-', label: t('− Ayirish', '− Списать') },
              ]}
            />
            <MoneyInput value={amount} onChange={setAmount} placeholder="10 000" />
          </div>
        </Field>
      </div>
    </SheetFrame>
  );
}

type AdminRow = { id: number; name: string; username: string; isOwner: boolean; startedBot: boolean };

export function AdminAdmins() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const me = useApp((s) => s.me);
  const boot = useApp((s) => s.boot!);
  const { data, mutate } = useApi<{ admins: AdminRow[] }>('/api/admin/admins');
  const [v, setV] = useState('');
  const [busy, setBusy] = useState(false);

  const add = async () => {
    setBusy(true);
    try {
      mutate(await post('/api/admin/admins', { id: v.trim() }));
      setV('');
      toast(t('Admin qoʻshildi', 'Админ добавлен'), 'ok');
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };
  const remove = async (a: AdminRow) => {
    if (!(await confirmDialog(t(`${a.name || a.id} adminlikdan olinsinmi?`, `Убрать ${a.name || a.id} из админов?`)))) return;
    try {
      mutate(await del(`/api/admin/admins/${a.id}`));
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    }
  };
  useMainButton(v.trim().length >= 3 ? { text: t('Admin qilish', 'Сделать админом'), loading: busy, onClick: add } : null);

  return (
    <div className="page">
      <PageHeader title={t('Adminlar', 'Админы')} />
      <Section footer={t('Adminlar buyurtmalarni qabul qiladi, menyuni va sozlamalarni oʻzgartira oladi.', 'Админы принимают заказы, меняют меню и настройки.')}>
        {(data?.admins || []).map((a) => (
          <div key={a.id} className="mrow">
            <Avatar name={a.name || '•'} size={40} />
            <div className="mrow-main">
              <div className="mrow-name">
                {a.name || `ID ${a.id}`} {a.isOwner && <Crown size={15} className="text-amber" />}
              </div>
              <div className="mrow-sub">
                {a.username ? `@${a.username}` : `ID ${a.id}`}
                {!a.startedBot && <span className="text-red"> · {t('botga /start yozmagan', 'не нажал /start в боте')}</span>}
              </div>
            </div>
            {me?.isOwner && !a.isOwner && (
              <IconBtn label={t('Oʻchirish', 'Удалить')} onClick={() => remove(a)}>
                <Trash2 size={18} />
              </IconBtn>
            )}
          </div>
        ))}
      </Section>
      <Section title={t('Yangi admin qoʻshish', 'Добавить админа')}>
        <div className="form">
          <Input prefix={<UserPlus size={17} />} placeholder="@username" value={v} onChange={(e) => setV(e.target.value)} />
          <ol className="setup-list small">
            <li>
              {t('Xodim botga', 'Сотрудник открывает бота')} {boot.bot ? <b>@{boot.bot}</b> : ''} {t('kirib /start bossin.', 'и нажимает /start.')}
            </li>
            <li>{t('Uning @username’ini yoki /id buyrugʻi bergan raqamni shu yerga yozing.', 'Впишите его @username или номер, который бот покажет по команде /id.')}</li>
          </ol>
        </div>
      </Section>
      <div className="bottom-space" />
    </div>
  );
}

export function AdminBroadcast() {
  const t = useT();
  const lang = useApp((s) => s.lang);
  const [text, setText] = useState('');
  const [image, setImage] = useState<string | null>(null);
  const [withButton, setWithButton] = useState(true);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ sent: number; failed: number; total: number; done: boolean } | null>(null);

  const pickImage = async () => {
    const f = await pickFile();
    if (!f) return;
    try {
      setImage(await uploadPhoto(f, { max: 1280 }));
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'bad_image', lang), 'error');
    }
  };

  const send = async () => {
    if (!(await confirmDialog(t('Xabar barcha mijozlarga yuborilsinmi?', 'Отправить сообщение всем клиентам?')))) return;
    setBusy(true);
    try {
      const { id, total } = await post<{ id: number; total: number }>('/api/admin/broadcast', { text, image, withButton });
      setProgress({ sent: 0, failed: 0, total, done: total === 0 });
      for (let i = 0; i < 2000; i++) {
        const st = await post<{ sent: number; failed: number; total: number; done: boolean }>(`/api/admin/broadcast/${id}/step`);
        setProgress(st);
        if (st.done) break;
      }
      toast(t('Xabar yuborildi', 'Рассылка завершена'), 'ok');
      setText('');
      setImage(null);
    } catch (e) {
      toast(errorText(e instanceof ApiError ? e.code : 'network', lang), 'error');
    } finally {
      setBusy(false);
    }
  };

  useMainButton({ text: busy ? t('Yuborilmoqda…', 'Отправляется…') : t('Hammaga yuborish', 'Отправить всем'), disabled: !text.trim(), loading: busy, onClick: send });

  return (
    <div className="page">
      <PageHeader title={t('Xabarnoma', 'Рассылка')} subtitle={t('Botdan barcha mijozlarga xabar', 'Сообщение всем клиентам от бота')} />
      <Section>
        <div className="form">
          <Field label={t('Matn', 'Текст')} hint={`${text.length}/${image ? 1024 : 3500}`}>
            <TextArea rows={6} maxLength={image ? 1024 : 3500} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('Masalan: Bugun barcha pitsalarga −20%! 🍕', 'Например: Сегодня −20% на все пиццы! 🍕')} />
          </Field>
          {image ? (
            <div className="bc-image">
              <img src={imgUrl(image)} alt="" />
              <button onClick={() => setImage(null)} aria-label="×">
                <X size={16} />
              </button>
            </div>
          ) : (
            <Btn variant="soft" icon={<ImagePlus size={17} />} onClick={pickImage}>
              {t('Rasm qoʻshish', 'Добавить фото')}
            </Btn>
          )}
          <div className="inline-row">
            <span>{t('“Menyuni ochish” tugmasi', 'Кнопка «Открыть меню»')}</span>
            <Switch on={withButton} onChange={setWithButton} />
          </div>
        </div>
      </Section>
      {progress && (
        <div className="card pad-lg">
          <div className="sum-row">
            <span>{progress.done ? t('Yakunlandi', 'Завершено') : t('Yuborilmoqda…', 'Отправляется…')}</span>
            <b>
              {progress.sent} / {progress.total}
            </b>
          </div>
          <span className="bar">
            <span style={{ width: `${progress.total ? ((progress.sent + progress.failed) / progress.total) * 100 : 100}%` }} />
          </span>
          {progress.failed > 0 && (
            <div className="muted small">
              {progress.failed} {t('kishi botni bloklagan', 'пользователей заблокировали бота')}
            </div>
          )}
        </div>
      )}
      <p className="hint-center">{t('Faqat botga /start bosgan mijozlarga yuboriladi. Spam qilmang — mijozlar botni bloklashi mumkin.', 'Получат только те, кто нажал /start в боте. Не злоупотребляйте — клиенты могут заблокировать бота.')}</p>
      <div className="bottom-space" />
    </div>
  );
}

import { Check, Copy, ExternalLink, Eye, EyeOff, KeyRound, RefreshCw } from 'lucide-react';
import qrcode from 'qrcode-generator';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Btn, Input, Spinner, cx } from '../components/ui';
import { ApiError, get, post } from '../lib/api';
import { errorText, tr } from '../lib/i18n';
import { useApp } from '../lib/store';

interface Status {
  configured: boolean;
  bot: { username: string; name: string } | null;
  owner: { id: number; name: string; username: string } | null;
  claimLink: string;
  webhook: { ok: boolean; url: string; error: string } | null;
  publicUrl: string;
  warnings?: string[];
}

const Qr = ({ text }: { text: string }) => {
  const path = useMemo(() => {
    const qr = qrcode(0, 'M');
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    let d = '';
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c},${r}h1v1h-1z`;
    return { d, n };
  }, [text]);
  return (
    <svg className="qr" viewBox={`-2 -2 ${path.n + 4} ${path.n + 4}`} shapeRendering="crispEdges" role="img" aria-label="QR">
      <rect x="-2" y="-2" width={path.n + 4} height={path.n + 4} fill="#fff" />
      <path d={path.d} fill="#111" />
    </svg>
  );
};

const StepDot = ({ n, state }: { n: number; state: 'done' | 'cur' | 'todo' }) => (
  <span className={cx('setup-dot', `is-${state}`)}>{state === 'done' ? <Check size={14} strokeWidth={3} /> : n}</span>
);

export default function Setup() {
  const lang = useApp((s) => s.lang);
  const setLang = useApp((s) => s.setLang);
  const t = (uz: string, ru: string) => tr(lang, uz, ru);
  const code = new URLSearchParams(location.search).get('code') || '';
  const [st, setSt] = useState<Status | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);
  const [changeBot, setChangeBot] = useState(false);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    try {
      setSt(await get<Status>(`/api/setup/status?code=${encodeURIComponent(code)}`));
      setErr(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.code : 'network');
    }
  }, [code]);

  useEffect(() => {
    document.title = 'Sozlash · Setup';
    void load();
  }, [load]);

  // wait for the owner to press Start in Telegram
  useEffect(() => {
    if (!st?.configured || st.owner) return;
    const tm = window.setInterval(() => void load(), 3000);
    return () => window.clearInterval(tm);
  }, [st?.configured, st?.owner, load]);

  const connect = async () => {
    setBusy(true);
    setFormErr(null);
    try {
      const r = await post<Status>('/api/setup', { code, token: token.trim() });
      setSt(r);
      setToken('');
      setChangeBot(false);
    } catch (e) {
      setFormErr(errorText(e instanceof ApiError ? e.code : 'network', lang));
    } finally {
      setBusy(false);
    }
  };

  const newLink = async () => {
    try {
      const r = await post<{ claimLink: string }>('/api/setup/claim', { code });
      setSt((s) => (s ? { ...s, claimLink: r.claimLink } : s));
    } catch (e) {
      setFormErr(errorText(e instanceof ApiError ? e.code : 'network', lang));
    }
  };

  const step = !st ? 0 : !st.configured ? 1 : !st.owner ? 2 : 3;

  const tokenForm = (
    <div className="setup-form">
      <Input
        prefix={<KeyRound size={18} />}
        type={show ? 'text' : 'password'}
        autoComplete="off"
        spellCheck={false}
        placeholder="123456789:AAH…"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && token.trim() && void connect()}
        suffix={
          <button className="input-affix" type="button" onClick={() => setShow(!show)} aria-label="show">
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        }
      />
      {formErr && <div className="field-error">{formErr}</div>}
      <Btn size="lg" block loading={busy} disabled={token.trim().length < 20} onClick={connect}>
        {t('Botni ulash', 'Подключить бота')}
      </Btn>
    </div>
  );

  return (
    <div className="setup">
      <div className="setup-top">
        <span className="brand-logo">L</span>
        <div>
          <b>{t('Ilovani sozlash', 'Настройка приложения')}</b>
          <div className="muted">Telegram Mini App</div>
        </div>
        <div className="setup-lang">
          <button className={cx(lang === 'uz' && 'is-on')} onClick={() => setLang('uz', false)}>
            UZ
          </button>
          <button className={cx(lang === 'ru' && 'is-on')} onClick={() => setLang('ru', false)}>
            RU
          </button>
        </div>
      </div>

      {err ? (
        <div className="setup-card setup-error">
          <div className="empty-emoji">🔒</div>
          <h2>{err === 'bad_code' ? t('Havola notoʻgʻri', 'Неверная ссылка') : errorText(err, lang)}</h2>
          <p>
            {err === 'bad_code'
              ? t('Sozlash havolasini toʻliq nusxalang (oxiridagi kod bilan birga).', 'Скопируйте ссылку настройки полностью (вместе с кодом в конце).')
              : t('Birozdan soʻng sahifani yangilang.', 'Обновите страницу чуть позже.')}
          </p>
          <Btn variant="soft" icon={<RefreshCw size={17} />} onClick={load}>
            {t('Qayta urinish', 'Повторить')}
          </Btn>
        </div>
      ) : !st ? (
        <div className="setup-card setup-loading">
          <Spinner />
        </div>
      ) : (
        <>
          <div className="setup-steps">
            <StepDot n={1} state={step > 1 ? 'done' : 'cur'} />
            <span className={cx('setup-line', step > 1 && 'is-done')} />
            <StepDot n={2} state={step > 2 ? 'done' : step === 2 ? 'cur' : 'todo'} />
            <span className={cx('setup-line', step > 2 && 'is-done')} />
            <StepDot n={3} state={step === 3 ? 'done' : 'todo'} />
          </div>

          {step === 1 && (
            <div className="setup-card">
              <h2>{t('1-qadam. Botni ulang', 'Шаг 1. Подключите бота')}</h2>
              <ol className="setup-list">
                <li>
                  {t('Telegramda', 'Откройте в Telegram')}{' '}
                  <a href="https://t.me/BotFather" target="_blank" rel="noreferrer">
                    @BotFather
                  </a>{' '}
                  {t('ni oching va', 'и нажмите')} <b>Start</b>
                  {t(' tugmasini bosing.', '.')}
                </li>
                <li>
                  <code>/newbot</code> {t('deb yozing. Bot nomini (masalan: Lazzat) va oxiri “bot” bilan tugaydigan username’ni (masalan: lazzat_kafe_bot) yuboring.', 'Отправьте имя бота (например: Lazzat) и username, который заканчивается на «bot» (например: lazzat_kafe_bot).')}
                </li>
                <li>{t('BotFather bergan uzun tokenni (raqamlar:harflar) nusxalab, quyiga qoʻying.', 'Скопируйте длинный токен (цифры:буквы), который пришлёт BotFather, и вставьте ниже.')}</li>
              </ol>
              {tokenForm}
              <p className="setup-note">🔐 {t('Token faqat serverda saqlanadi va hech kimga koʻrsatilmaydi.', 'Токен хранится только на сервере и никому не показывается.')}</p>
            </div>
          )}

          {step === 2 && st.bot && (
            <div className="setup-card">
              <div className="setup-ok">
                ✅ {t('Bot ulandi', 'Бот подключён')}: <b>@{st.bot.username}</b>
              </div>
              <h2>{t('2-qadam. Ilova egasi boʻling', 'Шаг 2. Станьте владельцем')}</h2>
              <p>{t('Quyidagi tugmani bosing — Telegram ochiladi. Botda “Start” tugmasini bosing. Shundan soʻng siz bosh admin boʻlasiz va buyurtmalar sizga keladi.', 'Нажмите кнопку ниже — откроется Telegram. Нажмите «Start» в боте. После этого вы станете главным админом и будете получать заказы.')}</p>
              <a className="btn btn-primary btn-lg btn-block" href={st.claimLink} target="_blank" rel="noreferrer">
                <ExternalLink size={18} />
                <span>{t('Telegramda ochish', 'Открыть в Telegram')}</span>
              </a>
              {st.claimLink && (
                <div className="setup-qr">
                  <Qr text={st.claimLink} />
                  <p className="muted">{t('Kompyuterdan ochgan boʻlsangiz, telefoningiz kamerasi bilan QR-kodni skanerlang.', 'Если вы открыли страницу на компьютере, отсканируйте QR-код камерой телефона.')}</p>
                </div>
              )}
              <div className="setup-wait">
                <Spinner small /> {t('“Start” bosilishini kutyapmiz…', 'Ждём нажатия «Start»…')}
              </div>
              <button className="link setup-small" onClick={newLink}>
                {t('Havola ishlamadimi? Yangisini olish', 'Ссылка не сработала? Получить новую')}
              </button>
            </div>
          )}

          {step === 3 && st.bot && (
            <div className="setup-card">
              <div className="setup-done">🎉</div>
              <h2>{t('Hammasi tayyor!', 'Всё готово!')}</h2>
              <p>
                {t('Ilova egasi', 'Владелец')}: <b>{st.owner?.name}</b>
                {st.owner?.username ? ` (@${st.owner.username})` : ''}
              </p>
              <a className="btn btn-primary btn-lg btn-block" href={`https://t.me/${st.bot.username}`} target="_blank" rel="noreferrer">
                <ExternalLink size={18} />
                <span>
                  {t('Botni ochish', 'Открыть бота')} @{st.bot.username}
                </span>
              </a>
              <h3>{t('Keyingi qadamlar', 'Что дальше')}</h3>
              <ol className="setup-list">
                <li>{t('Botda pastdagi “Menyu” tugmasini bosing → Profil → Admin panel.', 'В боте нажмите кнопку «Меню» внизу → Профиль → Админ-панель.')}</li>
                <li>{t('Sozlamalar: telefon raqami, manzil, Instagram/Telegram kanalini kiriting.', 'Настройки: укажите телефон, адрес, Instagram/Telegram-канал.')}</li>
                <li>{t('Menyu: taomlar rasmini yuklang, narxlarni tekshiring.', 'Меню: загрузите фото блюд, проверьте цены.')}</li>
                <li>{t('Click/Payme: BotFather → Payments boʻlimidan token olib, Sozlamalar → Toʻlovga qoʻying.', 'Click/Payme: получите токен в BotFather → Payments и вставьте в Настройки → Оплата.')}</li>
                <li>{t('Xodimlar guruhiga botni qoʻshsangiz, buyurtmalar oʻsha guruhga keladi.', 'Добавьте бота в группу сотрудников — заказы будут приходить туда.')}</li>
              </ol>
              {st.webhook && !st.webhook.ok && (
                <div className="notice notice-red">
                  {t('Telegram bilan aloqada xato', 'Ошибка связи с Telegram')}: {st.webhook.error || '—'}
                </div>
              )}
            </div>
          )}

          {step >= 2 && (
            <div className="setup-card setup-card-muted">
              {changeBot ? (
                <>
                  <h3>{t('Boshqa botni ulash', 'Подключить другого бота')}</h3>
                  {tokenForm}
                </>
              ) : (
                <button className="link" onClick={() => setChangeBot(true)}>
                  {t('Boshqa bot tokenini ulash', 'Подключить токен другого бота')}
                </button>
              )}
              {st.publicUrl && (
                <div className="setup-url">
                  <span className="muted">{t('Ilova manzili', 'Адрес приложения')}:</span>
                  <code>{st.publicUrl}</code>
                  <button
                    className="link"
                    onClick={() => {
                      void navigator.clipboard?.writeText(st.publicUrl);
                      setCopied(true);
                      window.setTimeout(() => setCopied(false), 1500);
                    }}
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

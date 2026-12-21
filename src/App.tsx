import { lazy, useEffect, useRef } from 'react';
import { FallbackMainButton, Toasts } from './components/Chrome';
import { Btn, Empty, Spinner } from './components/ui';
import { errorText, useT } from './lib/i18n';
import { nav, type Screen } from './lib/nav';
import { useApp } from './lib/store';
import { inTelegram, openLink, startParam } from './lib/tg';
import { About, Addresses, Bonus, Favorites, Profile } from './pages/Account';
import Cart from './pages/Cart';
import Checkout from './pages/Checkout';
import DishSheet from './pages/DishSheet';
import Home from './pages/Home';
import { OrderDetail, Orders, Rate, Success } from './pages/Orders';
import Search from './pages/Search';
import { Stack } from './Stack';

const Setup = lazy(() => import('./pages/Setup'));
const admin = (name: string) => lazy(() => import('./admin').then((m) => ({ default: (m as unknown as Record<string, Screen>)[name] })));

const pages: Record<string, Screen> = {
  home: Home,
  search: Search,
  cart: Cart,
  checkout: Checkout,
  success: Success,
  orders: Orders,
  order: OrderDetail,
  rate: Rate,
  profile: Profile,
  bonus: Bonus,
  favorites: Favorites,
  about: About,
  addresses: Addresses,
  admin: admin('AdminHome'),
  'admin-stats': admin('AdminStats'),
  'admin-orders': admin('AdminOrders'),
  'admin-order': admin('AdminOrder'),
  'admin-menu': admin('AdminMenu'),
  'admin-dish': admin('DishEditor'),
  'admin-promos': admin('AdminPromos'),
  'admin-promo': admin('PromoEditor'),
  'admin-banner': admin('BannerEditor'),
  'admin-reviews': admin('AdminReviews'),
  'admin-customers': admin('AdminCustomers'),
  'admin-broadcast': admin('AdminBroadcast'),
  'admin-settings': admin('AdminSettings'),
  'admin-admins': admin('AdminAdmins'),
};

const sheets: Record<string, Screen> = {
  dish: DishSheet,
  'admin-category': admin('CategorySheet'),
  'admin-customer': admin('CustomerSheet'),
  'admin-cancel': admin('CancelSheet'),
};

const NotFound: Screen = () => {
  const t = useT();
  return <Empty emoji="🧭" title={t('Sahifa topilmadi', 'Страница не найдена')} action={<Btn onClick={() => nav.reset('home')}>{t('Bosh sahifa', 'На главную')}</Btn>} />;
};

const Splash = ({ error, onRetry }: { error?: string | null; onRetry?: () => void }) => {
  const lang = useApp((s) => s.lang);
  return (
    <div className="splash">
      <div className="splash-logo">🍽️</div>
      {error ? (
        <>
          <p>{errorText(error, lang)}</p>
          <Btn variant="soft" onClick={onRetry}>
            {lang === 'ru' ? 'Повторить' : 'Qayta urinish'}
          </Btn>
        </>
      ) : (
        <Spinner />
      )}
    </div>
  );
};

/** Opens the screen a bot button or a t.me/…?startapp= link points to. */
const openDeepLink = (isAdmin: boolean) => {
  const sp = new URLSearchParams(location.search);
  let p = sp.get('p') || '';
  let id = sp.get('id') || '';
  const sparam = startParam();
  if (!p && sparam) [p, id = ''] = sparam.split('_');
  if (!p) return;
  if (p === 'order' && id) nav.push('order', { id });
  else if (p === 'rate' && id) nav.push('rate', { id });
  else if (p === 'orders') nav.push('orders');
  else if (p === 'cart') nav.push('cart');
  else if (p === 'dish' && id) nav.sheet('dish', { id });
  else if (p === 'admin' && isAdmin) nav.push('admin');
  else if (p === 'aorder' && id && isAdmin) nav.push('admin-order', { id });
  if (sp.has('p')) history.replaceState(null, '', location.pathname + location.hash);
};

export default function App() {
  const boot = useApp((s) => s.boot);
  const bootError = useApp((s) => s.bootError);
  const meState = useApp((s) => s.meState);
  const me = useApp((s) => s.me);
  const linked = useRef(false);
  const isSetup = location.pathname.replace(/\/+$/, '') === '/setup';

  useEffect(() => {
    if (isSetup) return;
    void useApp.getState().loadBoot();
    void useApp.getState().loadMe();
    // refresh the menu (stop-list, prices) when the user comes back to the app
    const onVis = () => {
      const s = useApp.getState();
      if (document.visibilityState === 'visible' && Date.now() - s.bootAt > 60_000) {
        void s.loadBoot(true);
        if (s.me) void s.loadMe();
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isSetup]);

  useEffect(() => {
    if (linked.current || !boot || (meState !== 'ready' && meState !== 'guest' && meState !== 'error')) return;
    linked.current = true;
    openDeepLink(Boolean(me?.isAdmin));
  }, [boot, meState, me]);

  if (isSetup)
    return (
      <>
        <Setup />
        <Toasts />
      </>
    );

  if (!boot) return <Splash error={bootError} onRetry={() => void useApp.getState().loadBoot()} />;

  return (
    <>
      {!inTelegram() && <BrowserBar bot={boot.bot} />}
      <Stack pages={pages} sheets={sheets} notFound={NotFound} />
      <Toasts />
      <FallbackMainButton />
    </>
  );
}

const BrowserBar = ({ bot }: { bot: string | null }) => {
  const t = useT();
  return (
    <div className="browser-bar">
      <span>{t('Buyurtma berish uchun Telegramda oching', 'Чтобы заказать, откройте в Telegram')}</span>
      {bot && (
        <button onClick={() => openLink(`https://t.me/${bot}`)}>
          {t('Ochish', 'Открыть')}
        </button>
      )}
    </div>
  );
};

import { create } from 'zustand';
import type { Address, Bootstrap, CartLine, Lang, Me, OrderType, PaymentMethod } from '../../api/_lib/types';
import { ApiError, get, patch, post } from './api';
import { setAccent } from './theme';
import { haptic, inTelegram, tgUser } from './tg';

export interface CartItem extends CartLine {
  key: string;
}

export interface Draft {
  type: OrderType;
  address: Address;
  tableNo: string;
  comment: string;
  cutlery: number;
  payment: PaymentMethod;
  promo: string;
  useBonus: boolean;
  name: string;
  phone: string;
  when: string; // '' = as soon as possible, otherwise ISO time
}

export interface Toast {
  id: number;
  text: string;
  tone: 'ok' | 'error' | 'info';
}

interface AppState {
  lang: Lang;
  boot: Bootstrap | null;
  bootError: string | null;
  bootAt: number;
  me: Me | null;
  meState: 'idle' | 'loading' | 'ready' | 'error' | 'guest';
  favs: number[];
  cart: CartItem[];
  draft: Draft;
  toasts: Toast[];
  setLang: (l: Lang, save?: boolean) => void;
  loadBoot: (silent?: boolean) => Promise<void>;
  loadMe: () => Promise<void>;
  setMe: (me: Me) => void;
  add: (line: CartLine) => void;
  setQty: (key: string, qty: number) => void;
  clearCart: () => void;
  setDraft: (p: Partial<Draft>) => void;
  toggleFav: (dishId: number) => void;
  toast: (text: string, tone?: Toast['tone']) => void;
}

const LS = 'lazzat:v1';
const saved = (() => {
  try {
    return JSON.parse(localStorage.getItem(LS) || '{}');
  } catch {
    return {};
  }
})();

export const lineKey = (dishId: number, options: Record<string, string[]>) =>
  `${dishId}|` +
  Object.keys(options)
    .sort()
    .filter((k) => options[k]?.length)
    .map((k) => `${k}:${[...options[k]].sort().join(',')}`)
    .join(';');

const defaultDraft: Draft = {
  type: 'delivery',
  address: { text: '' },
  tableNo: '',
  comment: '',
  cutlery: 0,
  payment: 'cash',
  promo: '',
  useBonus: false,
  name: '',
  phone: '',
  when: '',
};

const initialLang = (): Lang => {
  if (saved.lang === 'ru' || saved.lang === 'uz') return saved.lang;
  const code = tgUser()?.language_code || navigator.language || '';
  return code.toLowerCase().startsWith('ru') ? 'ru' : 'uz';
};

let favTimer = 0;
let toastSeq = 0;

export const useApp = create<AppState>((set, getState) => ({
  lang: initialLang(),
  boot: null,
  bootError: null,
  bootAt: 0,
  me: null,
  meState: 'idle',
  favs: Array.isArray(saved.favs) ? saved.favs : [],
  cart: Array.isArray(saved.cart) ? saved.cart : [],
  draft: { ...defaultDraft, ...(saved.draft || {}), promo: '', when: '' },
  toasts: [],

  setLang(l, save = true) {
    set({ lang: l });
    document.documentElement.lang = l;
    if (save && getState().me) void patch('/api/me', { lang: l }).catch(() => undefined);
  },

  async loadBoot(silent = false) {
    try {
      const boot = await get<Bootstrap>('/api/bootstrap');
      setAccent(boot.settings.accent);
      // drop cart lines whose dish disappeared from the menu
      const ids = new Set(boot.dishes.map((d) => d.id));
      set((s) => ({ boot, bootError: null, bootAt: Date.now(), cart: s.cart.filter((c) => ids.has(c.dishId)) }));
    } catch (e) {
      if (!silent) set({ bootError: e instanceof ApiError ? e.code : 'network' });
    }
  },

  async loadMe() {
    if (!inTelegram()) {
      set({ meState: 'guest' });
      return;
    }
    set({ meState: 'loading' });
    try {
      const me = await post<Me>('/api/me');
      getState().setMe(me);
      if (!saved.lang) getState().setLang(me.lang, false);
    } catch (e) {
      set({ meState: e instanceof ApiError && e.code === 'not_configured' ? 'guest' : 'error' });
    }
  },

  setMe(me) {
    set((s) => ({
      me,
      meState: 'ready',
      favs: me.favorites,
      draft: {
        ...s.draft,
        name: s.draft.name || [me.firstName, me.lastName].filter(Boolean).join(' '),
        phone: s.draft.phone || me.phone,
        address: s.draft.address?.text ? s.draft.address : me.addresses[0] || s.draft.address,
      },
    }));
  },

  add(line) {
    const key = lineKey(line.dishId, line.options);
    set((s) => {
      const i = s.cart.findIndex((c) => c.key === key);
      if (i >= 0) {
        const cart = [...s.cart];
        cart[i] = { ...cart[i], qty: Math.min(99, cart[i].qty + line.qty) };
        return { cart };
      }
      return { cart: [...s.cart, { ...line, key }] };
    });
    haptic.impact('light');
  },

  setQty(key, qty) {
    set((s) => ({
      cart: qty <= 0 ? s.cart.filter((c) => c.key !== key) : s.cart.map((c) => (c.key === key ? { ...c, qty: Math.min(99, qty) } : c)),
    }));
    haptic.select();
  },

  clearCart() {
    set((s) => ({ cart: [], draft: { ...s.draft, promo: '', useBonus: false, comment: '', when: '' } }));
  },

  setDraft(p) {
    set((s) => ({ draft: { ...s.draft, ...p } }));
  },

  toggleFav(dishId) {
    const has = getState().favs.includes(dishId);
    const favs = has ? getState().favs.filter((x) => x !== dishId) : [dishId, ...getState().favs];
    set({ favs });
    haptic.impact(has ? 'light' : 'medium');
    if (getState().me) {
      window.clearTimeout(favTimer);
      favTimer = window.setTimeout(() => void patch('/api/me', { favorites: getState().favs }).catch(() => undefined), 700);
    }
  },

  toast(text, tone = 'info') {
    const id = ++toastSeq;
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, tone }] }));
    if (tone === 'error') haptic.notify('error');
    else if (tone === 'ok') haptic.notify('success');
    window.setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), tone === 'error' ? 3600 : 2400);
  },
}));

// persist cart, draft, language and guest favourites
let persistTimer = 0;
useApp.subscribe((s) => {
  window.clearTimeout(persistTimer);
  persistTimer = window.setTimeout(() => {
    try {
      const { promo: _p, when: _w, ...draft } = s.draft;
      localStorage.setItem(LS, JSON.stringify({ lang: s.lang, cart: s.cart, draft, favs: s.me ? [] : s.favs }));
    } catch {
      /* storage full or blocked */
    }
  }, 250);
});

export const toast = (text: string, tone?: Toast['tone']) => useApp.getState().toast(text, tone);

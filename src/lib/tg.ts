// Thin, defensive wrapper around window.Telegram.WebApp.

type Any = any;
declare global {
  interface Window {
    Telegram?: { WebApp?: Any };
  }
}

export const WA = (): Any => window.Telegram?.WebApp;
export const inTelegram = () => Boolean(WA()?.initData);
export const initData = () => (WA()?.initData as string) || '';
export const atLeast = (v: string) => {
  try {
    return Boolean(WA()?.isVersionAtLeast?.(v));
  } catch {
    return false;
  }
};
export const platform = () => (WA()?.platform as string) || 'unknown';
export const startParam = (): string => WA()?.initDataUnsafe?.start_param || '';
export const tgUser = () => WA()?.initDataUnsafe?.user as
  | { id: number; first_name: string; last_name?: string; username?: string; photo_url?: string; language_code?: string }
  | undefined;

export const haptic = {
  impact(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft' = 'light') {
    if (atLeast('6.1')) WA().HapticFeedback.impactOccurred(style);
  },
  select() {
    if (atLeast('6.1')) WA().HapticFeedback.selectionChanged();
  },
  notify(type: 'success' | 'error' | 'warning') {
    if (atLeast('6.1')) WA().HapticFeedback.notificationOccurred(type);
  },
};

export const confirmDialog = (message: string): Promise<boolean> =>
  new Promise((resolve) => {
    if (atLeast('6.2')) WA().showConfirm(message, (ok: boolean) => resolve(Boolean(ok)));
    else resolve(window.confirm(message));
  });

export const alertDialog = (message: string): Promise<void> =>
  new Promise((resolve) => {
    if (atLeast('6.2')) WA().showAlert(message, () => resolve());
    else {
      window.alert(message);
      resolve();
    }
  });

export const openLink = (url: string) => {
  if (/^https:\/\/t\.me\//.test(url) && WA()?.openTelegramLink) return WA().openTelegramLink(url);
  if (WA()?.openLink) return WA().openLink(url);
  window.open(url, '_blank');
};

export const callPhone = (phone: string) => {
  const tel = `tel:${phone.replace(/[^\d+]/g, '')}`;
  // tel: links are opened by the OS; inside Telegram use a plain navigation
  window.location.href = tel;
};

export const requestContact = (): Promise<string | null> =>
  new Promise((resolve) => {
    if (!atLeast('6.9')) return resolve(null);
    try {
      WA().requestContact((ok: boolean, res: Any) => {
        if (!ok) return resolve(null);
        const phone = res?.responseUnsafe?.contact?.phone_number;
        resolve(phone ? String(phone) : '');
      });
    } catch {
      resolve(null);
    }
  });

export const getLocation = (): Promise<{ lat: number; lon: number } | null> =>
  new Promise((resolve) => {
    const lm = WA()?.LocationManager;
    const viaBrowser = () => {
      if (!navigator.geolocation) return resolve(null);
      navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => resolve(null),
        { enableHighAccuracy: true, timeout: 12000 },
      );
    };
    if (lm && atLeast('8.0')) {
      const go = () => {
        if (!lm.isLocationAvailable) return viaBrowser();
        lm.getLocation((loc: Any) => {
          if (loc) resolve({ lat: loc.latitude, lon: loc.longitude });
          else if (lm.isAccessRequested && !lm.isAccessGranted) {
            // let the user re-enable access in Telegram settings
            try {
              lm.openSettings();
            } catch {
              /* ignore */
            }
            resolve(null);
          } else resolve(null);
        });
      };
      if (lm.isInited) go();
      else lm.init(go);
      return;
    }
    viaBrowser();
  });

export const openInvoice = (url: string): Promise<'paid' | 'cancelled' | 'failed' | 'pending'> =>
  new Promise((resolve) => {
    if (!atLeast('6.1')) {
      openLink(url);
      return resolve('pending');
    }
    WA().openInvoice(url, (status: Any) => resolve(status));
  });

export const setClosingConfirmation = (on: boolean) => {
  if (!atLeast('6.2')) return;
  if (on) WA().enableClosingConfirmation();
  else WA().disableClosingConfirmation();
};

export const setChrome = (header: string, bg: string, bottom: string) => {
  const w = WA();
  if (!w) return;
  try {
    if (atLeast('6.1')) {
      w.setHeaderColor(header);
      w.setBackgroundColor(bg);
    }
    if (atLeast('7.10')) w.setBottomBarColor(bottom);
  } catch {
    /* older clients */
  }
};

// ───────── MainButton & BackButton managers ─────────

export interface MainButtonCfg {
  text: string;
  onClick: () => void;
  disabled?: boolean;
  loading?: boolean;
  color?: string;
  textColor?: string;
  shine?: boolean;
}

let mbCurrent: MainButtonCfg | null = null;
const mbListeners = new Set<() => void>();
let mbBound = false;
let lastApplied = '';

/** True when the native Telegram MainButton can be used (otherwise the app draws its own). */
export const hasNativeMainButton = () => inTelegram() && Boolean(WA()?.MainButton) && atLeast('6.1');

const mbClick = () => {
  const c = mbCurrent;
  if (c && !c.disabled && !c.loading) c.onClick();
};
export const clickMainButton = mbClick;

export const mainButtonTop = () => mbCurrent;
export const onMainButtonChange = (fn: () => void) => {
  mbListeners.add(fn);
  return () => {
    mbListeners.delete(fn);
  };
};

/** Shows (cfg) or hides (null) the bottom call-to-action button. */
export const setMainButton = (cfg: MainButtonCfg | null) => {
  mbCurrent = cfg;
  mbListeners.forEach((f) => f());
  if (!hasNativeMainButton()) return;
  const mb = WA().MainButton;
  if (!mbBound) {
    mb.onClick(mbClick);
    // colours come from the theme: repaint when Telegram switches day/night while the app is open
    WA().onEvent?.('themeChanged', () => {
      lastApplied = '';
      setMainButton(mbCurrent);
    });
    mbBound = true;
  }
  if (!cfg) {
    if (lastApplied !== 'hidden') {
      mb.hideProgress?.();
      mb.hide();
      lastApplied = 'hidden';
    }
    return;
  }
  const p = WA().themeParams || {};
  // without an explicit colour Telegram paints the button in its own theme colour, not the cafe's
  const css = (name: string) => document.documentElement.style.getPropertyValue(name).trim() || undefined;
  const params: Any = {
    text: cfg.text,
    color: cfg.disabled ? p.secondary_bg_color || '#e5e5ea' : cfg.color || css('--accent'),
    text_color: cfg.disabled ? p.hint_color || '#8e8e93' : cfg.textColor || css('--accent-text'),
    is_active: !cfg.disabled,
    is_visible: true,
  };
  if (atLeast('7.10')) params.has_shine_effect = Boolean(cfg.shine && !cfg.disabled && !cfg.loading);
  const key = JSON.stringify([params, Boolean(cfg.loading)]);
  if (key === lastApplied) return;
  lastApplied = key;
  mb.setParams(params);
  if (cfg.loading) mb.showProgress?.(false);
  else mb.hideProgress?.();
};

export const backButton = {
  bound: false,
  handler: null as null | (() => void),
  set(visible: boolean, handler: () => void) {
    const bb = WA()?.BackButton;
    this.handler = handler;
    if (!bb || !atLeast('6.1')) return;
    if (!this.bound) {
      bb.onClick(() => this.handler?.());
      this.bound = true;
    }
    if (visible) bb.show();
    else bb.hide();
  },
};

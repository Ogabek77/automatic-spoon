import { CircleAlert, CircleCheck, Info } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useApp } from '../lib/store';
import { clickMainButton, hasNativeMainButton, mainButtonTop, onMainButtonChange } from '../lib/tg';
import { Spinner, cx } from './ui';

export const Toasts = () => {
  const toasts = useApp((s) => s.toasts);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={cx('toast', `toast-${t.tone}`)}>
          {t.tone === 'ok' ? <CircleCheck size={18} /> : t.tone === 'error' ? <CircleAlert size={18} /> : <Info size={18} />}
          <span>{t.text}</span>
        </div>
      ))}
    </div>
  );
};

/** In a normal browser there is no Telegram MainButton, so draw an equivalent one. */
export const FallbackMainButton = () => {
  const [native] = useState(hasNativeMainButton);
  const cfg = useSyncExternalStore(onMainButtonChange, mainButtonTop);
  useEffect(() => {
    document.documentElement.classList.toggle('has-fab', !native && Boolean(cfg));
  }, [cfg, native]);
  if (native || !cfg) return null;
  return (
    <div className="fab-wrap">
      <button className={cx('fab', cfg.disabled && 'is-disabled')} disabled={cfg.disabled || cfg.loading} onClick={clickMainButton}>
        {cfg.loading ? <Spinner small /> : cfg.text}
      </button>
    </div>
  );
};

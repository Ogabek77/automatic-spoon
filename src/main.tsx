import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { applyTheme } from './lib/theme';
import { WA, atLeast } from './lib/tg';
import { useApp } from './lib/store';
import './styles/app.css';

const w = WA();
try {
  w?.ready?.();
  w?.expand?.();
  if (atLeast('7.7')) w.disableVerticalSwipes();
} catch {
  /* not inside Telegram */
}

applyTheme();
w?.onEvent?.('themeChanged', applyTheme);
window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);
document.documentElement.lang = useApp.getState().lang;
document.documentElement.classList.toggle('in-tg', Boolean(w?.initData));
if (w?.platform) document.documentElement.dataset.platform = w.platform;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

import { WA, setChrome } from './tg';

const hexToRgb = (hex: string): [number, number, number] | null => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  let h = m[1];
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const luminance = ([r, g, b]: [number, number, number]) => {
  const f = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

const rgba = (rgb: [number, number, number], a: number) => `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`;

let accent = '#FF6A00';
export const setAccent = (hex: string) => {
  if (hexToRgb(hex)) accent = hex;
  applyTheme();
};
export const getAccent = () => accent;
export const accentTextColor = () => {
  const rgb = hexToRgb(accent)!;
  return luminance(rgb) > 0.55 ? '#1a1a1a' : '#ffffff';
};

export const isDark = () => {
  const w = WA();
  if (w?.colorScheme) return w.colorScheme === 'dark';
  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
};

export const applyTheme = () => {
  const p = WA()?.themeParams || {};
  const dark = isDark();
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  const bg = p.secondary_bg_color || (dark ? '#0f0f11' : '#f2f2f6');
  const surface = p.section_bg_color || p.bg_color || (dark ? '#1c1c1f' : '#ffffff');
  const text = p.text_color || (dark ? '#f5f5f7' : '#111114');
  const hint = p.hint_color || (dark ? '#8d8d93' : '#8a8a90');
  const textRgb = hexToRgb(text) || [17, 17, 20];
  const accRgb = hexToRgb(accent)!;
  const mix = (a: [number, number, number], b: [number, number, number], t: number) =>
    `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(', ')})`;
  const ink = luminance(accRgb) > 0.3 && !dark ? mix(accRgb, [0, 0, 0], 0.28) : dark ? mix(accRgb, [255, 255, 255], 0.12) : accent;
  const vars: Record<string, string> = {
    '--bg': bg,
    '--surface': surface,
    '--surface-2': rgba(textRgb, dark ? 0.08 : 0.05),
    '--text': text,
    '--text-2': rgba(textRgb, dark ? 0.74 : 0.7),
    '--bg-rgb': (hexToRgb(bg) || (dark ? [15, 15, 17] : [242, 242, 246])).join(','),
    '--surface-rgb': (hexToRgb(surface) || (dark ? [28, 28, 31] : [255, 255, 255])).join(','),
    '--section-head': p.section_header_text_color || hint,
    '--hint': hint,
    '--link': p.link_color || accent,
    '--sep': rgba(textRgb, dark ? 0.12 : 0.08),
    '--sep-strong': rgba(textRgb, dark ? 0.24 : 0.16),
    '--accent-ink': ink,
    '--overlay': dark ? 'rgba(0,0,0,.6)' : 'rgba(10,10,15,.42)',
    '--accent': accent,
    '--accent-rgb': accRgb.join(','),
    '--accent-text': accentTextColor(),
    '--accent-soft': rgba(accRgb, dark ? 0.2 : 0.12),
    '--danger': p.destructive_text_color || '#ff3b30',
    '--shadow': dark ? 'none' : '0 1px 2px rgba(16,16,24,.04), 0 6px 20px rgba(16,16,24,.06)',
    '--shadow-lg': dark ? '0 10px 40px rgba(0,0,0,.5)' : '0 10px 40px rgba(16,16,24,.14)',
  };
  for (const [k, v] of Object.entries(vars)) root.style.setProperty(k, v);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg);
  setChrome(bg, bg, surface);
};

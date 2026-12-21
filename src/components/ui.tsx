import { ChevronLeft, ChevronRight, Minus, Plus, Star } from 'lucide-react';
import { forwardRef, useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { nav, useLayer, useNav } from '../lib/nav';
import { haptic, inTelegram } from '../lib/tg';

const cx = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ');
export { cx };

// ───────── buttons ─────────

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger' | 'danger-soft';
  size?: 'lg' | 'md' | 'sm';
  block?: boolean;
  loading?: boolean;
  icon?: ReactNode;
};

export const Btn = ({ variant = 'primary', size = 'md', block, loading, icon, className, children, onClick, disabled, ...rest }: BtnProps) => (
  <button
    {...rest}
    disabled={disabled || loading}
    className={cx('btn', `btn-${variant}`, `btn-${size}`, block && 'btn-block', loading && 'is-loading', className)}
    onClick={(e) => {
      haptic.impact('light');
      onClick?.(e);
    }}
  >
    {loading ? <Spinner small /> : icon}
    {children && <span>{children}</span>}
  </button>
);

export const IconBtn = ({ className, children, label, onClick, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button
    {...rest}
    aria-label={label}
    title={label}
    className={cx('icon-btn', className)}
    onClick={(e) => {
      haptic.impact('light');
      onClick?.(e);
    }}
  >
    {children}
  </button>
);

export const Spinner = ({ small }: { small?: boolean }) => <span className={cx('spinner', small && 'spinner-sm')} aria-hidden />;

// ───────── selection controls ─────────

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  className,
}: {
  value: T;
  options: { value: T; label: ReactNode; disabled?: boolean }[];
  onChange: (v: T) => void;
  className?: string;
}) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  return (
    <div className={cx('seg', className)} role="tablist" style={{ ['--n' as string]: options.length, ['--i' as string]: idx }}>
      <span className="seg-thumb" aria-hidden />
      {options.map((o) => (
        <button
          key={o.value}
          role="tab"
          aria-selected={o.value === value}
          disabled={o.disabled}
          className={cx('seg-item', o.value === value && 'is-on')}
          onClick={() => {
            if (o.value === value) return;
            haptic.select();
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const Chip = ({ on, children, onClick, className }: { on?: boolean; children: ReactNode; onClick?: () => void; className?: string }) => (
  <button
    className={cx('chip', on && 'is-on', className)}
    onClick={() => {
      haptic.select();
      onClick?.();
    }}
  >
    {children}
  </button>
);

export const Switch = ({ on, onChange, disabled, label }: { on: boolean; onChange: (v: boolean) => void; disabled?: boolean; label?: string }) => (
  <button
    role="switch"
    aria-checked={on}
    aria-label={label}
    disabled={disabled}
    className={cx('switch', on && 'is-on')}
    onClick={(e) => {
      e.stopPropagation();
      haptic.select();
      onChange(!on);
    }}
  >
    <span />
  </button>
);

export const Stepper = ({
  value,
  onChange,
  min = 0,
  max = 99,
  size = 'md',
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) => (
  <div className={cx('stepper', `stepper-${size}`, className)} onClick={(e) => e.stopPropagation()}>
    <button aria-label="−" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>
      <Minus size={size === 'lg' ? 20 : 16} strokeWidth={2.6} />
    </button>
    <span className="stepper-val" key={value}>
      {value}
    </span>
    <button aria-label="+" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>
      <Plus size={size === 'lg' ? 20 : 16} strokeWidth={2.6} />
    </button>
  </div>
);

export const Radio = ({ on }: { on: boolean }) => <span className={cx('radio', on && 'is-on')} aria-hidden />;
export const Check = ({ on }: { on: boolean }) => (
  <span className={cx('check', on && 'is-on')} aria-hidden>
    <svg viewBox="0 0 16 16" width="12" height="12">
      <path d="M3.5 8.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  </span>
);

// ───────── form fields ─────────

export const Field = ({ label, hint, error, children, className }: { label?: ReactNode; hint?: ReactNode; error?: string | null; children: ReactNode; className?: string }) => (
  <label className={cx('field', error && 'has-error', className)}>
    {label && <span className="field-label">{label}</span>}
    {children}
    {error ? <span className="field-error">{error}</span> : hint ? <span className="field-hint">{hint}</span> : null}
  </label>
);

export const Input = forwardRef<HTMLInputElement, Omit<InputHTMLAttributes<HTMLInputElement>, 'prefix'> & { prefix?: ReactNode; suffix?: ReactNode }>(
  ({ prefix, suffix, className, ...rest }, ref) => (
    <span className={cx('input', className)}>
      {prefix && <span className="input-affix">{prefix}</span>}
      <input ref={ref} {...rest} />
      {suffix && <span className="input-affix">{suffix}</span>}
    </span>
  ),
);

/** Grows with its text (up to 320px) so nothing hides behind an inner scrollbar. */
export const TextArea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(({ className, value, ...rest }, ref) => {
  const inner = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = inner.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 320)}px`;
  }, [value]);
  return (
    <span className={cx('input input-area', className)}>
      <textarea
        ref={(el) => {
          inner.current = el;
          if (typeof ref === 'function') ref(el);
          else if (ref) ref.current = el;
        }}
        rows={3}
        value={value}
        {...rest}
      />
    </span>
  );
});

export const MoneyInput = ({ value, onChange, placeholder, suffix }: { value: number | null; onChange: (v: number | null) => void; placeholder?: string; suffix?: string }) => {
  const fmt = (n: number | null) => (n === null || Number.isNaN(n) ? '' : String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' '));
  return (
    <Input
      inputMode="numeric"
      value={fmt(value)}
      placeholder={placeholder}
      suffix={suffix}
      onChange={(e) => {
        const d = e.target.value.replace(/\D/g, '').slice(0, 10);
        onChange(d ? Number(d) : null);
      }}
    />
  );
};

// ───────── lists ─────────

export const Section = ({ title, footer, children, className, inset = true }: { title?: ReactNode; footer?: ReactNode; children: ReactNode; className?: string; inset?: boolean }) => (
  <section className={cx('section', inset && 'section-inset', className)}>
    {title && <h3 className="section-title">{title}</h3>}
    <div className="section-body">{children}</div>
    {footer && <p className="section-footer">{footer}</p>}
  </section>
);

export const Row = ({
  icon,
  iconBg,
  title,
  subtitle,
  value,
  right,
  chevron,
  onClick,
  danger,
  className,
  multiline,
}: {
  icon?: ReactNode;
  iconBg?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  value?: ReactNode;
  right?: ReactNode;
  chevron?: boolean;
  onClick?: () => void;
  danger?: boolean;
  className?: string;
  multiline?: boolean;
}) => {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      className={cx('row', onClick && 'row-tap', danger && 'row-danger', multiline && 'row-multi', className)}
      onClick={
        onClick
          ? () => {
              haptic.impact('light');
              onClick();
            }
          : undefined
      }
    >
      {icon && (
        <span className="row-icon" style={iconBg ? { background: iconBg, color: '#fff' } : undefined}>
          {icon}
        </span>
      )}
      <span className="row-main">
        <span className="row-title">{title}</span>
        {subtitle && <span className="row-sub">{subtitle}</span>}
      </span>
      {value !== undefined && <span className="row-value">{value}</span>}
      {right}
      {chevron && <ChevronRight className="row-chev" size={18} />}
    </Tag>
  );
};

// ───────── feedback ─────────

export const Skeleton = ({ w, h = 14, r = 8, className }: { w?: number | string; h?: number | string; r?: number; className?: string }) => (
  <span className={cx('skel', className)} style={{ width: w, height: h, borderRadius: r }} />
);

export const Empty = ({ emoji, title, text, action }: { emoji: string; title: ReactNode; text?: ReactNode; action?: ReactNode }) => (
  <div className="empty">
    <div className="empty-emoji">{emoji}</div>
    <div className="empty-title">{title}</div>
    {text && <div className="empty-text">{text}</div>}
    {action && <div className="empty-action">{action}</div>}
  </div>
);

export const Pill = ({ tone = 'gray', children, className }: { tone?: 'accent' | 'green' | 'red' | 'gray' | 'amber' | 'blue'; children: ReactNode; className?: string }) => (
  <span className={cx('pill', `pill-${tone}`, className)}>{children}</span>
);

export const Stars = ({ value, size = 14 }: { value: number; size?: number }) => (
  <span className="stars" aria-label={`${value.toFixed(1)} / 5`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} size={size} className={i <= Math.round(value) ? 'on' : ''} fill="currentColor" strokeWidth={0} />
    ))}
  </span>
);

export const StarInput = ({ value, onChange }: { value: number; onChange: (v: number) => void }) => (
  <span className="star-input">
    {[1, 2, 3, 4, 5].map((i) => (
      <button
        key={i}
        aria-label={`${i}`}
        className={i <= value ? 'on' : ''}
        onClick={() => {
          haptic.impact(i >= 4 ? 'medium' : 'light');
          onChange(i);
        }}
      >
        <Star size={34} fill="currentColor" strokeWidth={0} />
      </button>
    ))}
  </span>
);

// ───────── page chrome ─────────

export const PageHeader = ({ title, subtitle, right, large = true }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; large?: boolean }) => {
  const depth = useNav((s) => s.layers.filter((l) => l.kind === 'page' && l.state !== 'exit').length);
  const { kind } = useLayer();
  const showBack = !inTelegram() && kind === 'page' && depth > 1;
  return (
    <header className={cx('ph', large && 'ph-large')}>
      {showBack && (
        <button className="ph-back" onClick={() => nav.back()} aria-label="Orqaga">
          <ChevronLeft size={26} />
        </button>
      )}
      <div className="ph-text">
        <h1 className="ph-title">{title}</h1>
        {subtitle && <div className="ph-sub">{subtitle}</div>}
      </div>
      {right && <div className="ph-right">{right}</div>}
    </header>
  );
};

export const Avatar = ({ src, name, size = 40 }: { src?: string; name: string; size?: number }) => {
  const [ok, setOk] = useState(Boolean(src));
  useEffect(() => setOk(Boolean(src)), [src]);
  const letters =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join('') || '•';
  return (
    <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.4 }}>
      {ok && src ? <img src={src} alt="" onError={() => setOk(false)} /> : letters}
    </span>
  );
};

export const Price = ({ value, old, lang }: { value: string; old?: string | null; lang?: string }) => (
  <span className="price" lang={lang}>
    <b>{value}</b>
    {old && <s>{old}</s>}
  </span>
);

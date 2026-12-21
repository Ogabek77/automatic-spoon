import { X } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { useLayer, useNav } from '../lib/nav';
import { useScroller } from '../Stack';
import { haptic } from '../lib/tg';
import { cx } from './ui';

/** Bottom sheet chrome: grab handle, optional title, scrollable body. Drag the handle down to close. */
export const SheetFrame = ({
  title,
  children,
  footer,
  className,
  hero,
}: {
  title?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  className?: string;
  hero?: boolean;
}) => {
  const { id } = useLayer();
  const scroller = useScroller();
  const close = () => useNav.getState().close(id);
  const [dy, setDy] = useState(0);
  const start = useRef<{ y: number; t: number } | null>(null);

  const onDown = (e: React.PointerEvent) => {
    start.current = { y: e.clientY, t: performance.now() };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!start.current) return;
    setDy(Math.max(0, e.clientY - start.current.y));
  };
  const onUp = (e: React.PointerEvent) => {
    if (!start.current) return;
    const d = Math.max(0, e.clientY - start.current.y);
    const v = d / Math.max(1, performance.now() - start.current.t);
    start.current = null;
    if (d > 120 || (d > 30 && v > 0.6)) {
      // keep the dragged offset: the exit animation continues from where the finger let go
      haptic.impact('light');
      close();
      return;
    }
    setDy(0);
  };

  return (
    <div className={cx('sh-panel', hero && 'sh-hero', className)} style={dy ? { transform: `translate3d(0, ${dy}px, 0)`, transition: 'none' } : undefined}>
      <div className="sh-grab" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <span className="sh-handle" />
        {title && <div className="sh-title">{title}</div>}
      </div>
      <button className="sh-close" aria-label="Yopish" onClick={close}>
        <X size={18} strokeWidth={2.5} />
      </button>
      <div className="sh-body" ref={scroller}>
        {children}
      </div>
      {footer && <div className="sh-footer">{footer}</div>}
    </div>
  );
};

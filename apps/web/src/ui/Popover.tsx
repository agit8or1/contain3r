import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from './Icons';

/** A button that opens a menu or a small panel under it; closes on a click outside or Escape. */
export function Popover({ id, label, title, icon, text, caret, align = 'left', role = 'menu', className = 'btn', children }: { id: string; label: string; title?: string; icon?: string; text?: ReactNode; caret?: boolean; align?: 'left' | 'right'; role?: 'menu' | 'dialog'; className?: string; children: (close: () => void) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: Event) => !box.current?.contains(e.target as Node) && setOpen(false);
    const esc = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      setOpen(false);
      btn.current?.focus();
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc, true);
    box.current?.querySelector<HTMLElement>('.pop button, .pop input, .pop select')?.focus();
    return () => {
      document.removeEventListener('pointerdown', out);
      document.removeEventListener('keydown', esc, true);
    };
  }, [open]);
  return (
    <div className="menu" ref={box}>
      <button ref={btn} type="button" className={className} id={id} aria-label={label} title={title ?? label} aria-haspopup={role} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {icon && <Icon name={icon} />}
        {text !== undefined && <span className="lbl">{text}</span>}
        {caret && <Icon name="down" />}
      </button>
      {open && (
        <div className={`menu-list pop${align === 'right' ? ' right' : ''}`} role={role} aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

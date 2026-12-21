import { useEffect, useRef, useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

export interface ActionMenuItem {
  id: string;
  label: string;
  icon?: React.ReactNode;
  disabled?: boolean;
  danger?: boolean;
  separatorBefore?: boolean;
  onSelect: () => void;
}

interface ActionMenuProps {
  label?: string;
  title?: string;
  items: ActionMenuItem[];
  compact?: boolean;
}

export function ActionMenu({
  label,
  title = 'Aksi lainnya',
  items,
  compact = true,
}: ActionMenuProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    const onPointerDown = (e: PointerEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', onPointerDown);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={wrapRef} className="action-menu-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`btn ${compact ? 'btn-sm' : ''} ${label ? '' : 'btn-icon'} btn-ghost ${
          open ? 'menu-open' : ''
        }`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={label ? undefined : title}
        title={title}
        onClick={() => setOpen((prev) => !prev)}
      >
        <MoreHorizontal size={14} strokeWidth={1.75} />
        {label && <span>{label}</span>}
      </button>

      {open && (
        <div className="action-menu-popover" role="menu">
          {items.map((item) => (
            <div key={item.id}>
              {item.separatorBefore && <div className="action-menu-sep" role="separator" />}
              <button
                type="button"
                role="menuitem"
                className={`action-menu-item ${item.danger ? 'danger' : ''}`}
                disabled={item.disabled}
                onClick={() => {
                  setOpen(false);
                  item.onSelect();
                }}
              >
                {item.icon && <span className="action-menu-icon">{item.icon}</span>}
                <span>{item.label}</span>
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

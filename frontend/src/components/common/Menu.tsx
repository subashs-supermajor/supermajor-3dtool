import React, { useEffect, useRef, useState } from 'react';
import { MenuItem } from '../../types';

interface MenuProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  items: MenuItem[];
  align?: 'left' | 'right';
  onClose: () => void;
}

export const Menu: React.FC<MenuProps> = ({ isOpen, anchorEl, items, align = 'left', onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number }>({ x: -9999, y: -9999 });

  useEffect(() => {
    if (!isOpen || !anchorEl || !menuRef.current) return;

    const r = anchorEl.getBoundingClientRect();
    const mr = menuRef.current.getBoundingClientRect();

    let x = align === 'right' ? r.right - mr.width : r.left;
    x = Math.min(Math.max(8, x), window.innerWidth - mr.width - 8);

    let y = r.bottom + 6;
    if (y + mr.height > window.innerHeight - 8) {
      y = r.top - mr.height - 6;
    }
    if (y < 8) y = 8;

    setCoords({ x, y });
  }, [isOpen, anchorEl, align, items]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        menuRef.current &&
        !menuRef.current.contains(e.target as Node) &&
        anchorEl &&
        !anchorEl.contains(e.target as Node)
      ) {
        onClose();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, anchorEl, onClose]);

  if (!isOpen) return null;

  return (
    <div
      ref={menuRef}
      className="menu open"
      style={{ left: `${coords.x}px`, top: `${coords.y}px` }}
      onClick={(e) => e.stopPropagation()}
    >
      {items.map((item, index) => {
        if (item.sep) {
          return <div key={`sep-${index}`} className="msep" />;
        }
        if (item.content) {
          return <React.Fragment key={`content-${index}`}>{item.content}</React.Fragment>;
        }
        if (item.label) {
          return (
            <div key={`label-${index}`} className="mlabel">
              {item.label}
            </div>
          );
        }
        return (
          <button
            key={`item-${index}`}
            className={`mi ${item.danger ? 'danger' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onClose();
              item.run?.();
            }}
          >
            {item.icon}
            <span>{item.text}</span>
            {item.key && <span className="k">{item.key}</span>}
          </button>
        );
      })}
    </div>
  );
};

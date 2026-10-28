import React, { useEffect, useRef, useState } from 'react';

interface FlyoutProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  children: React.ReactNode;
  onClose: () => void;
  /** Extra class appended to the panel, e.g. to widen it for a specific flyout. */
  className?: string;
}

export const Flyout: React.FC<FlyoutProps> = ({ isOpen, anchorEl, children, onClose, className }) => {
  const flyoutRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ x: number; y: number }>({ x: -9999, y: -9999 });

  useEffect(() => {
    if (!isOpen || !anchorEl || !flyoutRef.current) return;

    const r = anchorEl.getBoundingClientRect();
    const fr = flyoutRef.current.getBoundingClientRect();

    let x = r.left - fr.width - 10;
    if (x < 8) x = r.right + 10;

    let y = r.top - 8;
    if (y + fr.height > window.innerHeight - 8) {
      y = window.innerHeight - fr.height - 8;
    }
    if (y < 8) y = 8;

    setCoords({ x, y });
  }, [isOpen, anchorEl]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (
        flyoutRef.current &&
        !flyoutRef.current.contains(e.target as Node) &&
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
      ref={flyoutRef}
      className={`flyout open${className ? ` ${className}` : ''}`}
      style={{ left: `${coords.x}px`, top: `${coords.y}px` }}
    >
      {children}
    </div>
  );
};

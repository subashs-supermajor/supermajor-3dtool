import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

interface FlyoutProps {
  isOpen: boolean;
  anchorEl: HTMLElement | null;
  children: React.ReactNode;
  onClose: () => void;
  /** Extra class appended to the panel, e.g. to widen it for a specific flyout. */
  className?: string;
}

/** Space kept between the flyout and the window edges / its anchor. */
const EDGE = 8;
const GAP = 10;
/** Below this window width the flyout becomes a bottom sheet across the screen. */
const SHEET_BREAKPOINT = 640;

type Placement = { x: number; y: number; sheet: boolean };

/**
 * A panel that opens beside the control that opened it (to its left when there
 * is room, otherwise to its right) and stays inside the window. It follows the
 * window and the anchor when either resizes or scrolls, and when its own
 * content changes height. Its size comes from CSS (.flyout and its modifiers),
 * which scales with the window.
 */
export const Flyout: React.FC<FlyoutProps> = ({ isOpen, anchorEl, children, onClose, className }) => {
  const flyoutRef = useRef<HTMLDivElement>(null);
  const [place, setPlace] = useState<Placement>({ x: -9999, y: -9999, sheet: false });

  const reposition = useCallback(() => {
    const el = flyoutRef.current;
    if (!el || !anchorEl) return;
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (vw < SHEET_BREAKPOINT) {
      setPlace((p) => (p.sheet ? p : { x: 0, y: 0, sheet: true }));
      return;
    }

    const r = anchorEl.getBoundingClientRect();
    const fw = el.offsetWidth;
    const fh = el.offsetHeight;

    // Prefer the left of the anchor (the inspectors sit on the right edge),
    // then the right, then wherever it fits inside the window.
    let x = r.left - fw - GAP;
    if (x < EDGE) x = r.right + GAP;
    if (x + fw > vw - EDGE) x = vw - fw - EDGE;
    if (x < EDGE) x = EDGE;

    let y = r.top - EDGE;
    if (y + fh > vh - EDGE) y = vh - fh - EDGE;
    if (y < EDGE) y = EDGE;

    const nx = Math.round(x);
    const ny = Math.round(y);
    setPlace((p) => (p.x === nx && p.y === ny && !p.sheet ? p : { x: nx, y: ny, sheet: false }));
  }, [anchorEl]);

  // First placement before paint, so the panel never flashes at a stale spot.
  useLayoutEffect(() => {
    if (!isOpen) return;
    reposition();
  }, [isOpen, reposition]);

  // Follow window resizes, scrolling (any scroll container moves the anchor),
  // and size changes of the panel's content or of the anchor.
  useEffect(() => {
    if (!isOpen) return;
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(reposition);
    };
    window.addEventListener('resize', schedule);
    window.addEventListener('scroll', schedule, true);
    window.visualViewport?.addEventListener('resize', schedule);
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(schedule);
      if (flyoutRef.current) ro.observe(flyoutRef.current);
      if (anchorEl) ro.observe(anchorEl);
    }
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', schedule);
      window.removeEventListener('scroll', schedule, true);
      window.visualViewport?.removeEventListener('resize', schedule);
      ro?.disconnect();
    };
  }, [isOpen, anchorEl, reposition]);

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
      className={`flyout open${place.sheet ? ' flyout--sheet' : ''}${className ? ` ${className}` : ''}`}
      style={place.sheet ? undefined : { left: `${place.x}px`, top: `${place.y}px` }}
    >
      {children}
    </div>
  );
};

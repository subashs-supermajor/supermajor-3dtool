import { useEffect, useState } from 'react';

/** Size of the 3D viewport on screen, used to preview export pixel sizes. */
export function useViewportSize() {
  const read = () => {
    const el = document.querySelector('.stage .well') as HTMLElement | null;
    return { w: el?.clientWidth || window.innerWidth, h: el?.clientHeight || window.innerHeight };
  };
  const [size, setSize] = useState(read);
  useEffect(() => {
    const el = document.querySelector('.stage .well') as HTMLElement | null;
    const update = () => setSize(read());
    window.addEventListener('resize', update);
    const ro = el && typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
    if (el && ro) ro.observe(el);
    return () => {
      window.removeEventListener('resize', update);
      ro?.disconnect();
    };
  }, []);
  return size;
}

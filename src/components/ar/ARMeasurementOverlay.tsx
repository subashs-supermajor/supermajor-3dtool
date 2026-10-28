/**
 * Width / height dimension lines around a model inside <model-viewer>.
 *
 * Must be rendered as a child of the <model-viewer> element: the anchors are
 * model-viewer hotspots, so they follow the model in the 3D preview AND in a
 * WebXR session (model-viewer projects hotspots with the XR camera). Line
 * endpoints are read with queryHotspot() each frame while visible — no React
 * re-renders in the loop.
 *
 * Labels always show the product's spec dimensions; the anchors come from the
 * model's bounding box, which the page has already scaled to true size.
 */
import React, { useEffect, useRef, useState } from 'react';
import { ProductDimensionsCm, formatCm } from '../../services/ar/dimensions';

interface ARMeasurementOverlayProps {
  mvRef: React.RefObject<HTMLElement>;
  dims: ProductDimensionsCm;
  visible: boolean;
  /** Changes whenever the model (re)loads, so the anchors are recomputed. */
  modelKey: string | number;
}

type Vec = { x: number; y: number; z: number };
interface Anchors {
  w0: Vec;
  w1: Vec;
  wl: Vec;
  h0: Vec;
  h1: Vec;
  hl: Vec;
}

const pos = (v: Vec) => `${v.x.toFixed(4)}m ${v.y.toFixed(4)}m ${v.z.toFixed(4)}m`;
const TICK = 7;

export const ARMeasurementOverlay: React.FC<ARMeasurementOverlayProps> = ({ mvRef, dims, visible, modelKey }) => {
  const [anchors, setAnchors] = useState<Anchors | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const mv = mvRef.current as any;
    if (!mv?.getDimensions || !mv.loaded) {
      setAnchors(null);
      return;
    }
    const size: Vec = mv.getDimensions();
    const c: Vec = mv.getBoundingBoxCenter();
    const min = { x: c.x - size.x / 2, y: c.y - size.y / 2, z: c.z - size.z / 2 };
    const max = { x: c.x + size.x / 2, y: c.y + size.y / 2, z: c.z + size.z / 2 };
    const pad = Math.max(size.x, size.z) * 0.06;
    setAnchors({
      // Width runs along the front, just above the floor.
      w0: { x: min.x, y: min.y + 0.005, z: max.z + pad },
      w1: { x: max.x, y: min.y + 0.005, z: max.z + pad },
      wl: { x: c.x, y: min.y + 0.005, z: max.z + pad },
      // Height stands just off the right-hand side.
      h0: { x: max.x + pad, y: min.y, z: c.z },
      h1: { x: max.x + pad, y: max.y, z: c.z },
      hl: { x: max.x + pad, y: c.y, z: c.z },
    });
  }, [mvRef, modelKey]);

  useEffect(() => {
    const mv = mvRef.current as any;
    const svg = svgRef.current;
    if (!visible || !anchors || !mv || !svg) return;
    const lines = svg.querySelectorAll<SVGLineElement>('line');
    let raf = 0;
    const set = (el: SVGLineElement, x1: number, y1: number, x2: number, y2: number) => {
      el.setAttribute('x1', String(x1));
      el.setAttribute('y1', String(y1));
      el.setAttribute('x2', String(x2));
      el.setAttribute('y2', String(y2));
    };
    const draw = () => {
      const q = (n: string) => mv.queryHotspot?.(`hotspot-arx-${n}`)?.canvasPosition;
      const [a, b, c, d] = [q('w0'), q('w1'), q('h0'), q('h1')];
      if (a && b && c && d) {
        svg.style.visibility = 'visible';
        // Main line + perpendicular end ticks for each dimension.
        const pairs: Array<[any, any]> = [[a, b], [c, d]];
        pairs.forEach(([p, r], i) => {
          const dx = r.x - p.x;
          const dy = r.y - p.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = (-dy / len) * TICK;
          const ny = (dx / len) * TICK;
          set(lines[i * 3], p.x, p.y, r.x, r.y);
          set(lines[i * 3 + 1], p.x - nx, p.y - ny, p.x + nx, p.y + ny);
          set(lines[i * 3 + 2], r.x - nx, r.y - ny, r.x + nx, r.y + ny);
        });
      } else {
        svg.style.visibility = 'hidden';
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [visible, anchors, mvRef]);

  if (!anchors) return null;
  const hidden = !visible;

  return (
    <>
      <svg ref={svgRef} className="arx-dim-svg" aria-hidden="true" style={{ display: hidden ? 'none' : undefined }}>
        {Array.from({ length: 6 }, (_, i) => (
          <line key={i} stroke="#fff" strokeWidth={1.5} strokeLinecap="round" />
        ))}
      </svg>
      {(['w0', 'w1', 'h0', 'h1'] as const).map((k) => (
        <div key={k} slot={`hotspot-arx-${k}`} className="arx-hotspot" data-position={pos(anchors[k])} aria-hidden="true" />
      ))}
      <div slot="hotspot-arx-wl" className="arx-hotspot" data-position={pos(anchors.wl)} style={{ display: hidden ? 'none' : undefined }}>
        <span className="arx-dim-label" aria-label={`Width ${formatCm(dims.width)}`}>
          {formatCm(dims.width)}
        </span>
      </div>
      <div slot="hotspot-arx-hl" className="arx-hotspot" data-position={pos(anchors.hl)} style={{ display: hidden ? 'none' : undefined }}>
        <span className="arx-dim-label" aria-label={`Height ${formatCm(dims.height)}`}>
          {formatCm(dims.height)}
        </span>
      </div>
    </>
  );
};

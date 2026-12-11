import React, { useEffect, useRef, useState } from 'react';
import { Box, CircleDot, Triangle } from 'lucide-react';
import { getThreeScene } from '../../utils/explodeModel';
import { isNonModelMesh } from '../../utils/sceneMeshFilter';

/**
 * Orientation gizmo for the editor's 3D area (bottom left), like Vectary's:
 * the X / Y / Z axes turn with the camera; hovering an axis end colours that
 * axis and names the view it gives, clicking it looks along the axis, and
 * dragging on the gizmo orbits. Below it: the view name and the model's
 * vertex / triangle / mesh counts.
 *
 * Shown Z-up (X right, Y away, Z up), as design tools label it. The viewer is
 * Y-up, so: shown X = viewer X, shown Y = viewer -Z, shown Z = viewer Y.
 */

interface AxisGizmoProps {
  /** The editor's <model-viewer>. */
  getViewer: () => any;
  /** Move the camera to an orbit such as "90deg 90deg 120%". */
  onSnap: (orbit: string) => void;
}

type Vec3 = [number, number, number];
type AxisId = 'x' | 'y' | 'z';

interface AxisEnd {
  axis: AxisId;
  positive: boolean;
  dir: Vec3;
  orbit: string;
  view: string;
}

const ENDS: AxisEnd[] = [
  { axis: 'x', positive: true, dir: [1, 0, 0], orbit: '90deg 90deg 120%', view: 'Right' },
  { axis: 'x', positive: false, dir: [-1, 0, 0], orbit: '-90deg 90deg 120%', view: 'Left' },
  { axis: 'y', positive: true, dir: [0, 0, -1], orbit: '180deg 90deg 120%', view: 'Back' },
  { axis: 'y', positive: false, dir: [0, 0, 1], orbit: '0deg 90deg 120%', view: 'Front' },
  { axis: 'z', positive: true, dir: [0, 1, 0], orbit: '0deg 0deg 120%', view: 'Top' },
  { axis: 'z', positive: false, dir: [0, -1, 0], orbit: '0deg 180deg 120%', view: 'Bottom' },
];

const SIZE = 96;
const C = SIZE / 2;
const LEN = 30;
const LABEL_R = 9;
const DOT_R = 5;

/** Screen position (y down) and depth (toward the camera) of a viewer-space direction. */
const project = (v: Vec3, theta: number, phi: number) => {
  const right: Vec3 = [Math.cos(theta), 0, -Math.sin(theta)];
  const up: Vec3 = [-Math.cos(phi) * Math.sin(theta), Math.sin(phi), -Math.cos(phi) * Math.cos(theta)];
  const toCam: Vec3 = [Math.sin(phi) * Math.sin(theta), Math.cos(phi), Math.sin(phi) * Math.cos(theta)];
  const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  return { x: C + dot(v, right) * LEN, y: C - dot(v, up) * LEN, depth: dot(v, toCam) };
};

const countModel = (mv: any) => {
  const scene = mv && getThreeScene(mv);
  if (!scene) return null;
  let vertices = 0;
  let triangles = 0;
  let meshes = 0;
  scene.traverse?.((o: any) => {
    if (!o.isMesh || isNonModelMesh(o) || !o.geometry?.attributes?.position) return;
    const pos = o.geometry.attributes.position.count;
    meshes += 1;
    vertices += pos;
    triangles += Math.floor((o.geometry.index ? o.geometry.index.count : pos) / 3);
  });
  return meshes ? { vertices, triangles, meshes } : null;
};

export const AxisGizmo: React.FC<AxisGizmoProps> = ({ getViewer, onSnap }) => {
  const [orbit, setOrbit] = useState({ theta: (28 * Math.PI) / 180, phi: (74 * Math.PI) / 180 });
  const [hovered, setHovered] = useState<AxisEnd | null>(null);
  const [stats, setStats] = useState<{ vertices: number; triangles: number; meshes: number } | null>(null);
  const dragRef = useRef<{ x: number; y: number; theta: number; phi: number; radius: number; moved: boolean } | null>(null);

  // Follow the camera, and count the model whenever one loads.
  useEffect(() => {
    let mv: any = null;
    let raf = 0;
    const read = () => {
      raf = 0;
      const o = mv?.getCameraOrbit?.();
      if (o && Number.isFinite(o.theta) && Number.isFinite(o.phi)) setOrbit({ theta: o.theta, phi: o.phi });
    };
    const onChange = () => {
      if (!raf) raf = requestAnimationFrame(read);
    };
    let counted = false;
    const onLoad = () => {
      const next = countModel(mv);
      counted = !!next;
      setStats(next);
    };
    // The viewer is replaced when another model loads; re-attach when it changes.
    // Its 'load' can fire before re-attaching, so a loaded but uncounted model is
    // counted on the next check too.
    const attach = () => {
      const next = getViewer();
      if (next === mv) {
        if (!counted && mv?.loaded) onLoad();
        return;
      }
      counted = false;
      mv?.removeEventListener('camera-change', onChange);
      mv?.removeEventListener('load', onLoad);
      mv = next;
      mv?.addEventListener('camera-change', onChange);
      mv?.addEventListener('load', onLoad);
      onChange();
      // A new viewer with nothing loaded yet (or an empty one after the model
      // was deleted) must not keep showing the old model's counts.
      if (mv?.loaded) onLoad();
      else setStats(null);
    };
    attach();
    const poll = window.setInterval(attach, 1000);
    return () => {
      window.clearInterval(poll);
      if (raf) cancelAnimationFrame(raf);
      mv?.removeEventListener('camera-change', onChange);
      mv?.removeEventListener('load', onLoad);
    };
  }, [getViewer]);

  const drawn = ENDS.map((e) => ({ ...e, ...project(e.dir, orbit.theta, orbit.phi) }));

  /** The axis end under the pointer, if any. */
  const endAt = (e: React.PointerEvent): AxisEnd | null => {
    const r = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
    const px = e.clientX - r.left;
    const py = e.clientY - r.top;
    // Of the ends under the pointer, the one nearest the camera (it is drawn on top).
    const under = drawn
      .filter((d) => Math.hypot(px - d.x, py - d.y) <= (d.positive ? LABEL_R : DOT_R) + 3)
      .sort((a, b) => b.depth - a.depth)[0];
    return under ? ENDS.find((x) => x.axis === under.axis && x.positive === under.positive) || null : null;
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    const o = getViewer()?.getCameraOrbit?.();
    if (!o) return;
    dragRef.current = { x: e.clientX, y: e.clientY, theta: o.theta, phi: o.phi, radius: o.radius, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    const d = dragRef.current;
    if (!d) {
      const end = endAt(e);
      if (end !== hovered) setHovered(end);
      return;
    }
    const dx = e.clientX - d.x;
    const dy = e.clientY - d.y;
    if (!d.moved && Math.hypot(dx, dy) < 3) return;
    d.moved = true;
    setHovered(null);
    const mv = getViewer();
    if (!mv) return;
    const theta = d.theta - dx * 0.012;
    const phi = Math.min(Math.PI - 0.01, Math.max(0.01, d.phi - dy * 0.012));
    mv.cameraOrbit = `${theta}rad ${phi}rad ${d.radius}m`;
    mv.jumpCameraToGoal?.();
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    const d = dragRef.current;
    dragRef.current = null;
    (e.currentTarget as Element).releasePointerCapture?.(e.pointerId);
    if (!d || d.moved) return;
    const end = endAt(e);
    if (end) onSnap(end.orbit);
  };

  // Back to front, so nearer ends sit on top.
  const order = [...drawn].sort((a, b) => a.depth - b.depth);
  const isHot = (axis: AxisId) => hovered?.axis === axis;
  const fmt = (n: number) => n.toLocaleString('en-US').replace(/,/g, '');

  return (
    <div className="agz-wrap" onClick={(e) => e.stopPropagation()}>
      <svg
        className={`agz ${hovered ? 'agz--hover' : ''}`}
        width={SIZE}
        height={SIZE}
        viewBox={`0 0 ${SIZE} ${SIZE}`}
        role="img"
        aria-label="View orientation. Click an axis to look along it, drag to orbit."
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerLeave={() => !dragRef.current && setHovered(null)}
        onPointerCancel={() => (dragRef.current = null)}
      >
        <title>Click an axis to look along it, drag to orbit</title>
        {/* Lines first, ends on top. */}
        {(['x', 'y', 'z'] as AxisId[]).map((axis) => {
          const pos = drawn.find((d) => d.axis === axis && d.positive)!;
          const neg = drawn.find((d) => d.axis === axis && !d.positive)!;
          return (
            <line
              key={axis}
              className={`agz-line agz-line--${axis} ${isHot(axis) ? 'hot' : ''}`}
              x1={isHot(axis) ? neg.x : C}
              y1={isHot(axis) ? neg.y : C}
              x2={pos.x}
              y2={pos.y}
            />
          );
        })}
        {order.map((d) => (
          <g key={`${d.axis}${d.positive ? '+' : '-'}`} className={`agz-end agz-end--${d.axis} ${isHot(d.axis) ? 'hot' : ''}`}>
            {d.positive ? (
              <>
                <circle cx={d.x} cy={d.y} r={LABEL_R} />
                <text x={d.x} y={d.y} textAnchor="middle" dominantBaseline="central">
                  {d.axis.toUpperCase()}
                </text>
              </>
            ) : (
              <circle className="agz-neg" cx={d.x} cy={d.y} r={DOT_R} />
            )}
          </g>
        ))}
      </svg>
      <div className="agz-info" aria-live="polite">
        <div className="agz-view">{hovered ? hovered.view : 'Perspective'}</div>
        {stats && (
          <div className="agz-stats">
            <span title="Vertices">
              <CircleDot size={10} aria-hidden="true" />
              {fmt(stats.vertices)}
            </span>
            <span title="Triangles">
              <Triangle size={10} aria-hidden="true" />
              {fmt(stats.triangles)}
            </span>
            <span title="Meshes">
              <Box size={10} aria-hidden="true" />
              {fmt(stats.meshes)}
            </span>
          </div>
        )}
      </div>
    </div>
  );
};

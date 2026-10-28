/**
 * Procedurally-built GLB models for the sample (demo) products, so the demo
 * routes work without shipping binary assets. Each model is scaled so its
 * bounding box matches the product's spec dimensions exactly, which makes the
 * true-size AR and the measurement overlays trustworthy for the samples.
 *
 * Tintable materials are named ("Upholstery", "Body") so variants can target
 * them via applyVariantColor(pmv, hex, materialName).
 */
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ProductDimensionsCm, dimensionsToMetres } from './dimensions';

export type ProceduralModelKind = 'lounge-chair' | 'fridge-two-door';

const cache = new Map<string, Promise<string>>();

const named = <M extends THREE.Material>(m: M, name: string): M => {
  m.name = name;
  return m;
};

const buildLoungeChair = (): THREE.Group => {
  const g = new THREE.Group();
  const fabric = named(
    new THREE.MeshPhysicalMaterial({
      color: 0xe8e3d7,
      roughness: 0.92,
      sheen: 1,
      sheenRoughness: 0.7,
      sheenColor: new THREE.Color(0xffffff),
    }),
    'Upholstery',
  );
  const wood = named(new THREE.MeshStandardMaterial({ color: 0xc9a47c, roughness: 0.55 }), 'Wood');

  // Tapered, slightly splayed legs.
  const legGeo = new THREE.CylinderGeometry(0.019, 0.013, 0.24, 20);
  for (const [x, z] of [[-0.25, 0.22], [0.25, 0.22], [-0.25, -0.22], [0.25, -0.22]]) {
    const leg = new THREE.Mesh(legGeo, wood);
    leg.position.set(x, 0.12, z);
    leg.rotation.z = Math.sign(x) * -0.08;
    leg.rotation.x = Math.sign(z) * 0.08;
    g.add(leg);
  }

  const base = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.16, 0.6, 6, 0.07), fabric);
  base.position.set(0, 0.31, 0.02);
  g.add(base);
  const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.56, 0.1, 0.54, 6, 0.045), fabric);
  cushion.position.set(0, 0.42, 0.06);
  g.add(cushion);

  // Tub-shaped back and arms: an annular arc extruded upward with a soft bevel.
  const arc = (startDeg: number, endDeg: number, rOut: number, rIn: number) => {
    const s = THREE.MathUtils.degToRad(startDeg);
    const e = THREE.MathUtils.degToRad(endDeg);
    const shape = new THREE.Shape();
    shape.absarc(0, 0, rOut, s, e, false);
    shape.absarc(0, 0, rIn, e, s, true);
    return shape;
  };
  const extrude = (shape: THREE.Shape, height: number) => {
    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: height,
      bevelEnabled: true,
      bevelThickness: 0.045,
      bevelSize: 0.04,
      bevelSegments: 8,
      curveSegments: 64,
    });
    // Shape +y becomes world −z (the back); extrusion becomes world +y.
    geo.rotateX(-Math.PI / 2);
    return geo;
  };
  const arms = new THREE.Mesh(extrude(arc(-28, 208, 0.36, 0.27), 0.2), fabric);
  arms.position.set(0, 0.27, 0.02);
  g.add(arms);
  const back = new THREE.Mesh(extrude(arc(25, 155, 0.36, 0.27), 0.34), fabric);
  back.position.set(0, 0.27, 0.02);
  g.add(back);
  return g;
};

const buildTwoDoorFridge = (): THREE.Group => {
  const g = new THREE.Group();
  const body = named(new THREE.MeshStandardMaterial({ color: 0xb9bdc1, metalness: 0.55, roughness: 0.32 }), 'Body');
  const dark = named(new THREE.MeshStandardMaterial({ color: 0x1d1e20, metalness: 0.2, roughness: 0.6 }), 'Trim');

  const W = 0.6;
  const H = 1.86;
  const D = 0.64;
  const cabinet = new THREE.Mesh(new RoundedBoxGeometry(W, H - 0.02, D, 4, 0.012), body);
  cabinet.position.set(0, 0.02 + (H - 0.02) / 2, 0);
  g.add(cabinet);

  // Door split and recessed top-edge handles, protruding 2 cm to the 66 cm overall depth.
  const split = new THREE.Mesh(new THREE.BoxGeometry(W - 0.004, 0.008, 0.004), dark);
  split.position.set(0, 1.16, D / 2 + 0.001);
  g.add(split);
  for (const y of [H - 0.07, 1.1]) {
    const handle = new THREE.Mesh(new RoundedBoxGeometry(0.16, 0.022, 0.02, 2, 0.006), dark);
    handle.position.set(0, y, D / 2 + 0.01);
    g.add(handle);
  }
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(W - 0.04, 0.02, D - 0.06), dark);
  plinth.position.set(0, 0.01, 0);
  g.add(plinth);
  return g;
};

/** Scale and recentre so the bounding box is exactly `dims`, base on y = 0. */
const fitToDimensions = (g: THREE.Group, dims: ProductDimensionsCm): THREE.Group => {
  const target = dimensionsToMetres(dims);
  // Precise (per-vertex) bounds: rotated parts like splayed legs inflate the cheap AABB.
  g.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(g, true);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const inner = new THREE.Group();
  g.position.set(-centre.x, -box.min.y, -centre.z);
  inner.add(g);
  inner.scale.set(target.x / size.x, target.y / size.y, target.z / size.z);
  const root = new THREE.Group();
  root.add(inner);
  return root;
};

const BUILDERS: Record<ProceduralModelKind, () => THREE.Group> = {
  'lounge-chair': buildLoungeChair,
  'fridge-two-door': buildTwoDoorFridge,
};

/** Object URL of a GLB for the given sample model, built once per kind+size. */
export const getProceduralModelUrl = (kind: ProceduralModelKind, dims: ProductDimensionsCm): Promise<string> => {
  const key = `${kind}:${dims.width}x${dims.depth}x${dims.height}`;
  let p = cache.get(key);
  if (!p) {
    p = (async () => {
      const scene = new THREE.Scene();
      scene.add(fitToDimensions(BUILDERS[kind](), dims));
      const exported = await new GLTFExporter().parseAsync(scene, { binary: true });
      return URL.createObjectURL(new Blob([exported as ArrayBuffer], { type: 'model/gltf-binary' }));
    })();
    p.catch(() => cache.delete(key));
    cache.set(key, p);
  }
  return p;
};

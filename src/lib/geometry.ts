import * as THREE from 'three';
import type { Asset, PrimitiveDef, PrimitiveKind, RGB, SubMesh, Vec3 } from '../types';

/* ---------- Rejestr surowych siatek (poza stanem/historią – bywają duże) ---------- */

const rawMeshes = new Map<string, SubMesh[]>();
const geomCache = new Map<string, { geometry: THREE.BufferGeometry; color: RGB | null }[]>();

export function registerAssetMeshes(id: string, meshes: SubMesh[]) {
  rawMeshes.set(id, meshes);
  geomCache.delete(id);
}
export const getAssetMeshes = (id: string) => rawMeshes.get(id);

export function getAssetGeometries(id: string) {
  let g = geomCache.get(id);
  if (!g) {
    g = (rawMeshes.get(id) ?? []).map((m) => ({ geometry: toGeometry(m), color: m.color }));
    geomCache.set(id, g);
  }
  return g;
}

export function toGeometry(m: SubMesh): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.positions, 3));
  if (m.indices) g.setIndex(new THREE.BufferAttribute(m.indices, 1));
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

/* ---------- Analiza siatki ---------- */

function triangleIter(m: SubMesh, fn: (a: number, b: number, c: number) => void) {
  if (m.indices) for (let i = 0; i + 2 < m.indices.length; i += 3) fn(m.indices[i], m.indices[i + 1], m.indices[i + 2]);
  else for (let i = 0; i + 2 < m.positions.length / 3; i += 3) fn(i, i + 1, i + 2);
}

/** Objętość (mm³) metodą czworościanów + test szczelności (każda krawędź współdzielona przez 2 trójkąty). */
export function analyzeMeshes(meshes: SubMesh[]): { volume: number; closed: boolean; triangles: number } {
  let vol = 0;
  let triangles = 0;
  const edges = new Map<string, number>();
  const vkey = new Map<string, number>();
  let nextKey = 0;
  const keyOf = (p: Float32Array, i: number) => {
    const k = `${Math.round(p[i * 3] * 1000)},${Math.round(p[i * 3 + 1] * 1000)},${Math.round(p[i * 3 + 2] * 1000)}`;
    let id = vkey.get(k);
    if (id === undefined) vkey.set(k, (id = nextKey++));
    return id;
  };
  const track = triangles < 2_000_000;
  for (const m of meshes) {
    const p = m.positions;
    triangleIter(m, (a, b, c) => {
      triangles++;
      const ax = p[a * 3], ay = p[a * 3 + 1], az = p[a * 3 + 2];
      const bx = p[b * 3], by = p[b * 3 + 1], bz = p[b * 3 + 2];
      const cx = p[c * 3], cy = p[c * 3 + 1], cz = p[c * 3 + 2];
      vol += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6;
      if (track) {
        const ka = keyOf(p, a), kb = keyOf(p, b), kc = keyOf(p, c);
        for (const [u, v] of [[ka, kb], [kb, kc], [kc, ka]]) {
          if (u === v) continue;
          const e = u < v ? `${u}_${v}` : `${v}_${u}`;
          edges.set(e, (edges.get(e) ?? 0) + 1);
        }
      }
    });
  }
  let closed = track && edges.size > 0;
  if (closed) for (const n of edges.values()) if (n !== 2) { closed = false; break; }
  return { volume: Math.abs(vol), closed, triangles };
}

export function meshesBounds(meshes: SubMesh[]): THREE.Box3 {
  const box = new THREE.Box3();
  const v = new THREE.Vector3();
  for (const m of meshes)
    for (let i = 0; i < m.positions.length; i += 3) box.expandByPoint(v.set(m.positions[i], m.positions[i + 1], m.positions[i + 2]));
  return box;
}

/** Skaluje, obraca (Y-up → Z-up) i centruje siatki. Modyfikuje tablice w miejscu. */
export function normalizeMeshes(meshes: SubMesh[], unitScale: number, yUp: boolean): Vec3 {
  for (const m of meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) {
      let x = p[i] * unitScale, y = p[i + 1] * unitScale, z = p[i + 2] * unitScale;
      if (yUp) [y, z] = [-z, y];
      p[i] = x; p[i + 1] = y; p[i + 2] = z;
    }
  }
  const box = meshesBounds(meshes);
  const c = box.getCenter(new THREE.Vector3());
  for (const m of meshes) {
    const p = m.positions;
    for (let i = 0; i < p.length; i += 3) { p[i] -= c.x; p[i + 1] -= c.y; p[i + 2] -= c.z; }
  }
  const s = box.getSize(new THREE.Vector3());
  return [s.x, s.y, s.z];
}

export function buildAsset(id: string, name: string, format: Asset['format'], meshes: SubMesh[], size: Vec3): Asset {
  const a = analyzeMeshes(meshes);
  return { id, name, format, size, ...a };
}

/* ---------- Krawędzie (widok CAD) ---------- */

const edgeCache = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry | null>();
export function edgesFor(g: THREE.BufferGeometry): THREE.BufferGeometry | null {
  if (edgeCache.has(g)) return edgeCache.get(g)!;
  const tri = (g.index ? g.index.count : g.attributes.position.count) / 3;
  const e = tri > 400_000 ? null : new THREE.EdgesGeometry(g, 25);
  edgeCache.set(g, e);
  return e;
}

/* ---------- Profile parametryczne (oś długości = Z, środek w 0) ---------- */

export interface PrimitiveInfo {
  label: string;
  params: { key: string; label: string; min: number }[];
  defaults: Record<string, number>;
  defaultName: (p: Record<string, number>) => string;
}

export const PRIMITIVES: Record<PrimitiveKind, PrimitiveInfo> = {
  box: {
    label: 'Blacha / prostopadłościan',
    params: [
      { key: 'x', label: 'Szerokość X', min: 0.1 },
      { key: 'y', label: 'Głębokość Y', min: 0.1 },
      { key: 'z', label: 'Grubość Z', min: 0.1 },
    ],
    defaults: { x: 200, y: 100, z: 5 },
    defaultName: (p) => `Blacha ${p.x}×${p.y}×${p.z}`,
  },
  rod: {
    label: 'Pręt okrągły',
    params: [
      { key: 'd', label: 'Średnica', min: 0.5 },
      { key: 'l', label: 'Długość', min: 0.5 },
    ],
    defaults: { d: 20, l: 300 },
    defaultName: (p) => `Pręt Ø${p.d} L=${p.l}`,
  },
  tube: {
    label: 'Rura okrągła',
    params: [
      { key: 'd', label: 'Średnica zewn.', min: 1 },
      { key: 't', label: 'Ścianka', min: 0.2 },
      { key: 'l', label: 'Długość', min: 0.5 },
    ],
    defaults: { d: 38, t: 2, l: 500 },
    defaultName: (p) => `Rura Ø${p.d}×${p.t} L=${p.l}`,
  },
  rectTube: {
    label: 'Profil zamknięty (prostokątny)',
    params: [
      { key: 'w', label: 'Szerokość', min: 1 },
      { key: 'h', label: 'Wysokość', min: 1 },
      { key: 't', label: 'Ścianka', min: 0.2 },
      { key: 'l', label: 'Długość', min: 0.5 },
    ],
    defaults: { w: 40, h: 20, t: 2, l: 500 },
    defaultName: (p) => `Profil ${p.w}×${p.h}×${p.t} L=${p.l}`,
  },
  angle: {
    label: 'Kątownik',
    params: [
      { key: 'a', label: 'Ramię A', min: 1 },
      { key: 'b', label: 'Ramię B', min: 1 },
      { key: 't', label: 'Grubość', min: 0.2 },
      { key: 'l', label: 'Długość', min: 0.5 },
    ],
    defaults: { a: 40, b: 40, t: 4, l: 300 },
    defaultName: (p) => `Kątownik ${p.a}×${p.b}×${p.t} L=${p.l}`,
  },
};

function roundedRect(shape: THREE.Shape | THREE.Path, w: number, h: number, r: number) {
  const x = -w / 2, y = -h / 2;
  r = Math.max(0, Math.min(r, w / 2 - 0.01, h / 2 - 0.01));
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  if (r) shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  if (r) shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  if (r) shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  if (r) shape.quadraticCurveTo(x, y, x + r, y);
}

function extrude(shape: THREE.Shape, l: number, segments = 48) {
  const g = new THREE.ExtrudeGeometry(shape, { depth: l, bevelEnabled: false, curveSegments: segments });
  g.translate(0, 0, -l / 2);
  return g;
}

const primCache = new Map<string, THREE.BufferGeometry>();

export function primitiveGeometry(def: PrimitiveDef): THREE.BufferGeometry {
  const key = def.kind + JSON.stringify(def.params);
  let g = primCache.get(key);
  if (g) return g;
  const p = def.params;
  switch (def.kind) {
    case 'box':
      g = new THREE.BoxGeometry(p.x, p.y, p.z);
      break;
    case 'rod':
      g = new THREE.CylinderGeometry(p.d / 2, p.d / 2, p.l, 48).rotateX(Math.PI / 2);
      break;
    case 'tube': {
      const t = Math.min(p.t, p.d / 2 - 0.05);
      const s = new THREE.Shape().absarc(0, 0, p.d / 2, 0, Math.PI * 2, false);
      s.holes.push(new THREE.Path().absarc(0, 0, p.d / 2 - t, 0, Math.PI * 2, true));
      g = extrude(s, p.l);
      break;
    }
    case 'rectTube': {
      const t = Math.min(p.t, Math.min(p.w, p.h) / 2 - 0.05);
      const s = new THREE.Shape();
      roundedRect(s, p.w, p.h, t * 1.5);
      const hole = new THREE.Path();
      roundedRect(hole, p.w - 2 * t, p.h - 2 * t, t * 0.5);
      s.holes.push(hole);
      g = extrude(s, p.l, 6);
      break;
    }
    case 'angle': {
      const t = Math.min(p.t, p.a - 0.1, p.b - 0.1);
      const s = new THREE.Shape();
      s.moveTo(0, 0).lineTo(p.a, 0).lineTo(p.a, t).lineTo(t, t).lineTo(t, p.b).lineTo(0, p.b).lineTo(0, 0);
      g = extrude(s, p.l);
      g.translate(-p.a / 2, -p.b / 2, 0);
      break;
    }
  }
  g.computeVertexNormals();
  g.computeBoundingBox();
  g.computeBoundingSphere();
  primCache.set(key, g);
  return g;
}

export function geometryToSubMesh(g: THREE.BufferGeometry): SubMesh {
  return {
    positions: g.attributes.position.array as Float32Array,
    indices: g.index ? new Uint32Array(g.index.array) : null,
    color: null,
  };
}

const primStats = new Map<string, { volume: number; size: Vec3 }>();
export function primitiveStats(def: PrimitiveDef) {
  const key = def.kind + JSON.stringify(def.params);
  let s = primStats.get(key);
  if (!s) {
    const g = primitiveGeometry(def);
    const box = g.boundingBox!;
    const size = box.getSize(new THREE.Vector3());
    s = { volume: primitiveVolume(def), size: [size.x, size.y, size.z] };
    primStats.set(key, s);
  }
  return s;
}

/** Objętość analityczna (dokładniejsza niż z siatki). */
function primitiveVolume(def: PrimitiveDef): number {
  const p = def.params;
  switch (def.kind) {
    case 'box':
      return p.x * p.y * p.z;
    case 'rod':
      return Math.PI * (p.d / 2) ** 2 * p.l;
    case 'tube': {
      const t = Math.min(p.t, p.d / 2);
      return Math.PI * ((p.d / 2) ** 2 - (p.d / 2 - t) ** 2) * p.l;
    }
    case 'rectTube': {
      const t = Math.min(p.t, Math.min(p.w, p.h) / 2);
      return (p.w * p.h - (p.w - 2 * t) * (p.h - 2 * t)) * p.l;
    }
    case 'angle':
      return (p.a * p.t + (p.b - p.t) * p.t) * p.l;
  }
}

/** Scala siatki o tym samym kolorze (mniej wywołań rysowania przy dużych złożeniach STEP). */
export function mergeByColor(meshes: SubMesh[]): SubMesh[] {
  const groups = new Map<string, SubMesh[]>();
  for (const m of meshes) {
    const k = m.color ? m.color.map((c) => c.toFixed(3)).join(',') : 'none';
    (groups.get(k) ?? groups.set(k, []).get(k)!).push(m);
  }
  const out: SubMesh[] = [];
  for (const list of groups.values()) {
    if (list.length === 1) { out.push(list[0]); continue; }
    let nPos = 0, nIdx = 0;
    for (const m of list) { nPos += m.positions.length; nIdx += m.indices ? m.indices.length : m.positions.length / 3; }
    const positions = new Float32Array(nPos);
    const indices = new Uint32Array(nIdx);
    let po = 0, io = 0;
    for (const m of list) {
      const base = po / 3;
      positions.set(m.positions, po);
      if (m.indices) for (let i = 0; i < m.indices.length; i++) indices[io++] = m.indices[i] + base;
      else for (let i = 0; i < m.positions.length / 3; i++) indices[io++] = base + i;
      po += m.positions.length;
    }
    out.push({ positions, indices, color: list[0].color });
  }
  return out;
}

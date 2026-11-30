import * as THREE from 'three';
import type { Connection, Part, Vec3 } from '../types';
import { BOLT_SPECS } from './fasteners';
import { anyPerpendicular, partMatrix, q4, v3 } from './math';

/** Położenie i kierunek połączenia w układzie świata. */
export function connectionFrame(c: Connection, parts: Record<string, Part>) {
  const anchor = parts[c.anchorId];
  if (!anchor) return null;
  const pos = v3(c.localPos).applyMatrix4(partMatrix(anchor));
  const dir = v3(c.localDir).applyQuaternion(q4(anchor.quaternion)).normalize();
  return { pos, dir };
}

/** Przelicza punkt/kierunek świata do układu lokalnego części. */
export function toLocal(part: Part, point: Vec3, dir: Vec3): { localPos: Vec3; localDir: Vec3 } {
  const inv = partMatrix(part).invert();
  const lp = v3(point).applyMatrix4(inv);
  const ld = v3(dir).applyQuaternion(q4(part.quaternion).invert()).normalize();
  return { localPos: [lp.x, lp.y, lp.z], localDir: [ld.x, ld.y, ld.z] };
}

const boltMat = new THREE.MeshStandardMaterial({ color: '#a7adb5', metalness: 0.85, roughness: 0.32 });
const nutMat = new THREE.MeshStandardMaterial({ color: '#8f959c', metalness: 0.85, roughness: 0.35 });
const weldMat = new THREE.MeshStandardMaterial({ color: '#d9822b', metalness: 0.5, roughness: 0.55 });
export const highlightMat = new THREE.MeshStandardMaterial({ color: '#4f8cff', emissive: '#2c5cff', emissiveIntensity: 0.6 });

function hexPrism(s: number, h: number) {
  const r = s / Math.sqrt(3); // promień opisany
  return new THREE.CylinderGeometry(r, r, h, 6).rotateX(Math.PI / 2).rotateZ(Math.PI / 6);
}
function ring(od: number, id: number, h: number) {
  const shape = new THREE.Shape().absarc(0, 0, od / 2, 0, Math.PI * 2, false);
  shape.holes.push(new THREE.Path().absarc(0, 0, id / 2, 0, Math.PI * 2, true));
  return new THREE.ExtrudeGeometry(shape, { depth: h, bevelEnabled: false, curveSegments: 24 });
}

/**
 * Buduje bryłę połączenia w lokalnym układzie: oś Z = kierunek (dla śruby: od powierzchni w stronę łba).
 * Zwraca grupę już ustawioną w świecie.
 */
export function buildConnectionObject(c: Connection, parts: Record<string, Part>, selected = false): THREE.Group | null {
  const f = connectionFrame(c, parts);
  if (!f) return null;
  const g = new THREE.Group();
  g.position.copy(f.pos);
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), f.dir);
  const m = (base: THREE.Material) => (selected ? highlightMat : base);

  if (c.type === 'bolt' && c.bolt) {
    const b = c.bolt;
    const sp = BOLT_SPECS[b.size];
    let z = 0;
    if (b.washers) {
      const w = new THREE.Mesh(ring(sp.washerOD, sp.hole, sp.washerT), m(nutMat));
      g.add(w);
      z += sp.washerT;
    }
    const head = new THREE.Mesh(hexPrism(sp.s, sp.k), m(boltMat));
    head.position.z = z + sp.k / 2;
    g.add(head);
    const shank = new THREE.Mesh(new THREE.CylinderGeometry(sp.d / 2, sp.d / 2, b.length, 20).rotateX(Math.PI / 2), m(boltMat));
    shank.position.z = z - b.length / 2;
    g.add(shank);
    if (b.nut) {
      let nz = -b.grip;
      if (b.washers) {
        const w2 = new THREE.Mesh(ring(sp.washerOD, sp.hole, sp.washerT), m(nutMat));
        w2.position.z = nz - sp.washerT;
        g.add(w2);
        nz -= sp.washerT;
      }
      const nut = new THREE.Mesh(hexPrism(sp.s, sp.m), m(nutMat));
      nut.position.z = nz - sp.m / 2;
      g.add(nut);
    }
  } else if (c.type === 'weld' && c.weld) {
    const w = c.weld;
    const r = Math.max(0.6, w.a * 0.75);
    if (w.kind === 'circular') {
      g.add(new THREE.Mesh(new THREE.TorusGeometry(w.diameter / 2 + r * 0.3, r, 10, 64), m(weldMat)));
    } else {
      const bead = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.1, w.length - 2 * r), 6, 12).rotateX(Math.PI / 2), m(weldMat));
      g.add(bead);
    }
  }
  g.userData.connectionId = c.id;
  return g;
}

/** Kierunek spoiny liniowej: wzdłuż linii styku dwóch powierzchni. */
export function weldDirection(nA: THREE.Vector3, nB: THREE.Vector3) {
  const d = new THREE.Vector3().crossVectors(nA, nB);
  return d.lengthSq() < 1e-6 ? anyPerpendicular(nB) : d.normalize();
}

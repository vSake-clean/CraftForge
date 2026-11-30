import * as THREE from 'three';
import type { Part, Quat, Vec3 } from '../types';

export const v3 = (a: Vec3) => new THREE.Vector3(a[0], a[1], a[2]);
export const toVec3 = (v: THREE.Vector3): Vec3 => [v.x, v.y, v.z];
export const toQuat = (q: THREE.Quaternion): Quat => [q.x, q.y, q.z, q.w];
export const q4 = (q: Quat) => new THREE.Quaternion(q[0], q[1], q[2], q[3]);

/** Pełna macierz części (z kalibracją skali). */
export function partMatrix(p: Pick<Part, 'position' | 'quaternion' | 'scale'>): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v3(p.position), q4(p.quaternion), v3(p.scale));
}

/** Macierz bryły sztywnej (bez skali) – do przenoszenia zespołów. */
export function rigidMatrix(p: Pick<Part, 'position' | 'quaternion'>): THREE.Matrix4 {
  return new THREE.Matrix4().compose(v3(p.position), q4(p.quaternion), new THREE.Vector3(1, 1, 1));
}

export function decomposeRigid(m: THREE.Matrix4): { position: Vec3; quaternion: Quat } {
  const p = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const s = new THREE.Vector3();
  m.decompose(p, q, s);
  return { position: toVec3(p), quaternion: toQuat(q.normalize()) };
}

export const DEG = Math.PI / 180;

export function quatToEulerDeg(q: Quat): Vec3 {
  const e = new THREE.Euler().setFromQuaternion(q4(q), 'XYZ');
  return [e.x / DEG, e.y / DEG, e.z / DEG];
}
export function eulerDegToQuat(e: Vec3): Quat {
  return toQuat(new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0] * DEG, e[1] * DEG, e[2] * DEG, 'XYZ')));
}

export function anyPerpendicular(n: THREE.Vector3): THREE.Vector3 {
  const a = Math.abs(n.z) < 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(1, 0, 0);
  return new THREE.Vector3().crossVectors(n, a).normalize();
}

export const fmt = (n: number, d = 1) => {
  const r = Number(n.toFixed(d));
  return Object.is(r, -0) ? '0' : String(r);
};

let counter = 0;
export const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

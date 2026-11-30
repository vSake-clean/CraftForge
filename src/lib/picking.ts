import * as THREE from 'three';
import type { Pick, PickSnap } from '../types';
import { toVec3 } from './math';

/** Obiekty części w scenie (rejestrowane przez PartView). */
export const partObjects = new Map<string, THREE.Object3D>();

/** Zamienia trafienie promienia na punkt z przyciąganiem i normalną skierowaną do kamery. */
export function pickFromIntersection(hit: THREE.Intersection, ray: THREE.Ray, snap: PickSnap): Pick | null {
  const obj = hit.object as THREE.Mesh;
  const partId = findPartId(obj);
  if (!partId || !hit.face) return null;
  const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(obj.matrixWorld)).normalize();
  if (normal.dot(ray.direction) > 0) normal.negate();
  let point = hit.point.clone();
  if (snap !== 'surface') {
    const pos = obj.geometry.attributes.position;
    const verts = [hit.face.a, hit.face.b, hit.face.c].map((i) =>
      new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(obj.matrixWorld),
    );
    const candidates =
      snap === 'vertex'
        ? verts
        : [0, 1, 2].map((i) => verts[i].clone().add(verts[(i + 1) % 3]).multiplyScalar(0.5));
    point = candidates.reduce((best, c) => (c.distanceTo(hit.point) < best.distanceTo(hit.point) ? c : best));
  }
  return { partId, point: toVec3(point), normal: toVec3(normal) };
}

export function findPartId(o: THREE.Object3D | null): string | null {
  while (o) {
    if (o.userData.partId) return o.userData.partId as string;
    o = o.parent;
  }
  return null;
}

/**
 * Przebija pakiet blach wzdłuż osi śruby (od punktu w głąb, przeciwnie do normalnej).
 * Zwraca grubość pakietu oraz części, przez które przechodzi śruba.
 */
export function probeBoltStack(point: THREE.Vector3, normal: THREE.Vector3, maxDepth = 300) {
  const dir = normal.clone().negate();
  const origin = point.clone().addScaledVector(normal, 0.05);
  const ray = new THREE.Raycaster(origin, dir, 0, maxDepth);
  const objects = [...partObjects.values()].filter((o) => o.visible);
  const hits = ray.intersectObjects(objects, true).filter((h) => h.face);
  const partIds: string[] = [];
  let depth = 0;
  let inside = 0;
  let lastExit = 0;
  for (const h of hits) {
    const id = findPartId(h.object);
    if (!id) continue;
    const n = h.face!.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(h.object.matrixWorld));
    const entering = n.dot(dir) < 0;
    const d = h.distance - 0.05;
    if (entering) {
      if (inside === 0 && partIds.length && d - lastExit > 1.5) break; // szczelina powietrzna – koniec pakietu
      inside++;
      if (!partIds.includes(id)) partIds.push(id);
    } else {
      inside = Math.max(0, inside - 1);
      lastExit = d;
      depth = d;
      if (!partIds.includes(id)) partIds.push(id);
    }
  }
  return { grip: Math.max(1, Math.round(depth * 10) / 10), partIds };
}

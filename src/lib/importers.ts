import * as THREE from 'three';
import { STLLoader } from 'three/examples/jsm/loaders/STLLoader.js';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { RGB, SourceFormat, SubMesh } from '../types';

export function detectFormat(name: string): SourceFormat | null {
  const ext = name.toLowerCase().split('.').pop();
  switch (ext) {
    case 'stl': return 'stl';
    case 'obj': return 'obj';
    case 'glb': case 'gltf': return 'glb';
    case 'step': case 'stp': return 'step';
    case 'iges': case 'igs': return 'iges';
    default: return null;
  }
}

/** Domyślne jednostki i oś pionowa wg formatu. */
export function formatDefaults(f: SourceFormat): { unit: Unit; yUp: boolean } {
  switch (f) {
    case 'glb': return { unit: 'm', yUp: true };
    case 'obj': return { unit: 'mm', yUp: true };
    default: return { unit: 'mm', yUp: false };
  }
}

export type Unit = 'mm' | 'cm' | 'm' | 'in';
export const UNIT_SCALE: Record<Unit, number> = { mm: 1, cm: 10, m: 1000, in: 25.4 };

/** Zwraca surowe siatki w jednostkach pliku (bez skalowania i obrotu). */
export async function parseModel(format: SourceFormat, data: Uint8Array): Promise<SubMesh[]> {
  const buf = data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer;
  switch (format) {
    case 'stl': {
      const g = new STLLoader().parse(buf);
      return [{ positions: new Float32Array(g.attributes.position.array), indices: null, color: null }];
    }
    case 'obj':
      return fromObject3D(new OBJLoader().parse(new TextDecoder().decode(data)));
    case 'glb': {
      const gltf = await new GLTFLoader().parseAsync(buf, '');
      return fromObject3D(gltf.scene);
    }
    case 'step':
    case 'iges':
      return parseCad(format, data);
  }
}

function fromObject3D(root: THREE.Object3D): SubMesh[] {
  root.updateMatrixWorld(true);
  const out: SubMesh[] = [];
  root.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry?.attributes.position) return;
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const c = (mat as THREE.MeshStandardMaterial | undefined)?.color;
    const pos = g.attributes.position;
    const positions = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      positions[i * 3] = pos.getX(i);
      positions[i * 3 + 1] = pos.getY(i);
      positions[i * 3 + 2] = pos.getZ(i);
    }
    out.push({
      positions,
      indices: g.index ? new Uint32Array(g.index.array) : null,
      color: c ? ([c.r, c.g, c.b] as RGB) : null,
    });
  });
  if (!out.length) throw new Error('Plik nie zawiera żadnej siatki');
  return out;
}

/* ---------- STEP / IGES przez worker OpenCascade ---------- */

let worker: Worker | null = null;
let jobId = 0;
const pending = new Map<number, { resolve: (m: SubMesh[]) => void; reject: (e: Error) => void }>();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('./step-worker.js', document.baseURI));
    worker.onmessage = (ev) => {
      const { id, ok, meshes, error } = ev.data;
      const p = pending.get(id);
      if (!p) return;
      pending.delete(id);
      if (ok)
        p.resolve(
          meshes.map((m: { positions: Float32Array; indices: Uint32Array; color: number[] | null }) => ({
            positions: m.positions,
            indices: m.indices,
            color: m.color ? (m.color.slice(0, 3) as RGB) : null,
          })),
        );
      else p.reject(new Error(error));
    };
    worker.onerror = (e) => {
      for (const p of pending.values()) p.reject(new Error('Błąd silnika STEP: ' + e.message));
      pending.clear();
      worker = null;
    };
  }
  return worker;
}

function parseCad(format: 'step' | 'iges', data: Uint8Array): Promise<SubMesh[]> {
  return new Promise((resolve, reject) => {
    const id = ++jobId;
    pending.set(id, { resolve, reject });
    const copy = data.slice();
    getWorker().postMessage({ id, format, buffer: copy }, [copy.buffer]);
  });
}

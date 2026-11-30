import * as THREE from 'three';
import { STLExporter } from 'three/examples/jsm/exporters/STLExporter.js';
import { OBJExporter } from 'three/examples/jsm/exporters/OBJExporter.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import type { Doc } from '../store';
import { getAssetGeometries, primitiveGeometry } from './geometry';
import { buildConnectionObject } from './connections3d';
import { MATERIALS } from './materials';
import { partMatrix } from './math';

/** Buduje scenę eksportu (mm, Z w górę) z widocznych części i połączeń. */
export function buildExportScene(doc: Doc, onlyIds?: string[]): THREE.Scene {
  const scene = new THREE.Scene();
  const ids = onlyIds ?? doc.partOrder;
  for (const id of ids) {
    const p = doc.parts[id];
    if (!p || !p.visible) continue;
    const g = new THREE.Group();
    g.name = p.name;
    g.applyMatrix4(partMatrix(p));
    const md = MATERIALS[p.material];
    const geoms = p.prim ? [{ geometry: primitiveGeometry(p.prim), color: null }] : getAssetGeometries(p.assetId!);
    for (const { geometry, color } of geoms) {
      const c = p.color ?? (p.useFileColors && color ? new THREE.Color(...color).getStyle() : md.color);
      g.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ color: c, metalness: md.metalness, roughness: md.roughness })));
    }
    scene.add(g);
  }
  for (const c of Object.values(doc.connections)) {
    if (!c.partIds.some((id) => ids.includes(id))) continue;
    const o = buildConnectionObject(c, doc.parts);
    if (o) {
      o.name = c.type === 'bolt' ? `Śruba ${c.bolt?.size}x${c.bolt?.length}` : 'Spoina';
      scene.add(o);
    }
  }
  scene.updateMatrixWorld(true);
  return scene;
}

export function exportSTL(scene: THREE.Scene): Uint8Array {
  const dv = new STLExporter().parse(scene, { binary: true }) as unknown as DataView;
  return new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
}

export function exportOBJ(scene: THREE.Scene): string {
  return new OBJExporter().parse(scene);
}

/** glTF jest w metrach i z osią Y w górę – przeliczamy. */
export async function exportGLB(scene: THREE.Scene): Promise<Uint8Array> {
  const root = new THREE.Group();
  root.scale.setScalar(0.001);
  root.rotation.x = -Math.PI / 2;
  root.add(...scene.children.slice());
  const wrapper = new THREE.Scene();
  wrapper.add(root);
  wrapper.updateMatrixWorld(true);
  const ab = (await new GLTFExporter().parseAsync(wrapper, { binary: true })) as ArrayBuffer;
  return new Uint8Array(ab);
}

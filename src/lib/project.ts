import type { Doc } from '../store';
import type { Asset, SubMesh } from '../types';
import { getAssetMeshes, registerAssetMeshes } from './geometry';

const FORMAT = 'craftforge';
const VERSION = 1;

function b64encode(arr: ArrayBufferView): string {
  const bytes = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
function b64decode(s: string): ArrayBuffer {
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
}

export function serializeProject(doc: Doc, name: string): string {
  const used = new Set(Object.values(doc.parts).map((p) => p.assetId).filter(Boolean));
  const assets: Record<string, Asset & { meshes: { color: SubMesh['color']; positions: string; indices: string | null }[] }> = {};
  for (const id of used) {
    const a = doc.assets[id!];
    const meshes = getAssetMeshes(id!);
    if (!a || !meshes) continue;
    assets[id!] = {
      ...a,
      meshes: meshes.map((m) => ({ color: m.color, positions: b64encode(m.positions), indices: m.indices ? b64encode(m.indices) : null })),
    };
  }
  return JSON.stringify({
    format: FORMAT,
    version: VERSION,
    name,
    assets,
    parts: doc.parts,
    partOrder: doc.partOrder,
    connections: doc.connections,
    measures: doc.measures,
  });
}

export function parseProject(text: string): { doc: Doc; name: string } {
  const j = JSON.parse(text);
  if (j.format !== FORMAT) throw new Error('To nie jest plik projektu CraftForge');
  if (j.version > VERSION) throw new Error('Projekt zapisano w nowszej wersji programu');
  const assets: Record<string, Asset> = {};
  for (const [id, raw] of Object.entries<any>(j.assets ?? {})) {
    const { meshes, ...meta } = raw;
    registerAssetMeshes(
      id,
      meshes.map((m: any) => ({
        color: m.color,
        positions: new Float32Array(b64decode(m.positions)),
        indices: m.indices ? new Uint32Array(b64decode(m.indices)) : null,
      })),
    );
    assets[id] = meta;
  }
  return {
    name: j.name ?? 'Projekt',
    doc: { assets, parts: j.parts ?? {}, partOrder: j.partOrder ?? Object.keys(j.parts ?? {}), connections: j.connections ?? {}, measures: j.measures ?? [] },
  };
}

import * as THREE from 'three';
import type { Doc } from '../store';
import type { Part } from '../types';
import { BOLT_SPECS, GRADE_LABEL, boltMass, nutMass, washerMass } from './fasteners';
import { PRIMITIVES, primitiveStats } from './geometry';
import { MATERIALS } from './materials';
import { fmt } from './math';

export interface PartStats {
  size: [number, number, number]; // wymiary obwiedni w mm (w osiach części)
  volume: number; // mm³
  volumeReliable: boolean;
  massKg: number;
  massSource: 'calc' | 'manual' | 'estimate';
}

export function partStats(p: Part, doc: Pick<Doc, 'assets'>): PartStats {
  let size: [number, number, number] = [0, 0, 0];
  let volume = 0;
  let reliable = true;
  if (p.prim) {
    const s = primitiveStats(p.prim);
    size = s.size;
    volume = s.volume;
  } else if (p.assetId && doc.assets[p.assetId]) {
    const a = doc.assets[p.assetId];
    size = a.size;
    volume = a.volume;
    reliable = a.closed;
  }
  const sc = p.scale;
  size = [size[0] * Math.abs(sc[0]), size[1] * Math.abs(sc[1]), size[2] * Math.abs(sc[2])];
  volume *= Math.abs(sc[0] * sc[1] * sc[2]);
  const calc = (volume * MATERIALS[p.material].density) / 1e6;
  if (p.massOverride != null) return { size, volume, volumeReliable: reliable, massKg: p.massOverride, massSource: 'manual' };
  return { size, volume, volumeReliable: reliable, massKg: calc, massSource: reliable ? 'calc' : 'estimate' };
}

export interface BomRow {
  pos: number;
  name: string;
  spec: string;
  material: string;
  qty: number;
  unit: string;
  unitMassKg: number;
  totalMassKg: number;
  note: string;
}

export function computeBom(doc: Doc): { rows: BomRow[]; totalKg: number; weldLength: number } {
  const groups = new Map<string, { part: Part; qty: number; stats: PartStats }>();
  for (const id of doc.partOrder) {
    const p = doc.parts[id];
    if (!p) continue;
    const stats = partStats(p, doc);
    const key = [p.name, p.assetId ?? '', JSON.stringify(p.prim ?? ''), p.scale.map((s) => s.toFixed(4)).join(','), p.material, p.massOverride].join('|');
    const g = groups.get(key);
    if (g) g.qty++;
    else groups.set(key, { part: p, qty: 1, stats });
  }
  const rows: BomRow[] = [];
  for (const { part, qty, stats } of groups.values()) {
    const dims = stats.size.map((d) => fmt(d)).join(' × ') + ' mm';
    const spec = part.prim ? PRIMITIVES[part.prim.kind].label : `model ${doc.assets[part.assetId!]?.format.toUpperCase() ?? ''}`;
    rows.push({
      pos: 0,
      name: part.name,
      spec: `${spec}, ${dims}`,
      material: MATERIALS[part.material].label,
      qty,
      unit: 'szt.',
      unitMassKg: stats.massKg,
      totalMassKg: stats.massKg * qty,
      note: stats.massSource === 'manual' ? 'masa podana ręcznie' : stats.massSource === 'estimate' ? 'siatka nieszczelna – masa szacunkowa' : '',
    });
  }

  // Złączne
  const hw = new Map<string, { name: string; spec: string; material: string; qty: number; unitMass: number }>();
  const addHw = (key: string, name: string, spec: string, material: string, unitMass: number, n = 1) => {
    const h = hw.get(key);
    if (h) h.qty += n;
    else hw.set(key, { name, spec, material, qty: n, unitMass });
  };
  let weldLength = 0;
  const welds = new Map<string, { qty: number; length: number }>();
  for (const c of Object.values(doc.connections)) {
    if (c.type === 'bolt' && c.bolt) {
      const b = c.bolt;
      const mat = b.grade === 'A2-70' ? 'Stal nierdzewna A2' : `Stal ${GRADE_LABEL[b.grade]}`;
      addHw(`b${b.size}x${b.length}${b.grade}`, `Śruba ${b.size}×${b.length}`, 'ISO 4017 (łeb sześciokątny)', mat, boltMass(b.size, b.length) / 1000);
      if (b.nut) addHw(`n${b.size}${b.grade}`, `Nakrętka ${b.size}`, 'ISO 4032 / ISO 10511 samohamowna', mat, nutMass(b.size) / 1000);
      if (b.washers) addHw(`w${b.size}`, `Podkładka ${BOLT_SPECS[b.size].hole}`, `ISO 7089 do ${b.size}`, mat, washerMass(b.size) / 1000, b.nut ? 2 : 1);
    } else if (c.type === 'weld' && c.weld) {
      const w = c.weld;
      const len = w.kind === 'circular' ? Math.PI * w.diameter : w.length;
      weldLength += len;
      const key = `${w.kind}|${w.a}|${w.process}`;
      const e = welds.get(key) ?? welds.set(key, { qty: 0, length: 0 }).get(key)!;
      e.qty++;
      e.length += len;
    }
  }
  for (const h of hw.values())
    rows.push({ pos: 0, name: h.name, spec: h.spec, material: h.material, qty: h.qty, unit: 'szt.', unitMassKg: h.unitMass, totalMassKg: h.unitMass * h.qty, note: 'złączne' });
  const weldLabel = { fillet: 'Spoina pachwinowa', butt: 'Spoina czołowa', circular: 'Spoina obwodowa' } as const;
  for (const [key, w] of welds) {
    const [kind, a, process] = key.split('|');
    rows.push({
      pos: 0,
      name: `${weldLabel[kind as keyof typeof weldLabel]} a${a}`,
      spec: `${process}, ${w.qty} szt.`,
      material: 'spoiwo',
      qty: Math.round(w.length),
      unit: 'mm',
      unitMassKg: 0,
      totalMassKg: 0,
      note: 'operacja spawania',
    });
  }
  rows.forEach((r, i) => (r.pos = i + 1));
  const totalKg = rows.reduce((s, r) => s + r.totalMassKg, 0);
  return { rows, totalKg, weldLength };
}

export function bomToCsv(rows: BomRow[], totalKg: number): string {
  const esc = (v: string | number) => {
    const s = typeof v === 'number' ? String(Number(v.toFixed(3))).replace('.', ',') : v;
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const head = ['Lp.', 'Nazwa', 'Specyfikacja', 'Materiał', 'Ilość', 'J.m.', 'Masa jedn. [kg]', 'Masa razem [kg]', 'Uwagi'];
  const lines = [head.join(';')];
  for (const r of rows) lines.push([r.pos, r.name, r.spec, r.material, r.qty, r.unit, r.unitMassKg, r.totalMassKg, r.note].map(esc).join(';'));
  lines.push(['', 'RAZEM', '', '', '', '', '', esc(totalKg), ''].join(';'));
  return '﻿' + lines.join('\r\n');
}

/** Obwiednia zespołu w świecie (do „połóż na podłodze”). */
export function worldBox(objects: THREE.Object3D[]): THREE.Box3 {
  const box = new THREE.Box3();
  for (const o of objects) box.expandByObject(o);
  return box;
}

import * as THREE from 'three';
import { create } from 'zustand';
import type { Asset, Connection, Measure, Part, Pick, PickSnap, Quat, Tool, Vec3 } from './types';
import { decomposeRigid, rigidMatrix, uid } from './lib/math';

export interface Doc {
  assets: Record<string, Asset>;
  parts: Record<string, Part>;
  partOrder: string[];
  connections: Record<string, Connection>;
  measures: Measure[];
}

export interface Settings {
  gridSnap: number; // mm, 0 = wył.
  angleSnap: number; // stopnie, 0 = wył.
  pickSnap: PickSnap;
  showEdges: boolean;
  gizmoSpace: 'world' | 'local';
}

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'error' | 'ok';
}

interface State extends Doc {
  selectedId: string | null;
  selectedConnId: string | null;
  tool: Tool;
  gizmoMode: 'translate' | 'rotate';
  picks: Pick[];
  hover: Pick | null;
  mateFlip: boolean; // false: styk (normalne przeciwne), true: wyrównanie (zgodne)
  mateGap: number;
  settings: Settings;
  projectName: string;
  projectPath: string | null;
  dirty: boolean;
  past: Doc[];
  future: Doc[];
  toasts: Toast[];
  bomOpen: boolean;
  viewRequest: { kind: string; n: number };
  busy: string | null;
}

const emptyDoc = (): Doc => ({ assets: {}, parts: {}, partOrder: [], connections: {}, measures: [] });

export const useStore = create<State>(() => ({
  ...emptyDoc(),
  selectedId: null,
  selectedConnId: null,
  tool: 'select',
  gizmoMode: 'translate',
  picks: [],
  hover: null,
  mateFlip: false,
  mateGap: 0,
  settings: { gridSnap: 1, angleSnap: 15, pickSnap: 'surface', showEdges: true, gizmoSpace: 'world' },
  projectName: 'Nowy projekt',
  projectPath: null,
  dirty: false,
  past: [],
  future: [],
  toasts: [],
  bomOpen: false,
  viewRequest: { kind: 'fit', n: 0 },
  busy: null,
}));

const set = useStore.setState;
const get = useStore.getState;

/* ---------- Historia ---------- */

const snapshot = (): Doc => {
  const s = get();
  return { assets: s.assets, parts: s.parts, partOrder: s.partOrder, connections: s.connections, measures: s.measures };
};

/** Zapamiętuje stan przed zmianą (wywoływać przed każdą operacją edycji). */
export function pushHistory() {
  set((s) => ({ past: [...s.past.slice(-99), snapshot()], future: [], dirty: true }));
}

export function undo() {
  const s = get();
  const prev = s.past[s.past.length - 1];
  if (!prev) return;
  set({ ...prev, past: s.past.slice(0, -1), future: [snapshot(), ...s.future], dirty: true, picks: [] });
  fixSelection();
}

export function redo() {
  const s = get();
  const next = s.future[0];
  if (!next) return;
  set({ ...next, past: [...s.past, snapshot()], future: s.future.slice(1), dirty: true, picks: [] });
  fixSelection();
}

function fixSelection() {
  const s = get();
  if (s.selectedId && !s.parts[s.selectedId]) set({ selectedId: null });
  if (s.selectedConnId && !s.connections[s.selectedConnId]) set({ selectedConnId: null });
}

/* ---------- Komunikaty ---------- */

let toastId = 0;
export function toast(text: string, kind: Toast['kind'] = 'info') {
  const id = ++toastId;
  set((s) => ({ toasts: [...s.toasts, { id, text, kind }] }));
  setTimeout(() => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })), kind === 'error' ? 7000 : 3500);
}

/* ---------- Dokument ---------- */

export function newDocument() {
  set({
    ...emptyDoc(),
    selectedId: null,
    selectedConnId: null,
    picks: [],
    past: [],
    future: [],
    projectName: 'Nowy projekt',
    projectPath: null,
    dirty: false,
    tool: 'select',
  });
}

export function loadDocument(doc: Doc, name: string, path: string | null) {
  set({ ...doc, selectedId: null, selectedConnId: null, picks: [], past: [], future: [], projectName: name, projectPath: path, dirty: false });
  requestView('fit');
}

export function addAsset(a: Asset) {
  set((s) => ({ assets: { ...s.assets, [a.id]: a } }));
}

export function addPart(p: Omit<Part, 'id'> & { id?: string }, opts: { history?: boolean; select?: boolean } = {}) {
  if (opts.history !== false) pushHistory();
  const part: Part = { ...p, id: p.id ?? uid('part') };
  set((s) => ({
    parts: { ...s.parts, [part.id]: part },
    partOrder: [...s.partOrder, part.id],
    ...(opts.select !== false ? { selectedId: part.id, selectedConnId: null } : {}),
  }));
  return part.id;
}

export function updatePart(id: string, patch: Partial<Part>, history = true) {
  if (!get().parts[id]) return;
  if (history) pushHistory();
  set((s) => ({ parts: { ...s.parts, [id]: { ...s.parts[id], ...patch } } }));
}

export function deletePart(id: string) {
  pushHistory();
  set((s) => {
    const parts = { ...s.parts };
    delete parts[id];
    const connections: Record<string, Connection> = {};
    for (const c of Object.values(s.connections)) {
      const ids = c.partIds.filter((p) => p !== id);
      if (c.anchorId === id || ids.length === 0 || (c.type === 'weld' && ids.length < 2)) continue;
      connections[c.id] = { ...c, partIds: ids };
    }
    return {
      parts,
      connections,
      partOrder: s.partOrder.filter((p) => p !== id),
      selectedId: s.selectedId === id ? null : s.selectedId,
    };
  });
  fixSelection();
}

export function duplicatePart(id: string) {
  const p = get().parts[id];
  if (!p) return;
  const { id: _old, ...rest } = p;
  return addPart({ ...rest, name: p.name + ' (kopia)', position: [p.position[0] + 50, p.position[1] + 50, p.position[2]] });
}

/* ---------- Zespoły sztywne (części połączone spawami/śrubami) ---------- */

export function rigidGroup(id: string, connections = get().connections): string[] {
  const adj = new Map<string, Set<string>>();
  for (const c of Object.values(connections))
    for (const a of c.partIds) for (const b of c.partIds) if (a !== b) (adj.get(a) ?? adj.set(a, new Set()).get(a)!).add(b);
  const seen = new Set([id]);
  const stack = [id];
  while (stack.length) for (const n of adj.get(stack.pop()!) ?? []) if (!seen.has(n)) (seen.add(n), stack.push(n));
  return [...seen];
}

export function allGroups(): string[][] {
  const s = get();
  const done = new Set<string>();
  const groups: string[][] = [];
  for (const id of s.partOrder) {
    if (done.has(id)) continue;
    const g = rigidGroup(id, s.connections).filter((x) => s.parts[x]);
    g.forEach((x) => done.add(x));
    groups.push(s.partOrder.filter((x) => g.includes(x)));
  }
  return groups;
}

/** Ustawia położenie części i przenosi razem z nią cały zespół, do którego należy. */
export function setPartTransform(id: string, position: Vec3, quaternion: Quat, propagate = true) {
  const s = get();
  const p = s.parts[id];
  if (!p) return;
  const delta = rigidMatrix({ position, quaternion }).multiply(rigidMatrix(p).invert());
  applyDelta(propagate ? rigidGroup(id) : [id], delta);
}

export function applyDelta(ids: string[], delta: THREE.Matrix4) {
  set((s) => {
    const parts = { ...s.parts };
    for (const gid of ids) {
      const gp = parts[gid];
      if (!gp) continue;
      parts[gid] = { ...gp, ...decomposeRigid(delta.clone().multiply(rigidMatrix(gp))) };
    }
    return { parts };
  });
}

/* ---------- Połączenia ---------- */

export function addConnection(c: Omit<Connection, 'id'>) {
  pushHistory();
  const conn: Connection = { ...c, id: uid('conn') };
  set((s) => ({ connections: { ...s.connections, [conn.id]: conn }, selectedConnId: conn.id, selectedId: null }));
  return conn.id;
}

export function updateConnection(id: string, patch: Partial<Connection>, history = true) {
  if (history) pushHistory();
  set((s) => ({ connections: { ...s.connections, [id]: { ...s.connections[id], ...patch } } }));
}

export function deleteConnection(id: string) {
  pushHistory();
  set((s) => {
    const connections = { ...s.connections };
    delete connections[id];
    return { connections, selectedConnId: s.selectedConnId === id ? null : s.selectedConnId };
  });
}

export function detachPart(id: string) {
  const s = get();
  const affected = Object.values(s.connections).filter((c) => c.partIds.includes(id));
  if (!affected.length) return;
  pushHistory();
  set((st) => {
    const connections = { ...st.connections };
    for (const c of affected) delete connections[c.id];
    return { connections };
  });
  toast(`Usunięto ${affected.length} połączeń części`, 'ok');
}

/* ---------- Pomiary ---------- */

export function addMeasure(a: Vec3, b: Vec3) {
  pushHistory();
  set((s) => ({ measures: [...s.measures, { id: uid('meas'), a, b }] }));
}
export function removeMeasure(id: string) {
  pushHistory();
  set((s) => ({ measures: s.measures.filter((m) => m.id !== id) }));
}
export function clearMeasures() {
  if (!get().measures.length) return;
  pushHistory();
  set({ measures: [] });
}

/* ---------- Interfejs ---------- */

export function setTool(tool: Tool) {
  set({ tool, picks: [], hover: null });
}

export function select(id: string | null) {
  set({ selectedId: id, selectedConnId: null });
}
export function selectConnection(id: string | null) {
  set({ selectedConnId: id, selectedId: null });
}

export function updateSettings(patch: Partial<Settings>) {
  set((s) => ({ settings: { ...s.settings, ...patch } }));
}

export function requestView(kind: string) {
  set((s) => ({ viewRequest: { kind, n: s.viewRequest.n + 1 } }));
}

export { get as getState, set as setState };

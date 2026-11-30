import * as THREE from 'three';
import { create } from 'zustand';
import {
  addAsset, addConnection, addMeasure, addPart, applyDelta, getState, loadDocument, newDocument, pushHistory,
  rigidGroup, select, setState, toast,
} from './store';
import type { BoltParams, BoltSize, Pick, PrimitiveKind, SourceFormat, SubMesh, Vec3 } from './types';
import { detectFormat, formatDefaults, parseModel, UNIT_SCALE, type Unit } from './lib/importers';
import { buildAsset, meshesBounds, mergeByColor, normalizeMeshes, PRIMITIVES, primitiveStats, registerAssetMeshes } from './lib/geometry';
import { openModels, openProject as pickProject, saveFile, type OpenedFile } from './lib/platform';
import { parseProject, serializeProject } from './lib/project';
import { buildExportScene, exportGLB, exportOBJ, exportSTL } from './lib/exporters';
import { bomToCsv, computeBom, worldBox } from './lib/bom';
import { partObjects, probeBoltStack } from './lib/picking';
import { toLocal, weldDirection } from './lib/connections3d';
import { recommendedLength } from './lib/fasteners';
import { q4, uid, v3 } from './lib/math';

/* ---------- Import modeli ---------- */

export interface PendingImport {
  key: string;
  name: string;
  format: SourceFormat;
  meshes: SubMesh[];
  rawSize: Vec3;
  unit: Unit;
  yUp: boolean;
}

export const useImport = create<{ items: PendingImport[] }>(() => ({ items: [] }));

export async function importModels() {
  await importFiles(await openModels());
}

/** Import z listy plików (okno dialogowe lub przeciągnięcie na okno). */
export async function importFiles(files: OpenedFile[]) {
  if (!files.length) return;
  const items: PendingImport[] = [];
  for (const f of files) {
    const format = detectFormat(f.name);
    if (!format) {
      toast(`Nieobsługiwany format: ${f.name}`, 'error');
      continue;
    }
    setState({ busy: `Wczytywanie ${f.name}…` });
    try {
      const meshes = mergeByColor(await parseModel(format, f.data));
      const s = meshesBounds(meshes).getSize(new THREE.Vector3());
      items.push({ key: uid('imp'), name: f.name.replace(/\.[^.]+$/, ''), format, meshes, rawSize: [s.x, s.y, s.z], ...formatDefaults(format) });
    } catch (e) {
      toast(`${f.name}: ${(e as Error).message}`, 'error');
    } finally {
      setState({ busy: null });
    }
  }
  if (items.length) useImport.setState({ items });
}

export function confirmImport() {
  const { items } = useImport.getState();
  useImport.setState({ items: [] });
  if (!items.length) return;
  pushHistory();
  let x = sceneMaxX();
  let last = '';
  for (const it of items) {
    const size = normalizeMeshes(it.meshes, UNIT_SCALE[it.unit], it.yUp);
    const id = uid('asset');
    registerAssetMeshes(id, it.meshes);
    const asset = buildAsset(id, it.name, it.format, it.meshes, size);
    addAsset(asset);
    x += size[0] / 2 + (x === 0 ? 0 : 40);
    last = addPart(
      {
        name: it.name,
        assetId: id,
        position: [x, 0, size[2] / 2],
        quaternion: [0, 0, 0, 1],
        scale: [1, 1, 1],
        material: it.format === 'step' || it.format === 'iges' ? 'steel' : 'abs',
        useFileColors: true,
        color: null,
        massOverride: null,
        visible: true,
      },
      { history: false },
    );
    x += size[0] / 2;
    if (!asset.closed) toast(`${it.name}: siatka nie jest szczelna – masa będzie szacunkowa`, 'info');
  }
  select(last);
  requestFit();
  toast(`Zaimportowano ${items.length} ${items.length === 1 ? 'model' : 'modele'}`, 'ok');
}

function sceneMaxX() {
  const objs = [...partObjects.values()];
  if (!objs.length) return 0;
  const b = worldBox(objs);
  return b.isEmpty() ? 0 : b.max.x;
}

function requestFit() {
  setTimeout(() => setState((s) => ({ viewRequest: { kind: 'fit', n: s.viewRequest.n + 1 } })), 50);
}

/* ---------- Profile ---------- */

export function addPrimitive(kind: PrimitiveKind) {
  const info = PRIMITIVES[kind];
  const params = { ...info.defaults };
  const st = primitiveStats({ kind, params });
  const x = sceneMaxX();
  addPart({
    name: info.defaultName(params),
    prim: { kind, params },
    position: [x + (x ? 40 : 0) + st.size[0] / 2, 0, st.size[2] / 2],
    quaternion: [0, 0, 0, 1],
    scale: [1, 1, 1],
    material: 'steel',
    useFileColors: false,
    color: null,
    massOverride: null,
    visible: true,
  });
}

/* ---------- Narzędzia wskazywania ---------- */

let lastBoltSize: BoltSize = 'M8';
export const rememberBoltSize = (s: BoltSize) => (lastBoltSize = s);

export function handlePick(pick: Pick) {
  const s = getState();
  const picks = [...s.picks, pick];
  switch (s.tool) {
    case 'mate': {
      if (picks.length < 2) return setState({ picks });
      const [a, b] = picks;
      if (rigidGroup(a.partId).includes(b.partId)) {
        toast('Obie powierzchnie należą do tego samego zespołu. Wskaż inną część.', 'error');
        return setState({ picks: [a] });
      }
      const nA = v3(a.normal), nB = v3(b.normal);
      const target = s.mateFlip ? nB.clone() : nB.clone().negate();
      const q = new THREE.Quaternion().setFromUnitVectors(nA, target);
      const dest = v3(b.point).addScaledVector(nB, s.mateGap);
      const delta = new THREE.Matrix4()
        .makeTranslation(dest.x, dest.y, dest.z)
        .multiply(new THREE.Matrix4().makeRotationFromQuaternion(q))
        .multiply(new THREE.Matrix4().makeTranslation(-a.point[0], -a.point[1], -a.point[2]));
      pushHistory();
      applyDelta(rigidGroup(a.partId), delta);
      setState({ picks: [], tool: 'select', selectedId: a.partId, selectedConnId: null });
      toast('Dopasowano powierzchnie. Możesz teraz obrócić część wokół osi styku.', 'ok');
      return;
    }
    case 'weld': {
      if (picks.length < 2) return setState({ picks });
      const [a, b] = picks;
      if (a.partId === b.partId) {
        toast('Spoina łączy dwie różne części – wskaż drugą część.', 'error');
        return setState({ picks: [a] });
      }
      createWeld(a, b);
      return setState({ picks: [] });
    }
    case 'bolt': {
      createBolt(pick);
      return setState({ picks: [] });
    }
    case 'measure': {
      if (picks.length < 2) return setState({ picks });
      addMeasure(picks[0].point, picks[1].point);
      const d = v3(picks[0].point).distanceTo(v3(picks[1].point));
      toast(`Odległość: ${d.toFixed(2)} mm`, 'ok');
      return setState({ picks: [] });
    }
  }
}

function createWeld(a: Pick, b: Pick) {
  const { parts } = getState();
  const A = parts[a.partId];
  let point = v3(b.point);
  let dir = weldDirection(v3(a.normal), v3(b.normal));
  let kind: 'fillet' | 'circular' = 'fillet';
  let diameter = 30;
  // Rura/pręt dospawany końcem – spoina obwodowa wokół osi profilu.
  if (A.prim && (A.prim.kind === 'tube' || A.prim.kind === 'rod')) {
    const axis = new THREE.Vector3(0, 0, 1).applyQuaternion(q4(A.quaternion)).normalize();
    const c = v3(A.position);
    const t = v3(a.point).sub(c).dot(axis);
    const half = (A.prim.params.l * A.scale[2]) / 2;
    if (Math.abs(Math.abs(t) - half) < Math.max(15, A.prim.params.d)) {
      kind = 'circular';
      dir = axis;
      diameter = A.prim.params.d * Math.max(A.scale[0], A.scale[1]);
      point = c.addScaledVector(axis, Math.sign(t) * half);
    }
  }
  const local = toLocal(A, [point.x, point.y, point.z], [dir.x, dir.y, dir.z]);
  addConnection({
    type: 'weld',
    partIds: [a.partId, b.partId],
    anchorId: a.partId,
    ...local,
    weld: { kind, a: 3, length: 30, diameter, process: 'MIG' },
  });
  toast(kind === 'circular' ? 'Dodano spoinę obwodową' : 'Dodano spoinę. Długość i grubość ustawisz w panelu po prawej.', 'ok');
}

function createBolt(p: Pick) {
  const { parts } = getState();
  const point = v3(p.point), n = v3(p.normal);
  const stack = probeBoltStack(point, n);
  const partIds = stack.partIds.length ? stack.partIds : [p.partId];
  const bolt: BoltParams = { size: lastBoltSize, grade: '8.8', grip: stack.grip, nut: true, washers: true, length: 0 };
  bolt.length = recommendedLength(bolt);
  const local = toLocal(parts[p.partId], p.point, p.normal);
  addConnection({ type: 'bolt', partIds, anchorId: p.partId, ...local, bolt });
  toast(
    partIds.length > 1
      ? `Śruba ${bolt.size}×${bolt.length} łączy ${partIds.length} części (pakiet ${bolt.grip} mm)`
      : `Śruba ${bolt.size}×${bolt.length} przechodzi tylko przez jedną część. Sprawdź, czy części do siebie przylegają.`,
    partIds.length > 1 ? 'ok' : 'info',
  );
}

/** Ponownie przebija pakiet dla istniejącej śruby (po przesunięciu części). */
export function reprobeBolt(connId: string) {
  const s = getState();
  const c = s.connections[connId];
  const A = s.parts[c?.anchorId];
  if (!c?.bolt || !A) return;
  const pos = v3(c.localPos).applyMatrix4(new THREE.Matrix4().compose(v3(A.position), q4(A.quaternion), v3(A.scale)));
  const dir = v3(c.localDir).applyQuaternion(q4(A.quaternion)).normalize();
  const st = probeBoltStack(pos, dir);
  const bolt = { ...c.bolt, grip: st.grip };
  bolt.length = recommendedLength(bolt);
  pushHistory();
  setState((x) => ({ connections: { ...x.connections, [connId]: { ...c, bolt, partIds: st.partIds.length ? st.partIds : c.partIds } } }));
  toast(`Pakiet ${st.grip} mm, ${st.partIds.length} części → ${bolt.size}×${bolt.length}`, 'ok');
}

/* ---------- Operacje na częściach ---------- */

export function dropToFloor(id: string) {
  const ids = rigidGroup(id);
  const box = worldBox(ids.map((i) => partObjects.get(i)).filter(Boolean) as THREE.Object3D[]);
  if (box.isEmpty()) return;
  pushHistory();
  applyDelta(ids, new THREE.Matrix4().makeTranslation(0, 0, -box.min.z));
}

/* ---------- Projekt ---------- */

export function newProject() {
  if (getState().dirty && !confirm('Porzucić niezapisane zmiany?')) return;
  newDocument();
}

export async function openProjectFile() {
  if (getState().dirty && !confirm('Porzucić niezapisane zmiany?')) return;
  const f = await pickProject();
  if (!f) return;
  try {
    setState({ busy: 'Wczytywanie projektu…' });
    const { doc, name } = parseProject(f.text);
    loadDocument(doc, name, f.path || null);
    toast(`Otwarto: ${f.name}`, 'ok');
  } catch (e) {
    toast(`Nie udało się otworzyć projektu: ${(e as Error).message}`, 'error');
  } finally {
    setState({ busy: null });
  }
}

export async function saveProject(saveAs = false) {
  const s = getState();
  const text = serializeProject(s, s.projectName);
  const r = await saveFile({
    path: saveAs ? null : s.projectPath,
    defaultName: `${s.projectName}.cforge`,
    filterName: 'Projekt CraftForge',
    extensions: ['cforge'],
    data: text,
  });
  if (!r) return;
  setState({ projectPath: r.path || null, dirty: false, projectName: r.name.replace(/\.cforge$/, '') || s.projectName });
  toast(`Zapisano: ${r.name}`, 'ok');
}

/* ---------- Eksport ---------- */

export async function exportModel(kind: 'stl' | 'glb' | 'obj', onlySelected = false) {
  const s = getState();
  const ids = onlySelected && s.selectedId ? rigidGroup(s.selectedId) : undefined;
  if (!Object.keys(s.parts).length) return toast('Projekt jest pusty', 'error');
  setState({ busy: 'Eksport…' });
  try {
    const scene = buildExportScene(s, ids);
    const data = kind === 'stl' ? exportSTL(scene) : kind === 'obj' ? exportOBJ(scene) : await exportGLB(scene);
    const r = await saveFile({ defaultName: `${s.projectName}.${kind}`, filterName: kind.toUpperCase(), extensions: [kind], data });
    if (r) toast(`Wyeksportowano ${r.name}`, 'ok');
  } catch (e) {
    toast(`Błąd eksportu: ${(e as Error).message}`, 'error');
  } finally {
    setState({ busy: null });
  }
}

export async function exportBomCsv() {
  const s = getState();
  const { rows, totalKg } = computeBom(s);
  const r = await saveFile({ defaultName: `${s.projectName} - BOM.csv`, filterName: 'CSV', extensions: ['csv'], data: bomToCsv(rows, totalKg) });
  if (r) toast(`Zapisano zestawienie ${r.name}`, 'ok');
}

export async function exportScreenshot() {
  const canvas = document.querySelector('canvas');
  if (!canvas) return;
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) return;
  const r = await saveFile({ defaultName: `${getState().projectName}.png`, filterName: 'PNG', extensions: ['png'], data: new Uint8Array(await blob.arrayBuffer()) });
  if (r) toast(`Zapisano zrzut ${r.name}`, 'ok');
}

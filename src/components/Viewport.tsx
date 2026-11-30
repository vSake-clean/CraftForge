import * as THREE from 'three';
import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useThree, type ThreeEvent } from '@react-three/fiber';
import { GizmoHelper, GizmoViewport, Grid, Html, Line, OrbitControls, TransformControls } from '@react-three/drei';
import { acceleratedRaycast, computeBoundsTree, disposeBoundsTree } from 'three-mesh-bvh';
import { useShallow } from 'zustand/react/shallow';
import {
  getState, pushHistory, rigidGroup, select, selectConnection, setPartTransform, setState, useStore,
} from '../store';
import { handlePick } from '../actions';
import { edgesFor, getAssetGeometries, primitiveGeometry } from '../lib/geometry';
import { MATERIALS } from '../lib/materials';
import { buildConnectionObject } from '../lib/connections3d';
import { partObjects, pickFromIntersection } from '../lib/picking';
import { DEG, fmt, toQuat, toVec3, v3 } from '../lib/math';
import { worldBox } from '../lib/bom';
import type { Pick } from '../types';

// CAD: oś Z w górę, szybkie trafianie promieniem w duże siatki.
THREE.Object3D.DEFAULT_UP.set(0, 0, 1);
THREE.BufferGeometry.prototype.computeBoundsTree = computeBoundsTree as never;
THREE.BufferGeometry.prototype.disposeBoundsTree = disposeBoundsTree;
THREE.Mesh.prototype.raycast = acceleratedRaycast;

/** Kliknięcie (a nie przeciągnięcie widoku). */
const isClick = (e: ThreeEvent<MouseEvent>) => e.delta <= 4;

export function Viewport() {
  const downAt = useRef<[number, number]>([0, 0]);
  return (
    <div className="viewport">
      <Canvas
        frameloop="demand"
        dpr={[1, 1.5]}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        camera={{ position: [900, -1300, 800], fov: 40, near: 1, far: 500000, up: [0, 0, 1] }}
        onPointerDown={(e) => (downAt.current = [e.clientX, e.clientY])}
        onPointerMissed={(e) => {
          if (Math.hypot(e.clientX - downAt.current[0], e.clientY - downAt.current[1]) > 4) return;
          const s = getState();
          if (s.tool === 'select') setState({ selectedId: null, selectedConnId: null });
        }}
      >
        <color attach="background" args={['#1b1f26']} />
        <hemisphereLight args={['#dfe8f5', '#2a2a2a', 1.1]} />
        <directionalLight position={[2000, -1500, 3000]} intensity={1.6} />
        <directionalLight position={[-2000, 1500, 1000]} intensity={0.5} />
        <Grid
          rotation={[Math.PI / 2, 0, 0]}
          infiniteGrid
          cellSize={10}
          sectionSize={100}
          cellColor="#2b313b"
          sectionColor="#3d4656"
          fadeDistance={9000}
          fadeStrength={1.5}
          cellThickness={0.6}
          sectionThickness={1}
        />
        <SceneContent />
        <OrbitControls makeDefault zoomToCursor enableDamping={false} />
        <CameraController />
        <TestHook />
        <GizmoHelper alignment="bottom-right" margin={[70, 70]}>
          <GizmoViewport axisColors={['#e5484d', '#46a758', '#3e8bff']} labelColor="#fff" />
        </GizmoHelper>
      </Canvas>
      <ToolHint />
    </div>
  );
}

function SceneContent() {
  const partOrder = useStore((s) => s.partOrder);
  const connIds = useStore(useShallow((s) => Object.keys(s.connections)));
  return (
    <>
      {partOrder.map((id) => (
        <PartView key={id} id={id} />
      ))}
      {connIds.map((id) => (
        <ConnectionView key={id} id={id} />
      ))}
      <Measures />
      <PickMarkers />
      <SelectionGizmo />
    </>
  );
}

/* ---------- Część ---------- */

const PartView = memo(function PartView({ id }: { id: string }) {
  const part = useStore((s) => s.parts[id]);
  const selected = useStore((s) => s.selectedId === id);
  const groupMate = useStore((s) => !!s.selectedId && s.selectedId !== id && rigidGroup(s.selectedId, s.connections).includes(id));
  const tool = useStore((s) => s.tool);
  const showEdges = useStore((s) => s.settings.showEdges);
  const assetGeoms = useMemo(
    () => (part?.prim ? [{ geometry: primitiveGeometry(part.prim), color: null }] : part?.assetId ? getAssetGeometries(part.assetId) : []),
    [part?.prim, part?.assetId],
  );

  useEffect(() => {
    for (const { geometry } of assetGeoms) if (!geometry.boundsTree) geometry.computeBoundsTree();
  }, [assetGeoms]);
  useEffect(() => () => void partObjects.delete(id), [id]);

  if (!part) return null;
  const md = MATERIALS[part.material];
  const picking = tool !== 'select';

  const onClick = (e: ThreeEvent<MouseEvent>) => {
    if (!isClick(e)) return;
    e.stopPropagation();
    if (!picking) return select(id);
    const s = getState();
    const p = pickFromIntersection(e, e.ray, s.settings.pickSnap);
    if (p) handlePick(p);
  };
  const onMove = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const p = pickFromIntersection(e, e.ray, getState().settings.pickSnap);
    setState({ hover: p });
  };

  return (
    <group
      ref={(o) => {
        if (o) partObjects.set(id, o);
      }}
      userData={{ partId: id }}
      position={part.position}
      quaternion={part.quaternion}
      scale={part.scale}
      visible={part.visible}
      onClick={onClick}
      onPointerMove={picking ? onMove : undefined}
      onPointerOut={picking ? () => setState({ hover: null }) : undefined}
    >
      {assetGeoms.map(({ geometry, color }, i) => {
        const c = part.color ?? (part.useFileColors && color ? new THREE.Color(...color).getStyle() : md.color);
        const edges = showEdges ? edgesFor(geometry) : null;
        return (
          <group key={i}>
            <mesh geometry={geometry}>
              <meshStandardMaterial
                color={c}
                metalness={md.metalness}
                roughness={md.roughness}
                side={THREE.DoubleSide}
                emissive={selected ? '#2f6bff' : groupMate ? '#3a5f9f' : '#000000'}
                emissiveIntensity={selected ? 0.4 : groupMate ? 0.12 : 0}
                polygonOffset
                polygonOffsetFactor={1}
                polygonOffsetUnits={1}
              />
            </mesh>
            {edges && (
              <lineSegments geometry={edges} raycast={() => null}>
                <lineBasicMaterial color={selected ? '#9fc0ff' : '#0b0d10'} transparent opacity={selected ? 0.9 : 0.55} />
              </lineSegments>
            )}
          </group>
        );
      })}
    </group>
  );
});

/* ---------- Połączenia (spawy, śruby) ---------- */

const ConnectionView = memo(function ConnectionView({ id }: { id: string }) {
  const conn = useStore((s) => s.connections[id]);
  const anchor = useStore((s) => (conn ? s.parts[conn.anchorId] : undefined));
  const selected = useStore((s) => s.selectedConnId === id);
  const tool = useStore((s) => s.tool);
  const obj = useMemo(
    () => (conn && anchor ? buildConnectionObject(conn, { [anchor.id]: anchor }, selected) : null),
    [conn, anchor, selected],
  );
  useEffect(
    () => () =>
      obj?.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).geometry.dispose();
      }),
    [obj],
  );
  if (!obj) return null;
  return (
    <primitive
      object={obj}
      onClick={(e: ThreeEvent<MouseEvent>) => {
        if (tool !== 'select' || !isClick(e)) return;
        e.stopPropagation();
        selectConnection(id);
      }}
    />
  );
});

/* ---------- Pomiary ---------- */

function Measures() {
  const measures = useStore((s) => s.measures);
  return (
    <>
      {measures.map((m) => {
        const a = v3(m.a), b = v3(m.b);
        const mid = a.clone().add(b).multiplyScalar(0.5);
        const d = b.clone().sub(a);
        return (
          <group key={m.id}>
            <Line points={[a, b]} color="#ffd166" lineWidth={2} depthTest={false} renderOrder={10} />
            <Html position={mid} center className="measure-label" zIndexRange={[20, 0]}>
              <b>{fmt(d.length(), 2)} mm</b>
              <span>
                Δx {fmt(d.x)} · Δy {fmt(d.y)} · Δz {fmt(d.z)}
              </span>
            </Html>
          </group>
        );
      })}
    </>
  );
}

/* ---------- Znaczniki wskazań ---------- */

function PickMarkers() {
  const picks = useStore((s) => s.picks);
  const hover = useStore((s) => s.hover);
  const tool = useStore((s) => s.tool);
  const camera = useThree((s) => s.camera);
  if (tool === 'select') return null;
  const size = (p: Pick) => Math.max(1.5, camera.position.distanceTo(v3(p.point)) * 0.006);
  return (
    <>
      {picks.map((p, i) => (
        <Marker key={i} pick={p} size={size(p)} color="#ffb020" />
      ))}
      {hover && <Marker pick={hover} size={size(hover)} color="#4fd1ff" />}
    </>
  );
}

function Marker({ pick, size, color }: { pick: Pick; size: number; color: string }) {
  const p = v3(pick.point);
  const end = p.clone().addScaledVector(v3(pick.normal), size * 8);
  return (
    <group>
      <mesh position={p} renderOrder={11} raycast={() => null}>
        <sphereGeometry args={[size, 16, 12]} />
        <meshBasicMaterial color={color} depthTest={false} transparent />
      </mesh>
      <Line points={[p, end]} color={color} lineWidth={2} depthTest={false} renderOrder={11} />
    </group>
  );
}

/* ---------- Gizmo przesuwania/obrotu ---------- */

function SelectionGizmo() {
  const { selectedId, tool, gizmoMode, settings } = useStore(
    useShallow((s) => ({ selectedId: s.selectedId, tool: s.tool, gizmoMode: s.gizmoMode, settings: s.settings })),
  );
  const visible = useStore((s) => (s.selectedId ? s.parts[s.selectedId]?.visible : false));
  const [obj, setObj] = useState<THREE.Object3D | null>(null);
  useEffect(() => setObj(selectedId ? partObjects.get(selectedId) ?? null : null), [selectedId]);
  const pushed = useRef(false);
  if (!obj || !selectedId || tool !== 'select' || !visible) return null;
  return (
    <TransformControls
      object={obj}
      mode={gizmoMode}
      space={settings.gizmoSpace}
      size={0.9}
      translationSnap={settings.gridSnap || null}
      rotationSnap={settings.angleSnap ? settings.angleSnap * DEG : null}
      onMouseDown={() => (pushed.current = false)}
      onObjectChange={() => {
        if (!pushed.current) {
          pushHistory();
          pushed.current = true;
        }
        setPartTransform(selectedId, toVec3(obj.position), toQuat(obj.quaternion));
      }}
    />
  );
}

/* ---------- Kamera: dopasowanie i widoki standardowe ---------- */

const VIEW_DIRS: Record<string, THREE.Vector3> = {
  iso: new THREE.Vector3(1, -1.3, 0.9),
  front: new THREE.Vector3(0, -1, 0),
  back: new THREE.Vector3(0, 1, 0),
  right: new THREE.Vector3(1, 0, 0),
  left: new THREE.Vector3(-1, 0, 0),
  top: new THREE.Vector3(0, -0.0001, 1),
};

function CameraController() {
  const req = useStore((s) => s.viewRequest);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controls = useThree((s) => s.controls) as unknown as { target: THREE.Vector3; update(): void } | null;
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    if (!controls || req.n === 0) return;
    if (req.kind === 'zoomIn' || req.kind === 'zoomOut') {
      // Przybliżanie klawiszami = / - (jak kółko myszy, względem środka obrotu).
      const k = req.kind === 'zoomIn' ? 0.8 : 1.25;
      camera.position.sub(controls.target).multiplyScalar(k).add(controls.target);
      controls.update();
      invalidate();
      return;
    }
    const sel = getState().selectedId;
    const ids = req.kind === 'selection' && sel ? rigidGroup(sel) : [...partObjects.keys()];
    const objs = ids.map((i) => partObjects.get(i)).filter((o): o is THREE.Object3D => !!o && o.visible);
    const box = objs.length ? worldBox(objs) : new THREE.Box3(new THREE.Vector3(-300, -300, 0), new THREE.Vector3(300, 300, 300));
    const sphere = box.getBoundingSphere(new THREE.Sphere());
    const r = Math.max(sphere.radius, 50);
    const dist = r / Math.sin((camera.fov * DEG) / 2) * 1.1;
    const dir =
      VIEW_DIRS[req.kind] ?? camera.position.clone().sub(controls.target).normalize();
    camera.position.copy(sphere.center).addScaledVector(dir.clone().normalize(), dist);
    camera.near = Math.max(0.5, dist / 2000);
    camera.far = dist * 50;
    camera.updateProjectionMatrix();
    controls.target.copy(sphere.center);
    controls.update();
    invalidate();
  }, [req, camera, controls, invalidate]);
  return null;
}

/* ---------- Podpowiedź narzędzia ---------- */

function ToolHint() {
  const { tool, picks } = useStore(useShallow((s) => ({ tool: s.tool, picks: s.picks.length })));
  const text: Record<string, string[]> = {
    mate: ['Wskaż powierzchnię części, którą chcesz przesunąć', 'Wskaż powierzchnię docelową (część zostanie do niej przyłożona)'],
    weld: ['Wskaż pierwszą spawaną część (np. koniec rury)', 'Wskaż miejsce spoiny na drugiej części'],
    bolt: ['Wskaż powierzchnię po stronie łba śruby. Oś śruby będzie prostopadła do powierzchni'],
    measure: ['Wskaż pierwszy punkt', 'Wskaż drugi punkt'],
  };
  if (tool === 'select') return null;
  const steps = text[tool];
  return (
    <div className="tool-hint">
      <span className="step">
        {Math.min(picks + 1, steps.length)}/{steps.length}
      </span>
      {steps[Math.min(picks, steps.length - 1)]}
      <span className="esc">Esc – anuluj</span>
    </div>
  );
}

/** W trybie testów (?test) udostępnia stan sceny. */
function TestHook() {
  const state = useThree();
  if (new URLSearchParams(location.search).has('test')) (window as unknown as Record<string, unknown>).__three = state;
  return null;
}

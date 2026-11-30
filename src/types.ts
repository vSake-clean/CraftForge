export type Vec3 = [number, number, number];
export type Quat = [number, number, number, number];
export type RGB = [number, number, number];

/** Surowa siatka (współrzędne w mm, oś Z w górę, wyśrodkowana). */
export interface SubMesh {
  positions: Float32Array;
  indices: Uint32Array | null;
  color: RGB | null;
}

export type SourceFormat = 'stl' | 'obj' | 'glb' | 'step' | 'iges';

/** Model zaimportowany z pliku – może być użyty w wielu częściach. */
export interface Asset {
  id: string;
  name: string;
  format: SourceFormat;
  size: Vec3; // wymiary obwiedni w mm
  volume: number; // mm³
  closed: boolean; // czy siatka jest szczelna (objętość wiarygodna)
  triangles: number;
}

export type PrimitiveKind = 'box' | 'rod' | 'tube' | 'rectTube' | 'angle';

export interface PrimitiveDef {
  kind: PrimitiveKind;
  params: Record<string, number>;
}

export type MaterialKey =
  | 'steel'
  | 'stainless'
  | 'chromoly'
  | 'alu6061'
  | 'alu7075'
  | 'titanium'
  | 'carbon'
  | 'abs'
  | 'pla'
  | 'nylon'
  | 'rubber'
  | 'copper'
  | 'liion';

export interface Part {
  id: string;
  name: string;
  assetId?: string;
  prim?: PrimitiveDef;
  position: Vec3;
  quaternion: Quat;
  scale: Vec3;
  material: MaterialKey;
  useFileColors: boolean;
  color: string | null; // nadpisanie koloru
  massOverride: number | null; // kg – np. dla gotowych komponentów (silnik, sterownik)
  visible: boolean;
}

export type WeldKind = 'fillet' | 'butt' | 'circular';

export interface WeldParams {
  kind: WeldKind;
  a: number; // grubość spoiny (mm)
  length: number; // mm (dla liniowej)
  diameter: number; // mm (dla obwodowej)
  process: 'MIG' | 'MAG' | 'TIG';
}

export type BoltSize = 'M4' | 'M5' | 'M6' | 'M8' | 'M10' | 'M12' | 'M14' | 'M16';

export interface BoltParams {
  size: BoltSize;
  length: number;
  grade: '8.8' | '10.9' | '12.9' | 'A2-70';
  grip: number; // grubość łączonego pakietu (mm)
  nut: boolean;
  washers: boolean;
}

export interface Connection {
  id: string;
  type: 'weld' | 'bolt';
  partIds: string[];
  anchorId: string; // część, do której przypięty jest punkt połączenia
  localPos: Vec3; // w układzie lokalnym anchorId
  localDir: Vec3; // kierunek (oś śruby / kierunek spoiny) w układzie lokalnym anchorId
  weld?: WeldParams;
  bolt?: BoltParams;
}

export interface Measure {
  id: string;
  a: Vec3;
  b: Vec3;
}

export type Tool = 'select' | 'mate' | 'weld' | 'bolt' | 'measure';
export type PickSnap = 'surface' | 'vertex' | 'edge';

/** Punkt wskazany w scenie. */
export interface Pick {
  partId: string;
  point: Vec3; // świat
  normal: Vec3; // świat, skierowana do kamery
}

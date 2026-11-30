import type { MaterialKey } from '../types';

export interface MaterialDef {
  label: string;
  density: number; // g/cm³
  color: string;
  metalness: number;
  roughness: number;
}

export const MATERIALS: Record<MaterialKey, MaterialDef> = {
  steel: { label: 'Stal S235/S355', density: 7.85, color: '#8a9099', metalness: 0.7, roughness: 0.45 },
  chromoly: { label: 'Stal 25CrMo4 (chromoly)', density: 7.85, color: '#6f7a86', metalness: 0.75, roughness: 0.4 },
  stainless: { label: 'Stal nierdzewna 304', density: 7.93, color: '#b8bec6', metalness: 0.8, roughness: 0.3 },
  alu6061: { label: 'Aluminium 6061-T6', density: 2.7, color: '#c9ced6', metalness: 0.65, roughness: 0.38 },
  alu7075: { label: 'Aluminium 7075-T6', density: 2.81, color: '#bfc6cf', metalness: 0.65, roughness: 0.35 },
  titanium: { label: 'Tytan Gr5', density: 4.43, color: '#9c9a94', metalness: 0.7, roughness: 0.4 },
  carbon: { label: 'Włókno węglowe', density: 1.6, color: '#2a2d31', metalness: 0.2, roughness: 0.35 },
  copper: { label: 'Miedź', density: 8.96, color: '#b87333', metalness: 0.85, roughness: 0.35 },
  abs: { label: 'ABS', density: 1.04, color: '#3d4148', metalness: 0, roughness: 0.6 },
  pla: { label: 'PLA', density: 1.24, color: '#e0e0e0', metalness: 0, roughness: 0.55 },
  nylon: { label: 'PA12 / Nylon', density: 1.01, color: '#d8d4cc', metalness: 0, roughness: 0.7 },
  rubber: { label: 'Guma', density: 1.15, color: '#1d1f22', metalness: 0, roughness: 0.9 },
  liion: { label: 'Ogniwa Li-ion (pakiet)', density: 2.4, color: '#2f5f8a', metalness: 0.2, roughness: 0.5 },
};

export const MATERIAL_KEYS = Object.keys(MATERIALS) as MaterialKey[];

import type { BoltParams, BoltSize } from '../types';

/** Wymiary wg ISO 4017 (śruba), ISO 4032 (nakrętka), ISO 7089 (podkładka). */
export interface BoltSpec {
  d: number; // średnica nominalna
  pitch: number;
  s: number; // rozmiar klucza
  k: number; // wysokość łba
  m: number; // wysokość nakrętki
  washerOD: number;
  washerT: number;
  hole: number; // otwór przelotowy (średni, ISO 273)
}

export const BOLT_SPECS: Record<BoltSize, BoltSpec> = {
  M4: { d: 4, pitch: 0.7, s: 7, k: 2.8, m: 3.2, washerOD: 9, washerT: 0.8, hole: 4.5 },
  M5: { d: 5, pitch: 0.8, s: 8, k: 3.5, m: 4.7, washerOD: 10, washerT: 1, hole: 5.5 },
  M6: { d: 6, pitch: 1, s: 10, k: 4, m: 5.2, washerOD: 12, washerT: 1.6, hole: 6.6 },
  M8: { d: 8, pitch: 1.25, s: 13, k: 5.3, m: 6.8, washerOD: 16, washerT: 1.6, hole: 9 },
  M10: { d: 10, pitch: 1.5, s: 16, k: 6.4, m: 8.4, washerOD: 20, washerT: 2, hole: 11 },
  M12: { d: 12, pitch: 1.75, s: 18, k: 7.5, m: 10.8, washerOD: 24, washerT: 2.5, hole: 13.5 },
  M14: { d: 14, pitch: 2, s: 21, k: 8.8, m: 12.8, washerOD: 28, washerT: 2.5, hole: 15.5 },
  M16: { d: 16, pitch: 2, s: 24, k: 10, m: 14.8, washerOD: 30, washerT: 3, hole: 17.5 },
};

export const BOLT_SIZES = Object.keys(BOLT_SPECS) as BoltSize[];

export const STANDARD_LENGTHS = [
  8, 10, 12, 16, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 90, 100, 110, 120, 130, 140, 150, 160, 180, 200,
];

/** Najkrótsza normowa długość, która przejdzie przez pakiet z podkładkami i nakrętką (+2 zwoje zapasu). */
export function recommendedLength(b: Pick<BoltParams, 'size' | 'grip' | 'nut' | 'washers'>): number {
  const sp = BOLT_SPECS[b.size];
  const need = b.grip + (b.washers ? sp.washerT * (b.nut ? 2 : 1) : 0) + (b.nut ? sp.m + 2 * sp.pitch : 0);
  return STANDARD_LENGTHS.find((l) => l >= need) ?? Math.ceil(need / 10) * 10;
}

const STEEL = 7.85e-3; // g/mm³
const hexArea = (s: number) => (Math.sqrt(3) / 2) * s * s;

export function boltMass(size: BoltSize, length: number): number {
  const sp = BOLT_SPECS[size];
  return (hexArea(sp.s) * sp.k + Math.PI * (sp.d / 2) ** 2 * length * 0.92) * STEEL;
}
export function nutMass(size: BoltSize): number {
  const sp = BOLT_SPECS[size];
  return (hexArea(sp.s) - Math.PI * (sp.d / 2) ** 2) * sp.m * STEEL;
}
export function washerMass(size: BoltSize): number {
  const sp = BOLT_SPECS[size];
  return Math.PI * ((sp.washerOD / 2) ** 2 - (sp.hole / 2) ** 2) * sp.washerT * STEEL;
}

export const GRADE_LABEL: Record<BoltParams['grade'], string> = {
  '8.8': 'kl. 8.8 ocynk',
  '10.9': 'kl. 10.9',
  '12.9': 'kl. 12.9',
  'A2-70': 'A2-70 (nierdzewna)',
};

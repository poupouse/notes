import type { FluenceGrade } from './models';

export const FLUENCE_GRADES: FluenceGrade[] = ['CM1', 'CM2', '6e'];
export type FluenceTone = 'danger' | 'warning' | 'success';

// Official September cutoffs (Repères CM1/CM2 2026 and DEPP 6e).
// June green targets: French cycle 3 curriculum, BO 17 April 2025.
// June orange cutoffs: next grade's September positioning (including 5e).
const anchors: Record<FluenceGrade, { start: [number, number]; end: [number, number] }> = {
  CM1: { start: [70, 90], end: [90, 110] },
  CM2: { start: [90, 110], end: [90, 120] },
  '6e': { start: [90, 120], end: [110, 130] },
};

export const isFluenceGrade = (value: string): value is FluenceGrade =>
  FLUENCE_GRADES.includes(value as FluenceGrade);

export const isReadingDate = (value: string): boolean => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
};

export const localReadingDate = (date = new Date()): string =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

/** App convention: September positioning, linear progress Oct–June, summer held at June. */
export const fluenceThresholds = (grade: FluenceGrade, date: string): { orange: number; green: number } => {
  if (!isReadingDate(date)) throw new Error('Date de passation invalide');
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  const schoolYear = month >= 9 ? year : year - 1;
  const start = Date.UTC(schoolYear, 8, 30);
  const end = Date.UTC(schoolYear + 1, 5, 30);
  const progress = Math.max(0, Math.min(1, (Date.parse(`${date}T00:00:00Z`) - start) / (end - start)));
  const interpolate = (index: 0 | 1): number => Math.ceil(
    anchors[grade].start[index] + progress * (anchors[grade].end[index] - anchors[grade].start[index]),
  );
  return { orange: interpolate(0), green: interpolate(1) };
};

export const fluenceTone = (words: number, grade: FluenceGrade, date: string): FluenceTone => {
  const thresholds = fluenceThresholds(grade, date);
  return words >= thresholds.green ? 'success' : words >= thresholds.orange ? 'warning' : 'danger';
};

export const FLUENCE_LABELS: Record<FluenceTone, string> = {
  success: 'Repère atteint', warning: 'À consolider', danger: 'Accompagnement nécessaire',
};

export const fluenceLegend = (grade: FluenceGrade, date: string): string => {
  const { orange, green } = fluenceThresholds(grade, date);
  return `${grade} · rouge < ${orange} · orange ${orange}–${green - 1} · vert ≥ ${green} mots/min`;
};

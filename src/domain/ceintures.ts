import type { CeintureLevel } from './models';

export const DEFAULT_CEINTURE_LEVELS = [
  { name: 'blanche', color: '#ffffff' },
  { name: 'jaune', color: '#f8dc58' },
  { name: 'orange', color: '#ef9b45' },
  { name: 'rose', color: '#e98aa8' },
  { name: 'vert clair', color: '#98c878' },
  { name: 'vert foncé', color: '#438b57' },
  { name: 'bleu clair', color: '#72b9dd' },
  { name: 'bleu foncé', color: '#3970a8' },
  { name: 'violet', color: '#8062a9' },
  { name: 'mauve', color: '#b083b8' },
  { name: 'marron', color: '#98633f' },
  { name: 'noir', color: '#303b38' },
  { name: 'bronze', color: '#b87d55' },
  { name: 'argent', color: '#b8bec4' },
  { name: 'or', color: '#d6b43c' },
] as const;

const isColor = (value: unknown): value is string => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value);

export const ceintureColor = (level: CeintureLevel, index: number): string =>
  isColor(level.color) ? level.color.toLowerCase() : DEFAULT_CEINTURE_LEVELS[index % DEFAULT_CEINTURE_LEVELS.length].color;

/** Parse the modal draft without mutating the category or its stable IDs. */
export const parseCeintureLevels = (
  raw: string,
  previous: CeintureLevel[],
  createId: () => string,
): CeintureLevel[] => {
  let draft: unknown;
  try { draft = JSON.parse(raw); } catch { throw new Error('La liste des ceintures est invalide.'); }
  if (!Array.isArray(draft) || !draft.length) throw new Error('Conservez au moins une ceinture dans cette catégorie.');
  const seen = new Set<string>();
  return draft.map((item: unknown, index) => {
    if (typeof item !== 'object' || item === null) throw new Error('Une ceinture est invalide.');
    const level = item as Partial<CeintureLevel>;
    if (typeof level.id !== 'string' || !level.id || seen.has(level.id)) throw new Error('Chaque ceinture doit avoir un identifiant unique.');
    seen.add(level.id);
    if (typeof level.name !== 'string' || !level.name.trim()) throw new Error('Indiquez le nom de chaque ceinture.');
    if (!isColor(level.color)) throw new Error('Choisissez une couleur valide pour chaque ceinture.');
    if (level.competencyId !== undefined && typeof level.competencyId !== 'string') throw new Error('La compétence associée est invalide.');
    const existing = previous.find((candidate) => candidate.id === level.id);
    return {
      ...existing,
      id: existing?.id ?? createId(),
      name: level.name.trim(),
      color: level.color.toLowerCase(),
      sortOrder: index,
      competencyId: level.competencyId?.trim() || undefined,
    };
  });
};

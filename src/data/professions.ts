import type { Profession } from '../types/character';
import professionData from './professions.json';

// Alle Professionen aus dem Regel-Wiki, generiert von scripts/wiki/gen_professions.py
export const PROFESSIONS = professionData as unknown as Profession[];
export const PROFESSION_BY_ID = new Map(PROFESSIONS.map(p => [p.id, p]));

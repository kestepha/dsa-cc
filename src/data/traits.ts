import type { Trait } from '../types/character';
import traitData from './traits.json';
import recommendationData from './traitRecommendations.json';

// Generiert aus dem Regel-Wiki (Vorteile, Nachteile, Sonderfertigkeiten), Stand 2026-10
export const TRAITS = traitData as Trait[];
export const TRAIT_BY_ID = new Map(TRAITS.map(t => [t.id, t]));

// Empfehlungen je Kultur (Typische/Untypische …) und Profession (Empfohlene/Ungeeignete …, Sonderfertigkeiten)
export interface TraitRecommendation { recommended?: string[]; unsuitable?: string[] }
export const TRAIT_RECOMMENDATIONS = recommendationData as {
  culture: Record<string, TraitRecommendation>;
  profession: Record<string, TraitRecommendation>;
  professionUrls: Record<string, string>;
};

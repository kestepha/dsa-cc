import type { Trait } from '../types/character';
import traitData from './traits.json';
import recommendationData from './traitRecommendations.json';

// Generiert aus dem Regel-Wiki (Vorteile, Nachteile, Sonderfertigkeiten), Stand 2026-10
export const TRAITS = traitData as Trait[];
export const TRAIT_BY_ID = new Map(TRAITS.map(t => [t.id, t]));

// Kauft der Homunculus mit eigenen AP, nicht der Held; bis es Begleiter gibt, nur in alten Speicherständen (siehe NEXT_STEPS.md)
export const isCompanionTrait = (t: Trait): boolean => t.category === 'Homunculusfähigkeiten';

// Im Wiki umbenannte Einträge (12/2026): alte -> neue ID, für Dateien ohne `version`.
// „Aura der Friedfertigkeit“ hieß die SF der Tsakirche; dieselbe ID gehört jetzt der gleichnamigen SF der Traviakirche
export const RENAMED_TRAITS: Record<string, string> = {
  'karmal:aura-der-friedfertigkeit': 'karmal:friedensaura',
  'karmal:aura-der-friedfertigkeit-zsahh': 'karmal:friedliche-ausstrahlung',
  'karmal:beistand-gegen-einflusszauberei-h-szint': 'karmal:schild-gegen-einflusszauberei',
  'karmal:eidechsenhaut-zsahh': 'karmal:lederhaut',
  'karmal:erfrierung-verursachen-achaz': 'karmal:vereisung',
  'karmal:erholsamer-schlaf-zsahh': 'karmal:entspannender-schlaf',
  'karmal:fliegende-steine-trollzacker': 'karmal:wirbelnde-steine',
  'karmal:glueckskind': 'karmal:glueck-mit-dir',
  'karmal:macht-der-namenlosen-klinge-i-xiii': 'karmal:macht-der-namenlosen-klinge',
  'karmal:magieentzug-tairach': 'karmal:tairachs-magieentzug',
  'karmal:pflanzenerkennung-zsahh': 'karmal:pflanzenbestimmung',
  'karmal:pflanzensuche-zsahh': 'karmal:heilpflanzenernte',
  'karmal:stich-der-vision': 'karmal:stich-der-visionen',
  'magisch:rudelerschaffung': 'magisch:rudelerschaffung-transmutationen',
};

// Empfehlungen je Kultur (Typische/Untypische …) und Profession (Empfohlene/Ungeeignete …, Sonderfertigkeiten)
export interface TraitRecommendation { recommended?: string[]; unsuitable?: string[] }
export const TRAIT_RECOMMENDATIONS = recommendationData as {
  culture: Record<string, TraitRecommendation>;
  profession: Record<string, TraitRecommendation>;
  professionUrls: Record<string, string>;
};

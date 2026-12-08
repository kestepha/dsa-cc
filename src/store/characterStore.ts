import { create } from 'zustand';
import type { Character, CharacterProperties, CombatTechnique, ChosenTrait, PropertyKey, SpeciesChoice, Talent } from '../types/character';
import { TRAIT_BY_ID } from '../data/traits';
import { PROFESSION_BY_ID } from '../data/professions';
import { PROPERTY_KEYS } from '../types/character';
import { DEFAULT_ERFAHRUNGSGRAD, ERFAHRUNGSGRADE } from '../data/erfahrungsgrade';
import { SPECIES } from '../data/species';
import { applySpeciesMods, calculateAPBreakdown, canAddTrait, canIncreaseTalent, getBoughtTalentPoints, canIncreaseCombatTechnique, getBoughtCombatTechniquePoints, canSelectProfession, getProfessionPackage, calculatePropertySum, canIncreaseProperty, canDecreaseProperty, getChoiceKey, getPropertyMax } from '../utils/apCalculator';

const DEFAULT_PROPERTIES: CharacterProperties = {
  MU: 8, KL: 8, IN: 8, CH: 8, FF: 8, GE: 8, KO: 8, KK: 8,
};

interface CharacterState {
  character: Character;
  currentStep: number;

  // Actions
  setName: (name: string) => void;
  setErfahrungsgrad: (id: string) => void;
  setSpecies: (speciesId: string) => void;
  setSpeciesChoice: (choiceKey: string, property: PropertyKey) => void;
  setCultura: (cultureId: string) => void;
  setProfession: (professionId: string) => void;
  setProfessionVariant: (variantId: string) => void;
  setProfessionChoice: (key: string, options: string[]) => void;
  setLanguage: (name: string, level: number) => void; // Stufe 0 entfernt
  toggleScript: (name: string) => void;
  addTrait: (id: string) => void;
  updateTrait: (index: number, patch: Partial<ChosenTrait>) => void;
  removeTrait: (index: number) => void;
  increaseProperty: (prop: PropertyKey) => void;
  decreaseProperty: (prop: PropertyKey) => void;
  changeTalent: (talent: Talent, delta: 1 | -1) => void;
  changeCombatTechnique: (kt: CombatTechnique, delta: 1 | -1) => void;
  setStep: (step: number) => void;
  resetCharacter: () => void;
  loadCharacter: (character: Character) => void;
  getAPBreakdown: () => ReturnType<typeof calculateAPBreakdown>;
  getSpeciesBaseProperties: () => CharacterProperties;
}

const createDefaultCharacter = (): Character => ({
  name: '',
  erfahrungsgradId: DEFAULT_ERFAHRUNGSGRAD,
  speciesChoice: { speciesId: '', propertyChoices: {} },
  cultureId: '',
  professionId: '',
  properties: { ...DEFAULT_PROPERTIES },
  talents: {},
  combatTechniques: {},
  traits: [],
  professionVariant: '',
  professionChoices: {},
  languages: [],
  scripts: [],
});

export const useCharacterStore = create<CharacterState>((set, get) => ({
  character: createDefaultCharacter(),
  currentStep: 0,

  setName: (name) => set(s => ({ character: { ...s.character, name } })),

  setErfahrungsgrad: (id) => set(s => {
    if (id === s.character.erfahrungsgradId) return s;
    // Keep bought points unless they break the new level's caps
    const eg = ERFAHRUNGSGRADE.find(e => e.id === id);
    const props = s.character.properties;
    const { speciesId, propertyChoices } = s.character.speciesChoice;
    const base = applySpeciesMods(speciesId, propertyChoices);
    const fits = eg && PROPERTY_KEYS.every(k => props[k] <= getPropertyMax(eg.maxProperty, base[k])) && calculatePropertySum(props) <= eg.maxPropertySum;
    const properties = fits ? props : base;
    return { character: { ...s.character, erfahrungsgradId: id, properties } };
  }),

  setSpecies: (speciesId) => set(s => {
    if (speciesId === s.character.speciesChoice.speciesId) return s;
    const species = SPECIES.find(sp => sp.id === speciesId);
    const newPropertyChoices: Record<string, PropertyKey> = {};

    // Pre-select first option for each choice
    if (species) {
      for (const mod of species.propertyMods) {
        if (mod.property === 'CHOICE' && mod.choices && mod.choices.length > 0) {
          newPropertyChoices[getChoiceKey(speciesId, mod)] = mod.choices[0];
        }
      }
    }

    const newSpeciesChoice: SpeciesChoice = { speciesId, propertyChoices: newPropertyChoices };
    const newProps = speciesId ? applySpeciesMods(speciesId, newPropertyChoices) : { ...DEFAULT_PROPERTIES };

    return {
      character: {
        ...s.character,
        speciesChoice: newSpeciesChoice,
        properties: newProps,
        cultureId: '',
        professionId: '',
        professionVariant: '',
        professionChoices: {},
      },
    };
  }),

  setSpeciesChoice: (choiceKey, property) => set(s => {
    const { speciesId, propertyChoices } = s.character.speciesChoice;
    if (propertyChoices[choiceKey] === property) return s;
    const newPropertyChoices = { ...propertyChoices, [choiceKey]: property };
    const oldBase = applySpeciesMods(speciesId, propertyChoices);
    const newProps = applySpeciesMods(speciesId, newPropertyChoices);
    // Move the species mod, keep the bought points
    for (const key of PROPERTY_KEYS) {
      newProps[key] += s.character.properties[key] - oldBase[key];
    }
    return { character: { ...s.character, speciesChoice: { speciesId, propertyChoices: newPropertyChoices }, properties: newProps } };
  }),

  // Changing culture can drop the profession's cultureConstraint, so the profession is reset
  setCultura: (cultureId) => set(s => (
    cultureId === s.character.cultureId ? s : { character: { ...s.character, cultureId, professionId: '', professionVariant: '', professionChoices: {} } }
  )),

  // Mindestwerte der Profession werden angehoben (kostet Eigenschafts-AP) und sind danach gesperrt
  setProfession: (professionId) => set(s => {
    if (professionId === s.character.professionId || !canSelectProfession(s.character, professionId).allowed) return s;
    const character = { ...s.character, professionId, professionVariant: '', professionChoices: {} };
    const min = getProfessionPackage(character)?.minProperties ?? {};
    const properties = { ...character.properties };
    for (const k of PROPERTY_KEYS) properties[k] = Math.max(properties[k], min[k] ?? 0);
    return { character: { ...character, properties } };
  }),

  setProfessionVariant: (variantId) => set(s => ({ character: { ...s.character, professionVariant: variantId } })),

  setProfessionChoice: (key, options) => set(s => ({
    character: { ...s.character, professionChoices: { ...s.character.professionChoices, [key]: options } },
  })),

  setLanguage: (name, level) => set(s => {
    const rest = s.character.languages.filter(l => l.name !== name);
    return { character: { ...s.character, languages: level > 0 ? [...rest, { name, level }] : rest } };
  }),

  toggleScript: (name) => set(s => {
    const has = s.character.scripts.includes(name);
    return { character: { ...s.character, scripts: has ? s.character.scripts.filter(n => n !== name) : [...s.character.scripts, name] } };
  }),

  addTrait: (id) => set(s => {
    if (!canAddTrait(s.character, id).allowed) return s;
    const option = TRAIT_BY_ID.get(id)?.options?.[0].label;
    return { character: { ...s.character, traits: [...s.character.traits, { id, level: 1, ...(option ? { option } : {}) }] } };
  }),

  updateTrait: (index, patch) => set(s => ({
    character: { ...s.character, traits: s.character.traits.map((c, i) => (i === index ? { ...c, ...patch } : c)) },
  })),

  removeTrait: (index) => set(s => ({ character: { ...s.character, traits: s.character.traits.filter((_, i) => i !== index) } })),

  increaseProperty: (prop) => set(s => {
    if (!canIncreaseProperty(prop, s.character).allowed) return s;
    const newProps = { ...s.character.properties, [prop]: s.character.properties[prop] + 1 };
    return { character: { ...s.character, properties: newProps } };
  }),

  decreaseProperty: (prop) => set(s => {
    const check = canDecreaseProperty(prop, s.character);
    if (!check.allowed) return s;

    const newProps = { ...s.character.properties, [prop]: s.character.properties[prop] - 1 };
    return { character: { ...s.character, properties: newProps } };
  }),

  changeTalent: (talent, delta) => set(s => {
    const bought = getBoughtTalentPoints(s.character, talent);
    if (delta > 0 ? !canIncreaseTalent(s.character, talent).allowed : bought === 0) return s;
    return { character: { ...s.character, talents: { ...s.character.talents, [talent.name]: bought + delta } } };
  }),

  changeCombatTechnique: (kt, delta) => set(s => {
    const bought = getBoughtCombatTechniquePoints(s.character, kt);
    if (delta > 0 ? !canIncreaseCombatTechnique(s.character, kt).allowed : bought === 0) return s;
    return { character: { ...s.character, combatTechniques: { ...s.character.combatTechniques, [kt.name]: bought + delta } } };
  }),

  setStep: (step) => set({ currentStep: step }),

  resetCharacter: () => set({ character: createDefaultCharacter(), currentStep: 0 }),

  // ältere Exporte haben noch keine Vor-/Nachteile und Sonderfertigkeiten
  loadCharacter: (character) => set(() => {
    const profession = PROFESSION_BY_ID.get(character.professionId);
    const variant = profession?.variants?.some(v => v.id === character.professionVariant) ? character.professionVariant! : '';
    return {
      character: {
        ...character, talents: character.talents ?? {}, combatTechniques: character.combatTechniques ?? {}, traits: character.traits ?? [], professionId: profession ? character.professionId : '', professionVariant: variant,
        professionChoices: profession ? character.professionChoices ?? {} : {}, languages: character.languages ?? [], scripts: character.scripts ?? [],
      },
      currentStep: 0,
    };
  }),

  getAPBreakdown: () => calculateAPBreakdown(get().character),

  getSpeciesBaseProperties: () => {
    const { character } = get();
    if (!character.speciesChoice.speciesId) return { ...DEFAULT_PROPERTIES };
    return applySpeciesMods(character.speciesChoice.speciesId, character.speciesChoice.propertyChoices);
  },
}));

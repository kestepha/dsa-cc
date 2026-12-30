import { create } from 'zustand';
import type { Character, CharacterProperties, CombatTechnique, Spell, ChosenTrait, PropertyKey, SpeciesChoice, Talent } from '../types/character';
import { TRAIT_BY_ID } from '../data/traits';
import { PROFESSION_BY_ID } from '../data/professions';
import { PROPERTY_KEYS } from '../types/character';
import { DEFAULT_ERFAHRUNGSGRAD, ERFAHRUNGSGRADE } from '../data/erfahrungsgrade';
import { SPECIES } from '../data/species';
import { applySpeciesMods, getFreeTraitOption, getKnowledgeThemes, getSpeciesTraitLevel, calculateAPBreakdown, canAddTrait, canIncreaseTalent, getBoughtTalentPoints, canIncreaseCombatTechnique, getBoughtCombatTechniquePoints, canLearnSpell, canRaiseSpell, getSpellEntries, isMandatorySpell, getTraditions, canSelectProfession, canSelectVariant, reachesGrade, getProfessionPackage, calculatePropertySum, canIncreaseProperty, canDecreaseProperty, getChoiceKey, getPropertyMax } from '../utils/apCalculator';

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
  learnSpell: (spell: Spell) => void;
  changeSpell: (name: string, delta: 1 | -1) => void; // −1 bei FW 0 bzw. Zaubertrick: wieder entfernen
  removeSpell: (name: string) => void;
  resetSpell: (name: string) => void; // zurück auf den Paketwert
  resetSpells: () => void;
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
  spells: {},
  spellCuts: {},
  traits: [],
  professionVariant: '',
  professionChoices: {},
  languages: [],
  scripts: [],
});

// Eigenschaften auf die Mindestwerte der Profession anheben, höchstens bis zum Maximum des Erfahrungsgrads
function withMinProperties(character: Character): Character {
  const min = getProfessionPackage(character)?.minProperties ?? {};
  const maxProperty = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId)?.maxProperty ?? 0;
  const base = applySpeciesMods(character.speciesChoice.speciesId, character.speciesChoice.propertyChoices);
  const properties = { ...character.properties };
  for (const k of PROPERTY_KEYS) properties[k] = Math.max(properties[k], Math.min(min[k] ?? 0, getPropertyMax(maxProperty, base[k])));
  return { ...character, properties };
}

// Profession wechseln oder entfernen: gekaufte Eigenschaftspunkte verfallen, die erste Wahl behält sie
function withProfession(character: Character, professionId: string): Character {
  const { speciesId, propertyChoices } = character.speciesChoice;
  const properties = character.professionId ? applySpeciesMods(speciesId, propertyChoices) : character.properties;
  return withMinProperties({ ...character, properties, professionId, professionVariant: '', professionChoices: {}, spellCuts: {} });
}

// FW eines Zaubers setzen: unter dem Paketwert in `spellCuts`, sonst in `spells`; -1 entfernt, ohne FW gilt wieder das Paket
function withSpell(character: Character, name: string, fw?: number): Character {
  const { [name]: _, ...spells } = character.spells;
  const { [name]: __, ...spellCuts } = character.spellCuts;
  const base = getSpellEntries(character).find(e => e.name === name)?.base ?? null;
  if (fw !== undefined && base !== null && (fw < base || fw === -1)) spellCuts[name] = fw;
  else if (fw !== undefined && fw > (base ?? -1)) spells[name] = fw;
  return { ...character, spells, spellCuts };
}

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
    const character = { ...s.character, erfahrungsgradId: id, properties };
    if (!reachesGrade(character, PROFESSION_BY_ID.get(character.professionId)?.erfahrungsgradId)) return { character: withProfession(character, '') };
    return { character: withMinProperties(character) }; // das Paket kann mit dem Erfahrungsgrad wechseln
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
        spellCuts: {},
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
    cultureId === s.character.cultureId ? s : { character: withProfession({ ...s.character, cultureId }, '') }
  )),

  // Mindestwerte der Profession werden angehoben (kostet Eigenschafts-AP) und sind danach gesperrt
  setProfession: (professionId) => set(s => {
    if (professionId === s.character.professionId || !canSelectProfession(s.character, professionId).allowed) return s;
    return { character: withProfession(s.character, professionId) };
  }),

  setProfessionVariant: (variantId) => set(s => {
    const variant = PROFESSION_BY_ID.get(s.character.professionId)?.variants?.find(v => v.id === variantId);
    if (variantId && !(variant && canSelectVariant(s.character, variant).allowed)) return s;
    return { character: withMinProperties({ ...s.character, professionVariant: variantId }) };
  }),

  setProfessionChoice: (key, options) => set(s => ({
    character: withMinProperties({ ...s.character, professionChoices: { ...s.character.professionChoices, [key]: options } }),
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
    const t = TRAIT_BY_ID.get(id);
    const option = getFreeTraitOption(s.character, id);
    const spec = t?.ranked && getKnowledgeThemes(s.character, id).find(x => x.ready && !x.taken)?.theme;
    const speciesLevel = getSpeciesTraitLevel(s.character, id);
    const traits = speciesLevel ? s.character.traits.filter(c => c.id !== id) : s.character.traits; // ruhende eigene Wahl ersetzen
    return { character: { ...s.character, traits: [...traits, { id, level: speciesLevel + 1, ...(option ? { option } : {}), ...(spec ? { spec } : {}) }] } };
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

  learnSpell: (spell) => set(s => (
    canLearnSpell(s.character, spell).allowed ? { character: { ...s.character, spells: { ...s.character.spells, [spell.name]: 0 } } } : s
  )),

  changeSpell: (name, delta) => set(s => {
    const entry = getSpellEntries(s.character).find(e => e.name === name);
    if (!entry) return s;
    if (delta > 0) {
      return canRaiseSpell(s.character, entry).allowed ? { character: withSpell(s.character, name, entry.value! + 1) } : s;
    }
    // Zaubertricks und Segnungen aus dem Paket haben keinen FW: nur removeSpell
    if (entry.base !== null && (entry.value === null || !entry.spell?.sf)) return s;
    return { character: withSpell(s.character, name, (entry.value ?? 0) - 1) };
  }),

  removeSpell: (name) => set(s => (isMandatorySpell(name, getTraditions(s.character)) ? s : { character: withSpell(s.character, name, -1) })),

  resetSpell: (name) => set(s => ({ character: withSpell(s.character, name) })),

  resetSpells: () => set(s => ({ character: { ...s.character, spells: {}, spellCuts: {} } })),

  setStep: (step) => set({ currentStep: step }),

  resetCharacter: () => set({ character: createDefaultCharacter(), currentStep: 0 }),

  // ältere Exporte haben noch keine Vor-/Nachteile und Sonderfertigkeiten
  loadCharacter: (character) => set(() => {
    const profession = PROFESSION_BY_ID.get(character.professionId);
    const variant = profession?.variants?.some(v => v.id === character.professionVariant) ? character.professionVariant! : '';
    return {
      character: withMinProperties({
        ...character, talents: character.talents ?? {}, combatTechniques: character.combatTechniques ?? {}, spells: character.spells ?? {}, spellCuts: character.spellCuts ?? {}, traits: character.traits ?? [], professionId: profession ? character.professionId : '', professionVariant: variant,
        professionChoices: profession ? character.professionChoices ?? {} : {}, languages: character.languages ?? [], scripts: character.scripts ?? [],
      }),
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

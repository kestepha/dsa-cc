import type { Character, CharacterProperties, ChosenTrait, TraitCondition, DerivedKey, PackageChoice, PackageSpell, PackageTrait, Profession, ProfessionVariant, PropertyKey, APCostBreakdown, PropertyMod, CombatTechnique, Spell, SpellKind, Talent, Trait, TraitKind, TraitOption } from '../types/character';
import { PROPERTY_KEYS } from '../types/character';
import { ERFAHRUNGSGRADE, MAX_ADVANTAGE_AP, MAX_DISADVANTAGE_AP } from '../data/erfahrungsgrade';
import { DERIVED_MODS } from '../data/derivedValues';
import { isCompanionTrait, RENAMED_TRAITS, TRAIT_BY_ID, TRAIT_RECOMMENDATIONS } from '../data/traits';
import { SPECIES } from '../data/species';
import { CULTURES, RENAMED_CULTURES } from '../data/cultures';
import { CULTURE_DETAILS } from '../data/cultureDetails';
import { TALENTS } from '../data/talents';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import { COMBAT_TECHNIQUES, LANGUAGES, RENAMED_SCRIPTS, SCRIPTS, SPELL_BY_NAME, SPELLS } from '../data/reference';

export const BASE_PROPERTY_VALUE = 8;
export const START_PROPERTY_POINTS = BASE_PROPERTY_VALUE * PROPERTY_KEYS.length; // 64, kostenlos

/**
 * Cost to increase a single property from base (8) to a target value.
 * Up to 14: 15 AP per point
 * 15: 30 AP, 16: 45 AP, 17: 60 AP, etc.
 * Formula for value > 14: incremental cost = (value - 13) * 15
 */
export function getPropertyCostFromBase(targetValue: number): number {
  if (targetValue <= BASE_PROPERTY_VALUE) return 0;
  if (targetValue <= 14) {
    return (targetValue - BASE_PROPERTY_VALUE) * 15;
  }
  // Cost up to 14
  let cost = (14 - BASE_PROPERTY_VALUE) * 15; // = 90
  // Cost from 15 to targetValue
  for (let v = 15; v <= targetValue; v++) {
    cost += (v - 13) * 15;
  }
  return cost;
}

/**
 * Highest value a property may reach at creation: the EG maximum plus the species mod
 * (Mensch with KK +1 at Erfahren: 15; Elf with KL -2: 12).
 */
export function getPropertyMax(egMaxProperty: number, speciesMod: number): number {
  return egMaxProperty + speciesMod;
}

/**
 * Calculate the total AP cost for all properties.
 */
export function calculatePropertyAP(properties: CharacterProperties): number {
  return PROPERTY_KEYS.reduce((sum, key) => sum + getPropertyCostFromBase(properties[key]), 0);
}

/**
 * Calculate the sum of all property values.
 */
export function calculatePropertySum(properties: CharacterProperties): number {
  let sum = 0;
  for (const key of PROPERTY_KEYS) {
    sum += properties[key];
  }
  return sum;
}

/**
 * Key under which the player's pick for a CHOICE mod is stored in speciesChoice.propertyChoices.
 */
export function getChoiceKey(speciesId: string, mod: PropertyMod): string {
  return `${speciesId}_${mod.value > 0 ? 'pos' : 'neg'}_${[...(mod.choices ?? [])].sort().join('_')}`;
}

/**
 * Species mods per property (0 if none). They only shift the maximum at creation, never the value
 * (https://dsa.ulisses-regelwiki.de/spezies.html).
 */
export function getSpeciesMods(
  speciesId: string,
  propertyChoices: Record<string, PropertyKey>
): CharacterProperties {
  const mods: CharacterProperties = { MU: 0, KL: 0, IN: 0, CH: 0, FF: 0, GE: 0, KO: 0, KK: 0 };

  const species = SPECIES.find(s => s.id === speciesId);
  if (!species) return mods;

  for (const mod of species.propertyMods) {
    if (mod.property === 'CHOICE' && mod.choices) {
      const chosenProp = propertyChoices[getChoiceKey(speciesId, mod)];
      if (chosenProp) {
        mods[chosenProp] += mod.value;
      }
    } else if (mod.property !== 'CHOICE') {
      mods[mod.property as PropertyKey] += mod.value;
    }
  }

  return mods;
}

/**
 * Get the species property mod choices that need to be made.
 */
export function getSpeciesChoices(speciesId: string): { choiceKey: string; options: PropertyKey[]; value: number }[] {
  const species = SPECIES.find(s => s.id === speciesId);
  if (!species) return [];

  const choices: { choiceKey: string; options: PropertyKey[]; value: number }[] = [];
  for (const mod of species.propertyMods) {
    if (mod.property === 'CHOICE' && mod.choices) {
      choices.push({ choiceKey: getChoiceKey(speciesId, mod), options: mod.choices, value: mod.value });
    }
  }
  return choices;
}

/**
 * Calculate the full AP cost breakdown for a character.
 */
export function calculateAPBreakdown(character: Character): APCostBreakdown {
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const species = SPECIES.find(s => s.id === character.speciesChoice.speciesId);
  const culture = CULTURES.find(c => c.id === character.cultureId);

  const speciesAP = species?.apCost ?? 0;
  const propertyAP = calculatePropertyAP(character.properties);
  const cultureAP = culture?.apCost ?? 0;
  const professionAP = getProfessionPackage(character)?.apCost ?? 0;
  const traits = getAllTraits(character);
  const advantages = getTraitKindAP(traits, ['vorteil']);
  const disadvantages = getTraitKindAP(traits, ['nachteil']);
  const specialAbilities = getTraitKindAP(traits, ['allgemein', 'kampf', 'magisch', 'karmal']);
  const talents = TALENTS.reduce((sum, t) => sum + getTalentAP(character, t), 0) - getTalentCredit(character).spent;
  const combatTechniques = COMBAT_TECHNIQUES.reduce((sum, kt) => sum + getCombatTechniqueAP(character, kt), 0) - getCombatCredit(character).spent;
  const curses = getCurseAP(character);
  const spells = getSpellEntries(character).reduce((sum, e) => sum + e.ap, 0) - Math.min(curses.budget, curses.spent) - getSpellCredit(character).spent;
  const languages = getLanguageAP(character).charged;
  const total = speciesAP + propertyAP + cultureAP + professionAP + advantages - disadvantages + specialAbilities + talents + combatTechniques + spells + languages;
  const maxAP = eg?.ap ?? 1100;
  const propertySum = calculatePropertySum(character.properties);
  const maxPropertySum = eg?.maxPropertySum ?? 100;

  return {
    species: speciesAP,
    properties: propertyAP,
    culture: cultureAP,
    profession: professionAP,
    advantages,
    disadvantages,
    specialAbilities,
    talents,
    combatTechniques,
    spells,
    languages,
    total,
    maxAP,
    remaining: maxAP - total,
    propertySum,
    maxPropertySum,
  };
}

/**
 * Check if a property can be increased given the current state.
 */
export function canIncreaseProperty(
  prop: PropertyKey,
  character: Character,
): { allowed: boolean; reason?: string } {
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  if (!eg) return { allowed: false, reason: 'Ungültiger Erfahrungsgrad' };

  const currentValue = character.properties[prop];
  const { speciesId, propertyChoices } = character.speciesChoice;
  const maxProp = getPropertyMax(eg.maxProperty, getSpeciesMods(speciesId, propertyChoices)[prop]);

  if (currentValue >= maxProp) {
    return { allowed: false, reason: `Maximalwert von ${maxProp} für EG ${eg.name} erreicht` };
  }

  // Check property sum
  const currentSum = calculatePropertySum(character.properties);
  if (currentSum >= eg.maxPropertySum) {
    return { allowed: false, reason: `Eigenschaftssumme von ${eg.maxPropertySum} erreicht` };
  }

  const after = calculateAPBreakdown({ ...character, properties: { ...character.properties, [prop]: currentValue + 1 } });
  if (after.remaining < 0) {
    return { allowed: false, reason: 'Nicht genügend AP' };
  }

  return { allowed: true };
}

/**
 * Check if a property can be decreased.
 */
export function canDecreaseProperty(prop: PropertyKey, character: Character): { allowed: boolean; reason?: string } {
  if (character.properties[prop] <= BASE_PROPERTY_VALUE) {
    return { allowed: false, reason: `Bereits auf dem Startwert ${BASE_PROPERTY_VALUE}` };
  }
  const professionMin = getProfessionPackage(character)?.minProperties[prop] ?? 0;
  if (character.properties[prop] <= professionMin) {
    return { allowed: false, reason: `Mindestwert der Profession (${professionMin})` };
  }

  return { allowed: true };
}

/**
 * Check an imported file before it replaces the character. Each property must be at least
 * 8 and at most its maximum (EG maximum plus the species mod).
 */
// Version 2: IDs aus dem umgebauten Wiki (`RENAMED_TRAITS`); ältere Dateien haben keine `version`
// Version 3: Spezies ändern nur noch die Höchstwerte; Werte 6 und 7 aus früheren Abzügen werden 8
// Version 4: Schriften heißen wie im umgebauten Wiki (`RENAMED_SCRIPTS`)
const FILE_VERSION = 4;
export const exportCharacter = (character: Character): string => JSON.stringify({ version: FILE_VERSION, ...character }, null, 2);

// Kulturen der Spezies; eine ausgeblendete nur, wenn ein alter Speicherstand sie schon hat
export const getSelectableCultures = (character: Character) =>
  CULTURES.filter(c => c.speciesIds.includes(character.speciesChoice.speciesId) && (!c.hidden || c.id === character.cultureId));

export function migrateCharacter(data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  const { version, ...character } = data as { version?: number; traits?: unknown; cultureId?: string; properties?: unknown; scripts?: unknown };
  const renamed = RENAMED_CULTURES[character.cultureId ?? ''];
  if (renamed) character.cultureId = renamed;
  if ((version ?? 0) < 3 && typeof character.properties === 'object' && character.properties !== null) {
    character.properties = Object.fromEntries(Object.entries(character.properties).map(([k, v]) => [k, v === 6 || v === 7 ? BASE_PROPERTY_VALUE : v]));
  }
  if ((version ?? 0) < 4 && Array.isArray(character.scripts)) character.scripts = character.scripts.map(n => RENAMED_SCRIPTS[n] ?? n);
  if (version !== undefined || !Array.isArray(character.traits)) return character;
  return { ...character, traits: character.traits.map(t => (typeof t?.id === 'string' ? { ...t, id: RENAMED_TRAITS[t.id] ?? t.id } : t)) };
}

export function isValidCharacter(data: unknown): data is Character {
  if (typeof data !== 'object' || data === null) return false;
  const c = data as Character;
  const eg = ERFAHRUNGSGRADE.find(e => e.id === c.erfahrungsgradId);
  const choice = c.speciesChoice;
  if (!eg || typeof c.name !== 'string' || typeof c.cultureId !== 'string' || typeof c.professionId !== 'string') return false;
  if (typeof choice !== 'object' || choice === null || typeof choice.propertyChoices !== 'object' || choice.propertyChoices === null) return false;
  if (choice.speciesId !== '' && !SPECIES.some(s => s.id === choice.speciesId)) return false;
  if (!Object.values(choice.propertyChoices).every(p => (PROPERTY_KEYS as readonly unknown[]).includes(p))) return false;
  if (typeof c.properties !== 'object' || c.properties === null) return false;

  if (c.traits !== undefined && !(Array.isArray(c.traits) && c.traits.every(isValidChosenTrait))) return false;
  // unbekannte Profession/Variante (z. B. alte Platzhalter-IDs) verwirft loadCharacter, die Datei bleibt gültig
  if (c.professionVariant !== undefined && typeof c.professionVariant !== 'string') return false;
  if (c.professionChoices !== undefined && (typeof c.professionChoices !== 'object' || c.professionChoices === null
    || !Object.values(c.professionChoices).every(v => Array.isArray(v) && v.every(x => typeof x === 'string')))) return false;
  if (c.talents !== undefined && (typeof c.talents !== 'object' || c.talents === null
    || !Object.entries(c.talents).every(([name, n]) => TALENTS.some(t => t.name === name) && Number.isInteger(n) && n >= 0 && n <= 25))) return false;
  if (c.combatTechniques !== undefined && (typeof c.combatTechniques !== 'object' || c.combatTechniques === null
    || !Object.entries(c.combatTechniques).every(([name, n]) => COMBAT_TECHNIQUES.some(kt => kt.name === name) && Number.isInteger(n) && n >= 0 && n <= 25))) return false;
  if (c.spells !== undefined && (typeof c.spells !== 'object' || c.spells === null
    || !Object.entries(c.spells).every(([name, n]) => SPELL_BY_NAME.has(name) && Number.isInteger(n) && n >= 0 && n <= 25))) return false;
  if (c.spellCuts !== undefined && (typeof c.spellCuts !== 'object' || c.spellCuts === null
    || !Object.values(c.spellCuts).every(n => Number.isInteger(n) && n >= -1 && n <= 25))) return false;
  if (c.languages !== undefined && !(Array.isArray(c.languages) && c.languages.every(l => LANGUAGES.some(x => x.name === l?.name && Number.isInteger(l.level) && l.level >= 1 && l.level <= x.maxLevel)))) return false;
  if (c.scripts !== undefined && !(Array.isArray(c.scripts) && c.scripts.every(n => SCRIPTS.some(x => x.name === n)))) return false;

  const mods = getSpeciesMods(choice.speciesId, choice.propertyChoices);
  return PROPERTY_KEYS.every(k => {
    const v = c.properties[k];
    return Number.isInteger(v) && v >= BASE_PROPERTY_VALUE && v <= getPropertyMax(eg.maxProperty, mods[k]);
  });
}

// Talente: alle starten bei 0, Kultur- und Professionspaket werden addiert (wie in Blanco.pdf), dazu gekaufte Punkte.
// Regeln: https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-8-steigerungen-vornehmen.html
const SF_FACTOR = { A: 1, B: 2, C: 3, D: 4 };

function getTalentPackageValue(character: Character, name: string): number {
  return (CULTURE_DETAILS[character.cultureId]?.packageTalents[name] ?? 0) + (getProfessionPackage(character)?.talents[name] ?? 0);
}

export function getTalentMax(character: Character): number {
  return ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId)?.maxSkill ?? 0;
}

// Gekaufte Punkte, soweit sie unter dem Höchstwert liegen; sinkt er (z. B. andere Profession), kostet der Rest nichts
const boughtPoints = (stored: number | undefined, start: number, max: number) => Math.max(0, Math.min(stored ?? 0, max - start));

// Kostentabelle für Fertigkeiten und Kampftechniken: Schritt auf `value` kostet bis 12 einfach, danach 2-, 3-, 4-fach ...
export function getStepCost(sf: Talent['sf'], value: number): number {
  return Math.max(1, value - 11) * SF_FACTOR[sf];
}

const stepsCost = (sf: Talent['sf'], start: number, bought: number) => {
  let cost = 0;
  for (let v = start + 1; v <= start + bought; v++) cost += getStepCost(sf, v);
  return cost;
};

export function getBoughtTalentPoints(character: Character, talent: Talent): number {
  return boughtPoints(character.talents[talent.name], getTalentPackageValue(character, talent.name), getTalentMax(character));
}

export function getTalentAP(character: Character, talent: Talent): number {
  return stepsCost(talent.sf, getTalentPackageValue(character, talent.name), getBoughtTalentPoints(character, talent));
}

// AP aus dem Professionspaket für Talente nach Wahl: gekaufte Punkte in diesen Talenten bezahlt zuerst das Budget
export function getTalentCredit(character: Character): { budget: number; spent: number; talents: string[]; max?: number } {
  const pkg = getProfessionPackage(character);
  const p = pkg?.profession;
  const b = pkg?.variant?.talentBudget === null ? undefined : p?.talentBudget;
  if (!p || !b) return { budget: 0, spent: 0, talents: [] };
  const talents = TALENTS.filter(t => (b.talents ? b.talents.includes(t.name) : t.group === b.group) && !(b.others && p.talents?.[t.name]));
  const cost = talents.reduce((sum, t) => {
    const start = getTalentPackageValue(character, t.name);
    return sum + stepsCost(t.sf, start, Math.min(getBoughtTalentPoints(character, t), (b.max ?? Infinity) - start));
  }, 0);
  return { budget: b.ap, spent: Math.min(b.ap, cost), talents: talents.map(t => t.name), max: b.max };
}

// Je Held gemerkt (der Store ersetzt ihn bei jeder Änderung): die SF-Liste fragt bei jedem Tastendruck hundertfach danach
const talentValues = new WeakMap<Character, Record<string, number>>();
export function getTalentValues(character: Character): Record<string, number> {
  const values = talentValues.get(character)
    ?? Object.fromEntries(TALENTS.map(t => [t.name, getTalentPackageValue(character, t.name) + getBoughtTalentPoints(character, t)]));
  talentValues.set(character, values);
  return values;
}

export function canIncreaseTalent(character: Character, talent: Talent): { allowed: boolean; reason?: string } {
  const value = getTalentPackageValue(character, talent.name) + getBoughtTalentPoints(character, talent);
  const max = getTalentMax(character);
  if (value >= max) return { allowed: false, reason: `Höchstwert ${max} des Erfahrungsgrads erreicht` };
  const raised = { ...character, talents: { ...character.talents, [talent.name]: getBoughtTalentPoints(character, talent) + 1 } };
  const price = getStepCost(talent.sf, value + 1) - (getTalentCredit(raised).spent - getTalentCredit(character).spent);
  if (price > 0 && calculateAPBreakdown(character).remaining < price) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

// 20 + Leiteigenschaft (manche Traditionen nur zur Hälfte, aufgerundet); bei mehreren Traditionen zählt die höchste
function getEnergy(character: Character, kind: 'magisch' | 'karmal'): number {
  const leads = getAllTraits(character).filter(t => t.id.startsWith(`${kind}:tradition-`)).map(t => {
    const { lead, leadHalf } = TRAIT_BY_ID.get(t.id) ?? {};
    return lead ? Math.ceil(character.properties[lead] / (leadHalf ? 2 : 1)) : 0;
  });
  return 20 + Math.max(0, ...leads);
}

// Permanente AsP eines Traditionsartefakts: Bindung 2 (Bannschwert je nach Waffe), Volumenerweiterung 1 je Stufe; sonst 0
const SWORD_ASP: Record<string, number> = { Dolche: 2, Schwerter: 4, 'Zweihandschwerter*': 8 };
export function getPermanentAsp(t: ChosenTrait): number {
  if (t.id === 'magisch:bindung-des-bannschwerts') return SWORD_ASP[t.option ?? ''] ?? 2;
  if (/^magisch:bindung-(der|des)-/.test(t.id)) return 2;
  return /^magisch:([a-z]+-)?volumenerweiterung/.test(t.id) ? t.level : 0;
}

// Zurückgekauft für je 2 AP (https://dsa.ulisses-regelwiki.de/Erfahrung.html); für KaP gilt dasselbe, aber keine SF kostet permanente KaP
const ASP_BUY_BACK_COST = 2;
export const getBoughtBackAsp = (t: ChosenTrait) => Math.min(t.boughtBack ?? 0, getPermanentAsp(t));

// Bindungen aus der Profession (`free`) zählen nicht: Die Paket-AP enthalten den Rückkauf schon (14 statt 10 AP)
const getLostAsp = (traits: ChosenTrait[]) => traits.filter(t => !t.free).reduce((sum, t) => sum + getPermanentAsp(t) - getBoughtBackAsp(t), 0);

// Basiswerte nach https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-12-basiswerte-berechnen.html
// (die Beispiele dort runden .5 auf). Wundschwelle = KO/2 wie in Blanco.pdf.
export function getDerivedValues(character: Character): Record<DerivedKey, number | null> {
  const p = character.properties;
  const species = SPECIES.find(s => s.id === character.speciesChoice.speciesId);
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const { magic, karma } = getCalling(character);
  const traits = getAllTraits(character);
  // höchste Stufe je Eintrag: Profession und eigene Wahl können denselben mitbringen
  const level = (id: string) => Math.max(0, ...traits.filter(t => t.id === id).map(t => t.level));
  const mod = (key: DerivedKey) => Object.entries(DERIVED_MODS[key] ?? {}).reduce((sum, [id, perLevel]) => sum + perLevel * level(id), 0);
  const oneLegged = traits.some(t => t.id === 'nachteil:verstuemmelt' && t.option === 'Einbeinig');
  const fromSpecies = (base: number | undefined, add: number) => (base === undefined ? null : base + add);
  const speed = species && (oneLegged ? Math.round(species.geGrundwert / 2) : species.geGrundwert); // Einbeinig halbiert nur den Grundwert
  return {
    LE: fromSpecies(species?.leGrundwert, 2 * p.KO + mod('LE')),
    AE: magic ? Math.max(0, getEnergy(character, 'magisch') + mod('AE') - getLostAsp(traits)) : null,
    KE: karma ? getEnergy(character, 'karmal') + mod('KE') : null,
    SK: fromSpecies(species?.skGrundwert, Math.round((p.MU + p.KL + p.IN) / 6) + mod('SK')),
    ZK: fromSpecies(species?.zaGrundwert, Math.round((2 * p.KO + p.KK) / 6) + mod('ZK')),
    AW: Math.round(p.GE / 2) + mod('AW'),
    INI: Math.round((p.MU + p.GE) / 2) + mod('INI'),
    GS: fromSpecies(speed, mod('GS')),
    WS: Math.round(p.KO / 2) + mod('WS'),
    SchiP: eg ? Math.max(0, eg.fatePoints + mod('SchiP')) : null,
  };
}

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
function isValidChosenTrait(c: ChosenTrait): boolean {
  const t = typeof c === 'object' && c !== null ? TRAIT_BY_ID.get(c.id) : undefined;
  return !!t && Number.isInteger(c.level) && c.level >= 1 && c.level <= t.maxLevel
    && (c.option === undefined || !t.options || t.options.some(o => o.label === c.option))
    && (c.spec === undefined || typeof c.spec === 'string') && (c.ap === undefined || isNum(c.ap))
    && (c.boughtBack === undefined || (Number.isInteger(c.boughtBack) && c.boughtBack >= 0));
}

// --- Vorteile, Nachteile, Sonderfertigkeiten

// Gewählte Auswahl; Professionen nennen sie nur in `spec` („Musizieren (Trommeln)“)
function getTraitOption(t: Trait, c: ChosenTrait): TraitOption | undefined {
  return t.options?.find(o => c.option !== undefined ? o.label === c.option : c.spec === o.label || c.spec?.startsWith(`${o.label} `));
}

// AP eines gewählten Eintrags (für Nachteile der Betrag der Gutschrift)
// among: Liste, aus der `chosen` stammt; nur für Einträge nötig, deren Preis mit jeder weiteren Wahl steigt
export function getTraitCost(chosen: ChosenTrait, among: ChosenTrait[] = []): number {
  const t = TRAIT_BY_ID.get(chosen.id);
  if (!t || chosen.free) return 0;
  if (getBoughtBackAsp(chosen)) return getTraitCost({ ...chosen, boughtBack: 0 }, among) + ASP_BUY_BACK_COST * getBoughtBackAsp(chosen);
  if (t.ranked && t.costs) return t.costs[Math.min(Math.max(0, among.filter(c => c.id === chosen.id).indexOf(chosen)), t.costs.length - 1)];
  if (t.costs) return t.costs.slice(chosen.paidLevel ?? 0, chosen.level).reduce((a, b) => a + b, 0);
  if (t.apRange) return Math.min(t.apRange.max, Math.max(t.apRange.min, chosen.ap ?? t.apRange.default));
  // ältere Spielstände: AP von Hand statt Auswahl
  const option = getTraitOption(t, chosen) ?? (chosen.source ? t.options?.[0] : undefined);
  if (!option || option.manual) return Math.max(0, chosen.ap ?? 0);
  const rank = Math.max(0, among.filter(c => c.id === chosen.id && getTraitOption(t, c) === option).indexOf(chosen));
  if (option.maxPaid && rank >= option.maxPaid) return 0;
  return option.cost * (t.rankedOptions ? Math.min(rank + 1, MAX_SPECIALISATIONS) : t.perLevel ? chosen.level : 1);
}

const MAX_SPECIALISATIONS = 3; // je Talent, ab FW 6/12/18

// Nicht wählbare Auswahlen eines Eintrags mit Grund; index: Eintrag in character.traits, dessen Auswahl geändert wird
export function getTraitOptionProblems(character: Character, id: string, index = -1): Map<string, string> {
  const problems = new Map<string, string>();
  const t = TRAIT_BY_ID.get(id);
  if (!t?.options) return problems;
  const own = character.traits[index];
  const without = { ...character, traits: character.traits.filter((_, i) => i !== index) };
  const all = getAllTraits(without);
  const same = all.filter(c => c.id === id);
  const taken = same.map(c => getTraitOption(t, c));
  const isCaster = all.some(c => c.id === 'vorteil:zauberer');
  const talents = getTalentValues(character);

  const exceedsCap = getCapCheck(without, t.kind);

  const getProblem = (o: TraitOption): string | undefined => {
    const count = taken.filter(x => x === o).length;
    const clash = taken.find(x => x && o.excludes?.includes(x.label));
    if (o.caster !== undefined && o.caster !== isCaster) return `Nur ${o.caster ? 'mit' : 'ohne'} Vorteil Zauberer`;
    if (o.forbids && all.some(c => c.id === o.forbids)) return `Vorteil ${o.label} bereits vorhanden`;
    if (t.once && count && !o.specs && !o.manual) return 'Bereits gewählt';
    if (clash) return `Nicht zusammen mit ${clash.label}`;
    if (t.onePerGroup && taken.some(x => x?.group === o.group)) return `${o.group} bereits gewählt`;
    if (t.maxOptions && !count && new Set(taken).size >= t.maxOptions) return `Höchstens ${t.maxOptions} verschiedene`;
    if (t.rankedOptions && count >= MAX_SPECIALISATIONS) return `Höchstens ${MAX_SPECIALISATIONS}-mal je Talent`;
    if (t.rankedOptions && (talents[o.label] ?? 0) < 6 * (count + 1)) return `FW ${6 * (count + 1)} nötig`;
    const missing = [
      ...Object.entries(o.needs?.talents ?? {}).filter(([name, min]) => (talents[name] ?? 0) < min).map(([name, min]) => `${name} ${min}`),
      ...(o.needs?.traits ?? []).filter(x => !all.some(c => c.id === x)).map(x => TRAIT_BY_ID.get(x)?.name ?? x),
      ...(o.needs?.options ?? []).filter(x => !taken.some(y => y?.label === x)).map(x => `Berufsgeheimnis ${x}`),
    ];
    if (missing.length) return `Voraussetzung fehlt: ${missing.join(', ')}`;
    const pick: ChosenTrait = { id, level: own?.level ?? 1, option: o.label, ap: own?.ap };
    return exceedsCap(getTraitCost(pick, [...same, pick]));
  };
  for (const o of t.options) {
    const problem = getProblem(o);
    if (problem) problems.set(o.label, problem);
  }
  return problems;
}

// Vorauswahl beim Hinzufügen: die erste wählbare mit festem Preis
export function getFreeTraitOption(character: Character, id: string): string | undefined {
  const problems = getTraitOptionProblems(character, id);
  return TRAIT_BY_ID.get(id)?.options?.find(o => !o.manual && !problems.has(o.label))?.label;
}

export function getTraitKindAP(traits: ChosenTrait[], kinds: TraitKind[]): number {
  return traits.filter(c => kinds.includes(TRAIT_BY_ID.get(c.id)?.kind as TraitKind)).reduce((sum, c) => sum + getTraitCost(c, traits), 0);
}

// Woher eine Empfehlung kommt (Kultur/Profession), getrennt nach empfohlen und untypisch/ungeeignet
export function getTraitRecommendation(character: Character, id: string): { recommended: string[]; unsuitable: string[] } {
  const sources = [
    ['Kultur', TRAIT_RECOMMENDATIONS.culture[character.cultureId]],
    ['Profession', TRAIT_RECOMMENDATIONS.profession[character.professionId]],
  ] as const;
  return {
    recommended: sources.filter(([, r]) => r?.recommended?.includes(id)).map(([s]) => s),
    unsuitable: sources.filter(([, r]) => r?.unsuitable?.includes(id)).map(([s]) => s),
  };
}

// Worauf sich ein Eintrag bezieht, zum Vergleich in Kleinschreibung: Spezifikation und Auswahl; 'A-Talent' und 'Sicht/Gehör' legen nichts fest
const getSubjects = (c?: ChosenTrait) => [c?.spec, /^[A-D]-|\//.test(c?.option ?? '') ? '' : c?.option].map(x => x?.trim().toLowerCase()).filter(Boolean);

const getLeads = (character: Character, kind: TraitKind) => getAllTraits(character)
  .filter(t => t.id.includes(':tradition-') && (!['magisch', 'karmal'].includes(kind) || t.id.startsWith(`${kind}:`))).flatMap(t => TRAIT_BY_ID.get(t.id)?.lead ?? []);

// 'A, B oder C'
const joinOr = (parts: string[]) => [parts.slice(0, -1).join(', '), parts[parts.length - 1]].filter(Boolean).join(' oder ');

// Unerfüllte, prüfbare Voraussetzungen bis zur Stufe `level`; frei formulierte Voraussetzungen prüft der Spieler selbst
// ignoreIndex: Index in character.traits (der geprüfte Eintrag selbst)
export function getUnmetPrerequisites(character: Character, id: string, level: number, ignoreIndex = -1): string[] {
  const t = TRAIT_BY_ID.get(id);
  const others = [...getGivenTraits(character), ...character.traits.filter((_, i) => i !== ignoreIndex)];
  const own = character.traits[ignoreIndex];
  const subjects = getSubjects(own);
  const roman = (n: number) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n - 1] ?? String(n);
  const getValues = (type: 'talent' | 'combat' | 'spell'): Map<string, number> => new Map(
    type === 'talent' ? Object.entries(getTalentValues(character))
      : type === 'combat' ? getCombatTechniqueValues(character).map(k => [k.name, k.value])
      : getSpellEntries(character).filter(e => !e.removed).map(e => [e.name, e.value ?? 0]));

  const getProblem = (c: TraitCondition): string | undefined => {
    switch (c.type) {
      case 'property': return character.properties[c.property] < c.min ? `${c.property} ${c.min}` : undefined;
      case 'talent': case 'combat': case 'spell': {
        const values = getValues(c.type);
        const known = c.type === 'talent' ? TALENTS : SPELLS;
        const name = c.name ?? known.find(x => subjects.includes(x.name.toLowerCase()))?.name;
        if (name) return (values.get(name) ?? -1) < c.min ? `${name}${c.min ? ` ${c.min}` : ''}` : undefined;
        return [...values.values()].some(v => v >= c.min) ? undefined : `ein ${c.type === 'talent' ? 'Talent' : 'Zauber'} auf ${c.min}`;
      }
      case 'species': case 'culture': {
        const has = c.ids.includes(c.type === 'species' ? character.speciesChoice.speciesId : character.cultureId);
        return has === !c.not ? undefined : `${c.not ? 'nicht ' : ''}${c.type === 'species' ? 'Spezies' : 'Kultur'} ${c.label}`;
      }
      case 'lead': {
        const leads = getLeads(character, t!.kind);
        return leads.some(k => character.properties[k] >= c.min) ? undefined : `Leiteigenschaft ${leads.join('/') || 'der Tradition'} ${c.min}`;
      }
      case 'blood': return others.some(o => /^vorteil:(drachen|dschinnen|feen)blut-/.test(o.id)) ? 'kein anderer Ahnenblut-Vorteil' : undefined;
      case 'limit': return others.filter(o => o.id === id).length >= c.max ? `höchstens ${c.max}-mal` : undefined;
      case 'any': {
        const problems = c.of.map(getProblem);
        const count = c.count ?? 1;
        if (problems.filter(p => !p).length >= count) return undefined;
        return c.label ?? `${count > 1 ? `${count} aus: ` : ''}${joinOr(problems.filter(p => p !== undefined))}`;
      }
      default: {
        if (c.when && !subjects.includes(c.when.toLowerCase())) return undefined;
        const wanted = c.specs?.map(s => s.toLowerCase()) ?? (c.same ? subjects : []);
        const isForbidden = c.type === 'forbid';
        if (c.same && isForbidden && !wanted.length) return undefined; // noch keine Spezifikation eingetragen
        const hit = others.find(o => o.id === c.trait && (isForbidden || o.level >= c.min) && (!wanted.length || getSubjects(o).some(s => wanted.includes(s))));
        if (!hit === isForbidden) return undefined;
        const other = TRAIT_BY_ID.get(c.trait);
        const name = `${(other?.name ?? c.trait).replace(' (*)', '')}${other && other.maxLevel > 1 && !isForbidden ? ` ${roman(c.min)}` : ''}`;
        const spec = !wanted.length ? undefined : hit ? [hit.spec, hit.option].find(x => x && wanted.includes(x.trim().toLowerCase())) : c.specs?.[0] ?? own?.spec;
        return `${isForbidden ? 'kein ' : ''}${!spec ? name : name.includes('…') ? name.replace('…', spec) : `${name} (${spec.trim()})`}`;
      }
    }
  };
  const unmet = (t?.checks ?? []).filter(c => c.level <= level).flatMap(c => getProblem(c) ?? []);
  if (t?.ranked) unmet.push(...getKnowledgeProblems(character, id, character.traits[ignoreIndex]));
  return unmet;
}

const isRepeatable = (t: Trait) => t.perUnit || t.ranked || !!t.options || (!t.costs && !t.options);

// Stufe, die die Spezies automatisch mitbringt; die Wahl beginnt dann eine Stufe darüber
export function getSpeciesTraitLevel(character: Character, id: string): number {
  const t = TRAIT_BY_ID.get(id);
  return !t || isRepeatable(t) ? 0 : Math.max(0, ...getSpeciesTraits(character).filter(c => c.id === id).map(c => c.level));
}

// AP für die 80-AP-Grenzen: Automatisches der Spezies kostet nichts extra, zählt aber mit („Verbrauchte AP für Vorteile/Nachteile“ der Spezies)
export function getCapAP(character: Character, kind: 'vorteil' | 'nachteil'): number {
  return getTraitKindAP([...getAllTraits(character), ...getSpeciesTraits(character).map(t => ({ ...t, free: false }))], [kind]);
}

// Grund, falls weitere `cost` AP die 80-AP-Grenze für Vor- bzw. Nachteile überschreiten
function getCapCheck(character: Character, kind: TraitKind): (cost: number) => string | undefined {
  if (kind !== 'vorteil' && kind !== 'nachteil') return () => undefined;
  const used = getCapAP(character, kind);
  const max = kind === 'vorteil' ? MAX_ADVANTAGE_AP : MAX_DISADVANTAGE_AP;
  return cost => used + cost > max ? `Mehr als ${max} AP ${kind === 'vorteil' ? 'für Vorteile' : 'aus Nachteilen'}` : undefined;
}

// Hinzufügen erlaubt? Prüft Doppelwahl, Voraussetzungen und die 80-AP-Grenzen für Vor- und Nachteile
export function canAddTrait(character: Character, id: string): { allowed: boolean; reason?: string } {
  const t = TRAIT_BY_ID.get(id);
  if (!t) return { allowed: false, reason: 'Unbekannter Eintrag' };
  if (isCompanionTrait(t)) return { allowed: false, reason: 'Kauft der Homunculus, nicht der Held' };
  const all = getAllTraits(character);
  const speciesLevel = getSpeciesTraitLevel(character, id);
  if (!isRepeatable(t) && (speciesLevel >= t.maxLevel || all.some(c => c.id === id && c.source !== 'species'))) return { allowed: false, reason: 'Bereits gewählt' };
  if (t.ranked && all.filter(c => c.id === id).length >= t.costs!.length) return { allowed: false, reason: `Höchstens ${t.costs!.length}-mal wählbar` };
  const unmet = getUnmetPrerequisites(character, id, speciesLevel + 1);
  if (unmet.length) return { allowed: false, reason: `Voraussetzung fehlt: ${unmet.join(', ')}` };
  if (t.options) {
    const allowed = getFreeTraitOption(character, id) !== undefined;
    return allowed ? { allowed } : { allowed, reason: [...getTraitOptionProblems(character, id).values()][0] };
  }
  const cost = getTraitCost({ id, level: speciesLevel + 1, paidLevel: speciesLevel });
  const reason = getCapCheck(character, t.kind)(cost);
  return reason ? { allowed: false, reason } : { allowed: true };
}

// --- Profession: Paket mit Variante und Auswahlen

export interface ProfessionPackage {
  profession: Profession;
  variant?: ProfessionVariant;
  apCost: number;
  minProperties: Partial<Record<PropertyKey, number>>;
  traits: ChosenTrait[]; // Voraussetzungen (kosten AP) und Paket-SF (frei), Quelle 'profession'
  talents: Record<string, number>;
  combatTechniques: Record<string, number>; // Kampftechnikwerte aus dem Paket (Start 6 nicht eingerechnet)
  combatChoices: PackageChoice<string>[];
  traitChoice: NonNullable<Profession['traitChoice']>;
  spells: PackageSpell[];
  spellChoices: PackageChoice<PackageSpell>[];
  spellCredit: Record<string, number>;
  languageAP: { ap: number; scripts: boolean } | null;
}

// Professionen mit Paketen je Erfahrungsgrad (erfahren/kompetent/meisterlich): das höchste passende, darunter und bei „Erfahren“ das Grundpaket
export const isGraded = (p: Profession) => !!p.variants?.some(v => v.erfahrungsgradId);
export function getGradeVariant(character: Character, p: Profession): ProfessionVariant | undefined {
  return p.variants?.filter(v => v.erfahrungsgradId && reachesGrade(character, v.erfahrungsgradId)).pop(); // aufsteigend sortiert
}

export function reachesGrade(character: Character, erfahrungsgradId?: string): boolean {
  const ap = (id?: string) => ERFAHRUNGSGRADE.find(e => e.id === id)?.ap ?? 0;
  return ap(erfahrungsgradId) <= ap(character.erfahrungsgradId);
}

// Paket-SF mit Variante; eine höhere Stufe ersetzt die niedrigere (Finte I -> Finte II)
export function getPackageTraits(p: Profession, variant?: ProfessionVariant): PackageTrait[] {
  const added = variant?.addTraits ?? [];
  return [...(p.packageTraits ?? []).filter(t => !(t.spec && variant?.removeSpecs?.includes(t.spec)) && !added.some(a => a.id === t.id && a.level > t.level)), ...added]
    .filter(t => !variant?.removeTraits?.includes(t.id));
}

// Gewählte Optionen einer Auswahl, auf gültige Optionen und die erlaubte Anzahl begrenzt
export function getChoice(character: Character, key: string, options: string[], count: number): string[] {
  return (character.professionChoices[key] ?? []).filter(o => options.includes(o)).slice(0, count);
}

export function getProfessionPackage(character: Character): ProfessionPackage | null {
  const p = PROFESSION_BY_ID.get(character.professionId);
  if (!p) return null;
  const variant = isGraded(p) ? getGradeVariant(character, p) : p.variants?.find(v => v.id === character.professionVariant);
  const combatTechniques = { ...p.combatTechniques, ...variant?.combatTechniques };
  const picked: string[] = []; // „eine auf 12, eine andere auf 10“: jede Kampftechnik nur einmal
  const combatChoices = (variant?.combatChoices ?? p.combatChoices ?? []).map((choice, i) => {
    const c = { ...choice, options: choice.options.filter(o => !picked.includes(o)) };
    const chosen = getChoice(character, `kt:${i}`, c.options, c.count);
    for (const name of chosen) combatTechniques[name] = Math.max(combatTechniques[name] ?? 0, c.value ?? 0);
    picked.push(...chosen);
    return c;
  });
  const spells = (p.spells ?? []).filter(sp => !variant?.removeSpells?.includes(sp.name)).map(sp => (variant?.spells?.[sp.name] !== undefined ? { ...sp, value: variant.spells[sp.name] } : sp));
  for (const [name, value] of Object.entries(variant?.spells ?? {})) if (!spells.some(sp => sp.name === name)) spells.push({ name, value });
  const spellChoices = variant?.spellChoices ?? p.spellChoices ?? [];
  spellChoices.forEach((c, i) => {
    const chosen = getChoice(character, `spell:${i}`, c.options.map(o => o.name), c.count);
    spells.push(...c.options.filter(o => chosen.includes(o.name)).map(o => ({ ...o, ...(c.value !== null ? { value: c.value } : {}) })));
  });
  // SF zur Wahl: Mindestwerte (GE 13 für Finte I) gelten erst mit der Wahl, unerreichbare entfallen
  const traitChoice = (p.traitChoice ?? []).filter(t => checkMinProperties(character, getTraitMinProperties(t)).allowed);
  const pickedTraits = traitChoice.filter(t => getChoice(character, 'trait', traitChoice.map(o => o.name), 1).includes(t.name)).map(({ name: _, ...t }) => t);
  const traits: ChosenTrait[] = [
    ...[...(p.requiredTraits ?? []), ...(variant?.requiredTraits ?? [])].map(t => ({ ...t, source: 'profession' as const })),
    ...[...getPackageTraits(p, variant), ...pickedTraits, ...getChoice(character, 'spec', p.specChoice ?? [], 1).map(spec => ({ id: 'allgemein:fertigkeitsspezialisierung-talente', level: 1, spec }))]
      .map(t => ({ ...t, source: 'profession' as const, free: true })),
  ];
  return {
    profession: p, variant, apCost: variant?.apCost ?? p.apCost, minProperties: { ...p.minProperties, ...variant?.minProperties, ...Object.assign({}, ...pickedTraits.map(getTraitMinProperties)) }, traits, traitChoice,
    talents: { ...p.talents, ...variant?.talents }, combatTechniques, combatChoices, spells, spellChoices, spellCredit: (!variant && p.spellCredit) || {}, languageAP: variant?.languageAP ?? p.languageAP ?? null,
  };
}

// Selbst gewählter Eintrag neben dem Mitgebrachten: null, solange Spezies oder Profession ihn mitbringt (er bleibt gespeichert und gilt ohne sie wieder);
// eine höhere Stufe kostet nur den Unterschied
export function getOwnTrait(c: ChosenTrait, fromPackage: ChosenTrait[]): ChosenTrait | null {
  const t = TRAIT_BY_ID.get(c.id);
  const paidLevel = !t || isRepeatable(t) ? 0 : Math.max(0, ...fromPackage.filter(p => p.id === c.id).map(p => p.level));
  return !paidLevel ? c : paidLevel >= c.level ? null : { ...c, paidLevel };
}

export function getSpeciesTraits(character: Character): ChosenTrait[] {
  const species = SPECIES.find(s => s.id === character.speciesChoice.speciesId);
  return (species?.automaticTraits ?? []).map(t => ({ ...t, source: 'species', free: true }));
}

// Von Spezies und Profession mitgebracht; was die Spezies schon hat, verlangt die Profession nicht noch einmal
export function getGivenTraits(character: Character): ChosenTrait[] {
  const fromSpecies = getSpeciesTraits(character);
  return [...fromSpecies, ...(getProfessionPackage(character)?.traits ?? []).flatMap(c => getOwnTrait(c, fromSpecies) ?? [])];
}

// Alle Vor-/Nachteile und SF: aus Spezies und Profession abgeleitete zuerst, dann die selbst gewählten
export function getAllTraits(character: Character): ChosenTrait[] {
  const given = getGivenTraits(character);
  return [...given, ...character.traits.flatMap(c => getOwnTrait(c, given) ?? [])];
}

// --- Zauber & Liturgien (https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-8-steigerungen-vornehmen.html):
// Aktivierung kostet 1× Faktor, dann Kostentabelle; Zaubertricks und Segnungen 1 AP; Anzahl und Fremdzauber begrenzt der Erfahrungsgrad
export const MAX_SPELL_FW = 14; // ohne Merkmals-/Aspektkenntnis

// Ohne FW, kosten 1 AP und zählen nicht zur Höchstzahl
const isFlat = (kind?: string) => kind === 'Zaubertrick' || kind === 'Segnung';
const isSpell = (kind?: string) => kind === 'Zauber' || kind === 'Ritual';

// Vorteil Zauberer bzw. Geweihter: gewählt, aus der Profession oder (Zauberer) automatisch durch die Spezies
export function getCalling(character: Character): { magic: boolean; karma: boolean } {
  const traits = getAllTraits(character);
  return {
    magic: traits.some(t => t.id === 'vorteil:zauberer'),
    karma: traits.some(t => t.id === 'vorteil:geweihter'),
  };
}
const isMagicKind = (kind: SpellKind) => isSpell(kind) || kind === 'Zaubertrick' || kind === 'Magische Handlung';

// Zauberer lernen Zauber, Rituale, Zaubertricks; Geweihte Liturgien und Zeremonien; dazu Segnungen bzw. magische Handlungen der Tradition
// Arten, die Vorteil und Tradition zu lernen erlauben
export function getSpellKinds(character: Character): SpellKind[] {
  const { magic, karma } = getCalling(character);
  const has = (kind: SpellKind) => SPELLS.some(s => s.kind === kind && isLearnableAction(character, s));
  const rules = getTraditionRules(character);
  const allows = (check: (r: TraditionRule) => boolean) => rules.length === 0 || rules.some(check);
  const kinds: [SpellKind, boolean][] = [
    ['Zauber', magic && allows(r => r.max !== 0)], ['Ritual', magic && allows(r => r.max !== 0 && !r.noRituals)],
    ['Zaubertrick', magic && allows(r => !r.noTricks)], ['Magische Handlung', magic && has('Magische Handlung')],
    ['Liturgie', karma], ['Zeremonie', karma], ['Segnung', karma && has('Segnung')],
  ];
  return kinds.filter(([, ok]) => ok).map(([kind]) => kind);
}

// Lernregeln der magischen Traditionen laut den Wiki-Seiten der Tradition-SF; ohne Eintrag gelten nur die Fremdzauber-Grenzen
interface TraditionRule {
  name: string;
  max?: number; // höchstens so viele Zauber und Rituale
  lowFactor?: 'AB' | 'ABC'; // nur Steigerungsfaktor A/B; 'ABC': dazu ein einziger mit C
  any?: boolean; // Zauber jeder Tradition gelten als eigene
  noRituals?: boolean;
  noTricks?: boolean;
  ownOnly?: boolean; // keine Fremdzauber
  also?: string; // Zauber dieser Tradition gelten als eigene
  banned?: string[]; // verbotene Merkmale, außer die Verbreitung nennt die Tradition
}
const FEW: Omit<TraditionRule, 'name'> = { max: 3, lowFactor: 'ABC', any: true, noRituals: true };
const TRADITION_RULES: Record<string, Omit<TraditionRule, 'name'>> = {
  'Adoru-Magier': { also: 'Gildenmagier', ownOnly: true }, // dazu Merkmal Elementar, siehe isOwnSpell
  Animisten: FEW,
  'Intuitive Zauberer': FEW,
  Runenschöpfer: FEW,
  Darna: { max: 3, lowFactor: 'ABC', also: 'Elfen', ownOnly: true },
  Bannzeichner: { max: 0 },
  Zauberalchimisten: { max: 0 },
  Zauberbarden: { max: 0 },
  Zaubertänzer: { max: 0 },
  Zibilja: { max: 0 },
  Meistertalentierte: { max: 0, noTricks: true },
  Schelme: { max: 0, lowFactor: 'AB', any: true, banned: ['Dämonisch'] }, // max = Stufe der SF Imitationszauberei
  Borbaradianer: { ownOnly: true },
  'Brobim-Geoden': { also: 'Geoden' }, // Hausentscheidung, das Wiki nennt die Verbreitung nicht
  'Karfunkel-Elfen': { also: 'Elfen' },
  Kristallomanten: { banned: ['Dämonisch'] },
  Petromantierer: { banned: ['Dämonisch', 'Sphären', 'Temporal'] },
  Qabalyamagier: { also: 'Gildenmagier' },
  'Tsatuara-Anhängerinnen': { also: 'Hexen' },
};

function getTraditionRules(character: Character): TraditionRule[] {
  return getTraditions(character, 'magisch').map(name => ({
    name, ...TRADITION_RULES[name], ...(name === 'Schelme' && { max: getAllTraits(character).find(t => t.id === 'magisch:imitationszauberei')?.level ?? 0 }),
  }));
}

// Teiltraditionen, deren Handlungen nur ihre Angehörigen lernen: Tradition -> Stamm, Musiktradition bzw. Geodenschule -> Kultur oder Profession
const SCHOOLS: Record<string, Record<string, string[]>> = {
  Animisten: {
    Ferkinas: ['ferkinas'], Fjarninger: ['fjarninger'], Gjalsker: ['gjalsker'], Nivesen: ['nivesen', 'nuanaae_lie'], Orks: ['orkland', 'svellttaler'],
    Tahaya: ['waldmenschen', 'utulus', 'tocamuyac'], Trollzacker: ['trollzacker'],
  },
  Zauberbarden: { Ceoladir: ['mittelreicher'], Derwisch: ['novadis'], Sangara: ['thorwaler'], Satuduraki: ['zyklopaeer'] },
  Zaubertänzer: { Hazaqi: ['zahori'], Majuna: ['aranier'], Rahkisa: ['novadis'], Sharisad: ['mhanadistani'] },
  Geoden: { 'Herren der Erde': ['herr-der-erde-luftherr'], 'Diener der Erdmutter': ['diener-der-erdmutter'] },
};

// shortcut: passt weder Kultur noch Profession zu einer Teiltradition, ist alles erlaubt (außer bei Animisten, die ihre Kultur brauchen); Auswahl anbieten, falls Spieler sie vermissen
function isOwnSchool(character: Character, spell: Spell): boolean {
  const needed = spell.kind === 'Magische Handlung' && spell.spread?.match(/(\S+) \((.*)\)/);
  if (!needed) return true;
  const own = Object.entries(SCHOOLS[needed[1]] ?? {}).filter(([, ids]) => ids.includes(character.cultureId) || ids.includes(character.professionId)).map(([name]) => name);
  return own.length ? needed[2].split(', ').some(s => own.includes(s)) : needed[1] !== 'Animisten';
}

// Animistenkräfte, die auf anderen aufbauen bzw. nur für das Tier des primären Patrons gelten
const NEEDED_FW = 10;
export const getPatronAnimal = (entries: SpellEntry[]) => entries.find(e => e.spell?.animal && !e.removed)?.spell?.animal;
function getPowerProblem(spell: Spell, entries: SpellEntry[]): string | undefined {
  if (spell.needs && (entries.find(e => e.name === spell.needs)?.value ?? 0) < NEEDED_FW) return `Braucht ${spell.needs} mit FW ${NEEDED_FW}`;
  const patron = getPatronAnimal(entries);
  return spell.animal && patron && spell.animal !== patron ? `Nur für das Tier des primären Patrons (${patron})` : undefined;
}

// SF Bannzeichnungskunde: bis zu 3 Bannzeichen für Druiden, Elfen, Gildenmagier und Hexen
const MAX_BANNZEICHEN = 3;
const isBannzeichen = (spell?: Spell) => spell?.kind === 'Magische Handlung' && spell.spread === 'Bannzeichner';
const hasBannzeichnungskunde = (character: Character) => getAllTraits(character).some(t => t.id === 'magisch:bannzeichnungskunde')
  && getTraditions(character, 'magisch').some(t => ['Druiden', 'Elfen', 'Gildenmagier', 'Hexen'].includes(t));

// Handlungen und Segnungen, die der Held grundsätzlich lernen darf; andere sind auch nicht als Fremdzauber möglich
export function isLearnableAction(character: Character, spell: Spell): boolean {
  return (isOwnSpell(spell, getTraditions(character)) && isOwnSchool(character, spell)) || (isBannzeichen(spell) && hasBannzeichnungskunde(character));
}

// Hexenflüche: das Professionspaket mancher Hexen enthält ein AP-Budget dafür
const isCurse = (spell?: Spell) => spell?.kind === 'Magische Handlung' && !!spell.spread?.startsWith('Hexen');
export function getCurseAP(character: Character): { budget: number; spent: number } {
  return {
    budget: getProfessionPackage(character)?.profession.curseAP ?? 0,
    spent: getSpellEntries(character).filter(e => isCurse(e.spell)).reduce((sum, e) => sum + e.ap, 0),
  };
}
// AP-Guthaben des Pakets für bestimmte Zauber (erfahrener Elementarist: Dschinnenruf, Elementarer Diener)
export function getSpellCredit(character: Character, name?: string): { budget: number; spent: number } {
  const credit = Object.entries(getProfessionPackage(character)?.spellCredit ?? {}).filter(([n]) => !name || n === name);
  const entries = credit.length ? getSpellEntries(character) : [];
  return {
    budget: credit.reduce((sum, [, ap]) => sum + ap, 0),
    spent: credit.reduce((sum, [n, ap]) => sum + Math.min(ap, Math.max(0, entries.find(e => e.name === n)?.ap ?? 0)), 0),
  };
}
function canPaySpell(character: Character, spell: Spell, cost: number): boolean {
  const { budget, spent } = getCurseAP(character);
  const credit = getSpellCredit(character, spell.name);
  return calculateAPBreakdown(character).remaining + (isCurse(spell) ? Math.max(0, budget - spent) : 0) + credit.budget - credit.spent >= cost;
}

// Warum die Tradition den Eintrag nicht zulässt; `others` sind die schon gelernten. Bei mehreren Traditionen genügt eine
function getSpellProblem(character: Character, spell: Spell, others: SpellEntry[]): string | undefined {
  const own = isOwnSpell(spell, getTraditions(character));
  if (!own && isBannzeichen(spell) && hasBannzeichnungskunde(character))
    return others.filter(e => isBannzeichen(e.spell) && !e.removed).length < MAX_BANNZEICHEN ? undefined : `Bannzeichnungskunde: höchstens ${MAX_BANNZEICHEN} Bannzeichen`;
  if (spell.kind === 'Segnung' || spell.kind === 'Magische Handlung') return !own ? 'Nur mit passender Tradition' : isOwnSchool(character, spell) ? undefined : `Nur für ${spell.spread}`;
  if (spell.kind === 'Liturgie' || spell.kind === 'Zeremonie') return own ? undefined : 'Nur allgemeine Liturgien und die der eigenen Kirche';
  const known = others.filter(e => isSpell(e.kind) && !e.removed);
  const reasons = getTraditionRules(character).map(r => {
    if (spell.kind === 'Zaubertrick') return r.noTricks ? `${r.name}: keine Zaubertricks` : undefined;
    if (r.max === 0) return r.name === 'Schelme' ? 'Schelme: nur mit SF Imitationszauberei' : `${r.name}: keine Zauber und Rituale`;
    if (r.noRituals && spell.kind === 'Ritual') return `${r.name}: keine Rituale`;
    if (r.ownOnly && !(r.name === 'Borbaradianer' ? (spell.spread ?? '').includes('Borbaradianer') : isOwnSpell(spell, [r.name]))) return `${r.name}: keine Zauber fremder Traditionen`;
    if (r.banned?.some(f => spell.feature?.includes(f)) && !spell.spread?.includes(r.name)) return `${r.name}: kein Merkmal ${r.banned.join(', ')}`;
    if (r.lowFactor && (spell.sf === 'D' || (spell.sf === 'C' && (r.lowFactor === 'AB' || known.some(e => e.spell?.sf === 'C')))))
      return `${r.name}: höchstens Faktor B${r.lowFactor === 'ABC' ? ', ein Zauber mit C' : ''}`;
    if (r.max !== undefined && known.length >= r.max) return `${r.name}: höchstens ${r.max} Zauber`;
    return undefined;
  });
  return reasons.every(Boolean) ? reasons[0] : undefined;
}

// Name des Schritts; leer, wenn der Held weder Zauberer noch Geweihter ist (dann entfällt der Schritt)
export function getSpellsTitle(character: Character): string {
  const { magic, karma } = getCalling(character);
  if (magic && karma) return 'Magie & Götterwirken';
  return magic ? 'Zauber & Rituale' : karma ? 'Liturgien & Zeremonien' : '';
}

// 'Tradition (Gildenmagier)' -> 'Gildenmagier', 'Tradition (Korkirche)' -> 'Kor'
export function getTraditions(character: Character, kind?: 'magisch' | 'karmal'): string[] {
  return getAllTraits(character).filter(t => /^(magisch|karmal):tradition-/.test(t.id) && (!kind || t.id.startsWith(kind)))
    .map(t => (TRAIT_BY_ID.get(t.id)?.name.match(/\((.*)\)/)?.[1] ?? '').replace(/kirche$|-?[Kk]ult$/, '').trim()).filter(Boolean);
}

// Eigene Tradition: die Verbreitung nennt 'Allgemein' oder eine Tradition/Gottheit des Helden; sonst Fremdzauber
export function isOwnSpell(spell: Spell, traditions: string[]): boolean {
  if (isSpell(spell.kind)) {
    if (traditions.some(t => TRADITION_RULES[t]?.any) || (traditions.includes('Adoru-Magier') && spell.feature?.includes('Elementar'))) return true;
    traditions = traditions.flatMap(t => [t, TRADITION_RULES[t]?.also ?? []].flat());
  }
  return (spell.spread ?? '').split(/[,;]/).map(s => s.trim()).some(s => s === 'Allgemein'
    || (s === 'Allgemein-Schamanenritus' && traditions.some(t => /schamane/i.test(t)))
    || traditions.some(t => s.startsWith(t) || s.split('(')[0].trim().endsWith(` ${t}`))); // 'Ysilische Bannzeichner'
}

// Höchstwert des Erfahrungsgrads, höchstens 14 ohne passende Merkmals- bzw. Aspektkenntnis
export function getSpellMax(character: Character, spell?: Spell): number {
  const max = getTalentMax(character);
  if (max <= MAX_SPELL_FW || !spell) return Math.min(MAX_SPELL_FW, max);
  const themes = getSpellThemes(spell, getTraditions(character));
  return getAllTraits(character).some(t => t.id === getKnowledgeId(spell) && themes.includes(t.spec ?? '')) ? max : MAX_SPELL_FW;
}

// Merkmal bei Zaubern, Gottheit bzw. Schamanentradition (aus der Verbreitung) bei Liturgien
export const getSpellTags = (s: Spell) => s.kind === 'Segnung' ? [] : (s.feature ?? (s.spread ?? '').split(',').map(x => x.split('(')[0].trim()).join(','))
  .split(',').map(f => f.trim()).filter(Boolean);

// Sortierung der Bibliothek, bei Gleichstand nach Name; Einträge ohne Faktor bzw. Merkmal stehen am Ende
export type SpellSort = 'name' | 'sf' | 'feature';
export function compareSpells(a: Spell, b: Spell, by: SpellSort): number {
  const key = (s: Spell) => (by === 'name' ? '' : by === 'sf' ? s.sf : getSpellTags(s)[0]);
  const [x, y] = [key(a), key(b)];
  return Number(x === undefined) - Number(y === undefined) || (x ?? '').localeCompare(y ?? '', 'de') || a.name.localeCompare(b.name, 'de');
}

// --- Merkmalskenntnis (Zauber) und Aspektkenntnis (Liturgien): das gewählte Merkmal bzw. der Aspekt steht in `spec`
const KNOWLEDGE_SPELLS = 3;
const KNOWLEDGE_FW = 10;
const MAGIC_KNOWLEDGE = 'magisch:merkmalskenntnis';
const getKnowledgeId = (spell: Spell) => (isMagicKind(spell.kind) ? MAGIC_KNOWLEDGE : 'karmal:aspektkenntnis');
export const getThemeLabel = (id: string) => (id === MAGIC_KNOWLEDGE ? 'Merkmal' : 'Aspekt');

// Merkmal eines Zaubers bzw. Aspekte einer Liturgie, nur die der eigenen Kirche: 'Boron (Tod), Praios (Ordnung)' -> Tod
function getSpellThemes(spell: Spell, traditions: string[]): string[] {
  if (isMagicKind(spell.kind)) return spell.feature ? [spell.feature] : [];
  return (spell.spread ?? '').split(',').map(s => s.trim()).filter(s => isOwnSpell({ ...spell, spread: s }, traditions))
    .map(s => (s.startsWith('Allgemein') ? 'Allgemein' : s.match(/\((.*)\)/)?.[1] ?? s));
}

// Wählbare Merkmale/Aspekte mit der Zahl der Zauber bzw. Liturgien und Zeremonien auf FW 10
export function getKnowledgeThemes(character: Character, id: string): { theme: string; count: number; ready: boolean; taken: boolean }[] {
  const traditions = getTraditions(character);
  const counted = (kind?: string) => (id === MAGIC_KNOWLEDGE ? isSpell(kind) : kind === 'Liturgie' || kind === 'Zeremonie');
  const trained = getSpellEntries(character).filter(e => e.spell && counted(e.kind) && (e.value ?? 0) >= KNOWLEDGE_FW).map(e => getSpellThemes(e.spell!, traditions));
  const all = getAllTraits(character);
  return [...new Set(SPELLS.filter(s => counted(s.kind)).flatMap(s => getSpellThemes(s, traditions)))].sort((a, b) => a.localeCompare(b, 'de')).map(theme => {
    const count = trained.filter(t => t.includes(theme)).length;
    return { theme, count, ready: count >= KNOWLEDGE_SPELLS, taken: all.some(t => t.id === id && t.spec === theme) };
  });
}

// Voraussetzung laut Wiki: drei Zauber auf 10 (die Leiteigenschaft steht in `checks`); ohne `chosen` genügt ein noch freies Merkmal
function getKnowledgeProblems(character: Character, id: string, chosen?: ChosenTrait): string[] {
  const themes = getKnowledgeThemes(character, id);
  const label = getThemeLabel(id);
  const needed = `${KNOWLEDGE_SPELLS} ${id === MAGIC_KNOWLEDGE ? 'Zauber' : 'Liturgien/Zeremonien'}`;
  if (!chosen) return themes.some(t => t.ready && !t.taken) ? [] : [`${needed} mit gleichem ${label} auf FW ${KNOWLEDGE_FW}`];
  const own = themes.find(t => t.theme === chosen.spec);
  if (!own) return [`${label} wählen`];
  return own.ready ? [] : [`${needed} mit ${label} ${own.theme} auf FW ${KNOWLEDGE_FW} (bisher ${own.count})`];
}

// Geweihte der Zwölfgötter müssen die Zwölf Segnungen beherrschen (Schritt 6b)
const TWELVE_GODS = ['Praios', 'Rondra', 'Efferd', 'Travia', 'Boron', 'Hesinde', 'Firun', 'Tsa', 'Phex', 'Peraine', 'Ingerimm', 'Rahja'];
export const isMandatorySpell = (name: string, traditions: string[]) =>
  SPELL_BY_NAME.get(name)?.kind === 'Segnung' && traditions.some(t => TWELVE_GODS.includes(t));

export interface SpellEntry {
  name: string;
  spell?: Spell; // fehlt, wenn der Paketname nicht in spells.json steht
  kind?: string;
  base: number | null; // FW aus dem Professionspaket, null = selbst gelernt
  value: number | null; // null bei Zaubertricks/Segnungen
  ap: number; // negativ: Gutschrift für gesenkte oder entfernte Paketzauber
  foreign: boolean;
  problem?: string; // selbst gelernt, aber von der Tradition nicht erlaubt
  removed?: boolean; // aus dem Paket entfernt, lässt sich zurückholen
}

// Paketzauber (frei) mit Zukauf darüber oder Gutschrift darunter (Schritt 6b: Professionen modifizieren), dann selbst gelernte; nur Arten, die der Held wirken kann
export function getSpellEntries(character: Character): SpellEntry[] {
  const { magic, karma } = getCalling(character);
  const traditions = getTraditions(character);
  const entries: SpellEntry[] = (getProfessionPackage(character)?.spells ?? []).filter((p, i, all) => all.findIndex(x => x.name === p.name) === i).map(p => {
    const spell = SPELL_BY_NAME.get(p.name);
    const base = p.value ?? 0;
    const trick = isFlat(spell?.kind ?? p.kind) || p.value === undefined;
    const cut = character.spellCuts[p.name];
    const removed = cut === -1 && !isMandatorySpell(p.name, traditions);
    const value = trick || removed ? null
      : cut >= 0 ? Math.min(base, cut)
      : Math.max(base, Math.min(character.spells[p.name] ?? base, getSpellMax(character, spell)));
    // Ohne Wiki-Eintrag ist der Faktor unbekannt: keine Gutschrift
    const ap = !spell ? 0
      : removed ? -(getSpellLearnCost(spell) + (spell.sf ? stepsCost(spell.sf, 0, base) : 0))
      : !spell.sf || value === null ? 0
      : value < base ? -stepsCost(spell.sf, value, base - value) : stepsCost(spell.sf, base, value - base);
    return { name: p.name, spell, kind: spell?.kind ?? p.kind, base, value, ap, removed, foreign: !!spell && !isOwnSpell(spell, traditions) };
  });
  const inPackage = new Set(entries.map(e => e.name));
  for (const [name, stored] of Object.entries(character.spells)) {
    const spell = SPELL_BY_NAME.get(name);
    if (!spell || inPackage.has(name) || !(isMagicKind(spell.kind) ? magic : karma)) continue;
    const trick = isFlat(spell.kind);
    const value = trick ? null : Math.min(stored, getSpellMax(character, spell));
    const ap = trick ? 1 : SF_FACTOR[spell.sf ?? 'A'] + stepsCost(spell.sf ?? 'A', 0, value ?? 0);
    entries.push({ name, spell, kind: spell.kind, base: null, value, ap, foreign: !isOwnSpell(spell, traditions), problem: getSpellProblem(character, spell, entries) });
  }
  // erst jetzt, weil die Reihenfolge des Lernens hier keine Rolle spielt
  for (const e of entries) if (e.base === null && e.spell) e.problem ??= getPowerProblem(e.spell, entries);
  return entries;
}

const counts = (entries: SpellEntry[]) => {
  const active = entries.filter(e => !isFlat(e.kind) && e.value !== null);
  return { active: active.length, foreign: active.filter(e => e.foreign && isSpell(e.kind)).length };
};

export function getSpellCounts(character: Character): { active: number; foreign: number; maxActive: number; maxForeign: number } {
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  return { ...counts(getSpellEntries(character)), maxActive: eg?.maxSpells ?? 0, maxForeign: eg?.maxForeignSpells ?? 0 };
}

export function canLearnSpell(character: Character, spell: Spell): { allowed: boolean; reason?: string } {
  const { magic, karma } = getCalling(character);
  if (!(isMagicKind(spell.kind) ? magic : karma)) return { allowed: false, reason: `${spell.kind} braucht den Vorteil ${isMagicKind(spell.kind) ? 'Zauberer' : 'Geweihter'}` };
  const entries = getSpellEntries(character);
  if (entries.some(e => e.name === spell.name)) return { allowed: false, reason: 'Bereits gelernt' };
  const problem = getSpellProblem(character, spell, entries) ?? getPowerProblem(spell, entries);
  if (problem) return { allowed: false, reason: problem };
  if (!isFlat(spell.kind)) {
    if (!spell.sf) return { allowed: false, reason: 'Steigerungsfaktor unbekannt' };
    const c = getSpellCounts(character);
    if (c.active >= c.maxActive) return { allowed: false, reason: `Höchstens ${c.maxActive} Zauber/Liturgien beim Erfahrungsgrad` };
    if (!isOwnSpell(spell, getTraditions(character)) && c.foreign >= c.maxForeign) return { allowed: false, reason: `Höchstens ${c.maxForeign} Fremdzauber beim Erfahrungsgrad` };
  }
  if (!canPaySpell(character, spell, getSpellLearnCost(spell))) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

export function getSpellLearnCost(spell: Spell): number {
  return isFlat(spell.kind) ? 1 : SF_FACTOR[spell.sf ?? 'A'];
}

export function canRaiseSpell(character: Character, entry: SpellEntry): { allowed: boolean; reason?: string } {
  if (entry.removed) return { allowed: false, reason: 'Entfernt: zuerst mit ↺ zurückholen' };
  if (entry.value === null || !entry.spell?.sf) return { allowed: false, reason: 'Kein Fertigkeitswert' };
  const max = getSpellMax(character, entry.spell);
  if (entry.value >= max) {
    const knowledge = `${TRAIT_BY_ID.get(getKnowledgeId(entry.spell))!.name} (${getSpellThemes(entry.spell, getTraditions(character)).join(' oder ')})`;
    return { allowed: false, reason: max < getTalentMax(character) ? `Höchstwert ${max} erreicht, darüber nur mit ${knowledge}` : `Höchstwert ${max} des Erfahrungsgrads erreicht` };
  }
  // „Der FW in Tierkräfte II kann niemals höher als der von Tierkräfte I sein“; gilt nur zwischen Stufen derselben Kraft
  const { needs, name } = entry.spell;
  if (needs && needs.split(' I')[0] === name.split(' I')[0] && entry.value >= (getSpellEntries(character).find(e => e.name === needs)?.value ?? 0)) return { allowed: false, reason: `Nicht höher als ${needs}` };
  if (!canPaySpell(character, entry.spell, getStepCost(entry.spell.sf, entry.value + 1))) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

// Wählbar, wenn Spezies/Kultur passen und die Mindestwerte innerhalb der Erfahrungsgrad-Grenzen liegen
export function canSelectProfession(character: Character, id: string): { allowed: boolean; reason?: string } {
  const p = PROFESSION_BY_ID.get(id);
  if (!p) return { allowed: false, reason: 'Unbekannte Profession' };
  if (!reachesGrade(character, p.erfahrungsgradId)) return { allowed: false, reason: `Erfahrungsgrad ${ERFAHRUNGSGRADE.find(e => e.id === p.erfahrungsgradId)?.name} nötig` };
  if (p.speciesConstraint?.length && !p.speciesConstraint.includes(character.speciesChoice.speciesId)) return { allowed: false, reason: 'Andere Spezies nötig' };
  if (p.cultureConstraint?.length && !p.cultureConstraint.includes(character.cultureId)) return { allowed: false, reason: 'Andere Kultur nötig' };
  const choices = p.traitChoice?.map(t => checkMinProperties(character, getTraitMinProperties(t)));
  if (choices?.every(c => !c.allowed)) return choices[0];
  return checkMinProperties(character, { ...p.minProperties, ...(isGraded(p) && getGradeVariant(character, p)?.minProperties) });
}

export function canSelectVariant(character: Character, v: ProfessionVariant): { allowed: boolean; reason?: string } {
  if (v.cultureConstraint && !v.cultureConstraint.includes(character.cultureId)) return { allowed: false, reason: 'Andere Kultur nötig' };
  return checkMinProperties(character, v.minProperties ?? {});
}

function getTraitMinProperties(t: PackageTrait): Partial<Record<PropertyKey, number>> {
  return Object.fromEntries((TRAIT_BY_ID.get(t.id)?.checks ?? []).flatMap(c => (c.type === 'property' && c.level <= t.level ? [[c.property, c.min]] : [])));
}

function checkMinProperties(character: Character, min: Partial<Record<PropertyKey, number>>): { allowed: boolean; reason?: string } {
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const mods = getSpeciesMods(character.speciesChoice.speciesId, character.speciesChoice.propertyChoices);
  const tooHigh = PROPERTY_KEYS.filter(k => eg && (min[k] ?? 0) > getPropertyMax(eg.maxProperty, mods[k]));
  if (tooHigh.length) return { allowed: false, reason: `Mindestwert über dem Maximum: ${tooHigh.map(k => `${k} ${min[k]}`).join(', ')}` };
  return { allowed: true };
}

// --- Übliche Professionen der Kultur: das Wiki nennt sie als Text („alle außer Ritter und Gladiator“, „Hexe, Magier (selten)“)

export type ProfessionUsage = 'üblich' | 'selten' | 'sehr selten';

// Sammelbegriffe -> Tradition, abweichende Namen -> Professions-ID
const USUAL_TRADITIONS: Record<string, RegExp> = {
  hex: /^magisch:tradition-hexen$/, magier: /^magisch:tradition-gildenmagier$/, gildenmagier: /^magisch:tradition-gildenmagier$/, druid: /^magisch:tradition-druiden$/, animist: /^magisch:tradition-animisten$/,
  zaubertanzer: /^magisch:tradition-zaubertaenzer$/, qabalyamagier: /^magisch:tradition-qabalyamagier$/, geoden: /^magisch:tradition-geoden$/, 'brobim-geod': /^magisch:tradition-brobim-geoden$/, schaman: /^karmal:tradition-.*schaman/,
  'intuitiver zauberer': /^magisch:tradition-intuitive-zauberer$/, 'intuitive zauberer': /^magisch:tradition-intuitive-zauberer$/,
  magiedilettant: /^magisch:tradition-intuitive-zauberer$/, magiedilettanten: /^magisch:tradition-intuitive-zauberer$/,
  'alle geweihte alveranischer gottheiten': /^karmal:tradition-(praios|rondra|efferd|travia|boron|hesinde|firun|tsa|phex|peraine|ingerimm|rahja)kirche$/,
  halbgotter: /^karmal:tradition-(aves|ifirn|kor|levthan|marbo|nandus|swafnir)(kirche|kult)$/,
  'alle echsenpriester': /^karmal:tradition-(chr-ssir-ssr|h-szint|zsahh)-kult$/,
};
const USUAL_ALIASES: Record<string, string> = {
  gladiatoren: 'gladiatorin', wanderer: 'wanderin', sangara: 'reisende-sangara', gelehrter: 'gelehrte', kunstler: 'kuensterlin', philosoph: 'zyklopaeische-philosophin', oyomyaa: 'priesterin-der-vier-ojomyaa', stammesjager: 'jaeger', ritter: 'ritter-der-streitenden-koenigreiche',
};

// 'Bäuerin' und 'Bauer', 'Botin' und 'Bote', 'Borongeweihte' und 'Borongeweihter' gleich schreiben
const neutral = (name: string) => name.toLowerCase().replace(/ä/g, 'a').replace(/ö/g, 'o').replace(/ü/g, 'u').trim()
  .replace(/in(nen)?(?= |$)/g, '').replace(/geweihter$/, 'geweiht').replace(/e$/, '');

function isProfessionTerm(p: Profession, term: string): boolean {
  const key = neutral(term);
  return p.name.split(/[()/]/).some(part => part.trim() !== '' && neutral(part) === key) || USUAL_ALIASES[key] === p.id
    || !!p.requiredTraits?.some(t => USUAL_TRADITIONS[key]?.test(t.id))
    || (key === 'ordensprofessionen' && (p.category === 'ordensleute' || (p.category === 'geweihte' && !/priester|geweiht|schaman/i.test(p.name))));
}

// Die genannten Begriffe mit den passenden Professionen; `except`: „alle außer …“, gilt nur für weltliche Professionen
export function getUsualProfessionTerms(cultureId: string): { except: boolean; terms: { name: string; usage: ProfessionUsage | null; ids: string[] }[] }[] {
  // je nach Wiki-Seite ein Feld, Unterpunkte oder eigene Felder je Art ('Weltliche Profession', 'Zaubererprofessionen')
  const fields = (CULTURE_DETAILS[cultureId]?.details ?? []).flatMap(d => [d, ...(d.items ?? [])]).filter(d => d.value && /^(Übliche |Weltliche |Zauberer|Geweihten)Profession(en)?$/i.test(d.label));
  return fields.map(({ value }) => {
    const except = value.startsWith('alle außer ');
    const terms = value.replace('alle außer ', '').split(/,\s*(?![^(]*\))|\s+und\s+(?![^(]*\))/).filter(t => !/^(–|keine)?$/.test(t.trim())).map(text => {
      const name = text.match(/\(nur ([^)]*)\)/)?.[1] ?? text.replace(/\s*\(.*\)/, '').replace(/\s+(sehr )?selten$/, '');
      const without = text.match(/\(außer ([^)]*)\)/)?.[1].split(/,\s*|\s+und\s+/) ?? []; // „Halbgötter (außer Levthan und Swafnir)“
      const rare = text.match(/(sehr )?selten/)?.[0] as ProfessionUsage | undefined;
      return { name, usage: rare ?? (except ? null : 'üblich' as const), ids: PROFESSIONS.filter(p => isProfessionTerm(p, name) && !without.some(w => p.name.startsWith(w))).map(p => p.id) };
    });
    return { except, terms };
  });
}

// Professions-ID -> üblich/selten; leer, wenn das Wiki zur Kultur nichts nennt
export function getUsualProfessions(cultureId: string): Map<string, ProfessionUsage> {
  const usual = new Map<string, ProfessionUsage>();
  for (const { except, terms } of getUsualProfessionTerms(cultureId)) {
    if (except) for (const p of PROFESSIONS) if (['kämpfer', 'ordensleute', 'profane'].includes(p.category)) usual.set(p.id, 'üblich');
    for (const { usage, ids } of terms) for (const id of ids) if (usage) usual.set(id, usage); else usual.delete(id);
  }
  return usual;
}

// --- Kampftechniken (https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-9-kampftechniken-berechnen.html)

export const COMBAT_TECHNIQUE_START = 6;
const bonus = (v: number) => Math.max(0, Math.floor((v - 8) / 3)); // je 3 volle Punkte über 8

// Startwert 6 oder Paketwert; gekaufte Punkte nach der Kostentabelle bis `maxCombatTechnique` des Erfahrungsgrads
function getCombatTechniquePackageValue(character: Character, name: string): number {
  return Math.max(COMBAT_TECHNIQUE_START, getProfessionPackage(character)?.combatTechniques[name] ?? 0);
}

export function getCombatTechniqueMax(character: Character): number {
  return ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId)?.maxCombatTechnique ?? 0;
}

export function getBoughtCombatTechniquePoints(character: Character, kt: CombatTechnique): number {
  return boughtPoints(character.combatTechniques[kt.name], getCombatTechniquePackageValue(character, kt.name), getCombatTechniqueMax(character));
}

export function getCombatTechniqueAP(character: Character, kt: CombatTechnique): number {
  return stepsCost(kt.sf, getCombatTechniquePackageValue(character, kt.name), getBoughtCombatTechniquePoints(character, kt));
}

// Frei verteilbare Kampftechnik-AP aus dem Professionspaket: Steigerungen dieser Techniken zahlen zuerst das Guthaben
export function getCombatCredit(character: Character): { budget: number; spent: number; options: string[] } {
  const b = getProfessionPackage(character)?.profession.combatBudget;
  if (!b) return { budget: 0, spent: 0, options: [] };
  const cost = COMBAT_TECHNIQUES.filter(kt => b.options.includes(kt.name)).reduce((sum, kt) => sum + getCombatTechniqueAP(character, kt), 0);
  return { budget: b.ap, spent: Math.min(b.ap, cost), options: b.options };
}

export function canIncreaseCombatTechnique(character: Character, kt: CombatTechnique): { allowed: boolean; reason?: string } {
  const value = getCombatTechniquePackageValue(character, kt.name) + getBoughtCombatTechniquePoints(character, kt);
  const max = getCombatTechniqueMax(character);
  if (value >= max) return { allowed: false, reason: `Höchstwert ${max} des Erfahrungsgrads erreicht` };
  const credit = getCombatCredit(character);
  const price = getStepCost(kt.sf, value + 1) - (credit.options.includes(kt.name) ? credit.budget - credit.spent : 0);
  if (price > 0 && calculateAPBreakdown(character).remaining < price) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

export function getCombatTechniqueValues(character: Character): { name: string; value: number; at: number; pa: number | null }[] {
  const p = character.properties;
  return COMBAT_TECHNIQUES.map(kt => {
    const value = getCombatTechniquePackageValue(character, kt.name) + getBoughtCombatTechniquePoints(character, kt);
    const lead = Math.max(...kt.lead.map(k => p[k]));
    return kt.ranged
      ? { name: kt.name, value, at: value + bonus(p.FF), pa: null } // Fernkampf: FK statt AT, keine Parade
      : { name: kt.name, value, at: value + bonus(p.MU), pa: Math.ceil(value / 2) + bonus(lead) };
  });
}

// --- Sprachen & Schriften: Sprache 2 AP je Stufe (SF Sprache), Schrift nach Komplexität; Muttersprache frei

export function getMotherTongue(character: Character): string | null {
  const text = CULTURE_DETAILS[character.cultureId]?.details.find(d => d.label === 'Sprache')?.value ?? '';
  return LANGUAGES.find(l => text.startsWith(l.name))?.name ?? null;
}

export function getLanguageAP(character: Character): { languages: number; scripts: number; budget: number; charged: number } {
  const mother = getMotherTongue(character);
  const languages = character.languages.filter(l => l.name !== mother).reduce((a, l) => a + 2 * l.level, 0);
  const scripts = character.scripts.reduce((a, n) => a + (SCRIPTS.find(s => s.name === n)?.cost ?? 0), 0);
  const pkg = getProfessionPackage(character)?.languageAP;
  const budget = pkg?.ap ?? 0;
  const coverable = languages + (pkg?.scripts ? scripts : 0); // „Sprachen für …“ deckt keine Schriften
  return { languages, scripts, budget, charged: languages + scripts - Math.min(budget, coverable) };
}

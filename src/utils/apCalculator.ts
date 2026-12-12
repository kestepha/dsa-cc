import type { Character, CharacterProperties, ChosenTrait, DerivedKey, PackageSpell, Profession, ProfessionVariant, PropertyKey, APCostBreakdown, PropertyMod, CombatTechnique, Spell, SpellKind, Talent, TraitKind } from '../types/character';
import { PROPERTY_KEYS } from '../types/character';
import { ERFAHRUNGSGRADE, MAX_ADVANTAGE_AP, MAX_DISADVANTAGE_AP } from '../data/erfahrungsgrade';
import { TRAIT_BY_ID, TRAIT_RECOMMENDATIONS } from '../data/traits';
import { SPECIES } from '../data/species';
import { CULTURES } from '../data/cultures';
import { CULTURE_DETAILS } from '../data/cultureDetails';
import { TALENTS } from '../data/talents';
import { PROFESSION_BY_ID } from '../data/professions';
import { COMBAT_TECHNIQUES, LANGUAGES, SCRIPTS, SPELL_BY_NAME, SPELLS } from '../data/reference';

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
 * AP cost of a property value. Only bought points cost AP: species mods are free,
 * so the price is taken for the value without the species modifier.
 */
export function getPropertyCost(value: number, speciesBaseValue: number): number {
  return getPropertyCostFromBase(BASE_PROPERTY_VALUE + value - speciesBaseValue);
}

/**
 * Highest value a property may reach at creation: the EG maximum shifted by the species mod
 * (Mensch with KK +1 at Erfahren: 15; Elf with KL -2: 12).
 */
export function getPropertyMax(egMaxProperty: number, speciesBaseValue: number): number {
  return egMaxProperty + speciesBaseValue - BASE_PROPERTY_VALUE;
}

/**
 * Calculate the total AP cost for all properties.
 */
export function calculatePropertyAP(properties: CharacterProperties, speciesBase: CharacterProperties): number {
  let total = 0;
  for (const key of PROPERTY_KEYS) {
    total += getPropertyCost(properties[key], speciesBase[key]);
  }
  return total;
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
 * Apply species property modifications to the base properties.
 */
export function applySpeciesMods(
  speciesId: string,
  propertyChoices: Record<string, PropertyKey>
): CharacterProperties {
  const props: CharacterProperties = {
    MU: BASE_PROPERTY_VALUE,
    KL: BASE_PROPERTY_VALUE,
    IN: BASE_PROPERTY_VALUE,
    CH: BASE_PROPERTY_VALUE,
    FF: BASE_PROPERTY_VALUE,
    GE: BASE_PROPERTY_VALUE,
    KO: BASE_PROPERTY_VALUE,
    KK: BASE_PROPERTY_VALUE,
  };

  const species = SPECIES.find(s => s.id === speciesId);
  if (!species) return props;

  for (const mod of species.propertyMods) {
    if (mod.property === 'CHOICE' && mod.choices) {
      const chosenProp = propertyChoices[getChoiceKey(speciesId, mod)];
      if (chosenProp) {
        props[chosenProp] += mod.value;
      }
    } else if (mod.property !== 'CHOICE') {
      props[mod.property as PropertyKey] += mod.value;
    }
  }

  return props;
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
  const { speciesId, propertyChoices } = character.speciesChoice;
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const species = SPECIES.find(s => s.id === speciesId);
  const culture = CULTURES.find(c => c.id === character.cultureId);

  const speciesAP = species?.apCost ?? 0;
  const propertyAP = calculatePropertyAP(character.properties, applySpeciesMods(speciesId, propertyChoices));
  const cultureAP = culture?.apCost ?? 0;
  const professionAP = getProfessionPackage(character)?.apCost ?? 0;
  const traits = getAllTraits(character);
  const advantages = getTraitKindAP(traits, ['vorteil']);
  const disadvantages = getTraitKindAP(traits, ['nachteil']);
  const specialAbilities = getTraitKindAP(traits, ['allgemein', 'kampf', 'magisch', 'karmal']);
  const talents = TALENTS.reduce((sum, t) => sum + getTalentAP(character, t), 0);
  const combatTechniques = COMBAT_TECHNIQUES.reduce((sum, kt) => sum + getCombatTechniqueAP(character, kt), 0);
  const curses = getCurseAP(character);
  const spells = getSpellEntries(character).reduce((sum, e) => sum + e.ap, 0) - Math.min(curses.budget, curses.spent);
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
  const maxProp = getPropertyMax(eg.maxProperty, applySpeciesMods(speciesId, propertyChoices)[prop]);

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
  const { speciesId, propertyChoices } = character.speciesChoice;
  const speciesBase = applySpeciesMods(speciesId, propertyChoices);
  if (character.properties[prop] <= speciesBase[prop]) {
    return { allowed: false, reason: 'Bereits auf Spezies-Basiswert' };
  }
  const professionMin = getProfessionPackage(character)?.minProperties[prop] ?? 0;
  if (character.properties[prop] <= professionMin) {
    return { allowed: false, reason: `Mindestwert der Profession (${professionMin})` };
  }

  return { allowed: true };
}

/**
 * Check an imported file before it replaces the character. Each property must be at least
 * its species base and at most its maximum (EG maximum shifted by the species mod).
 */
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

  const base = applySpeciesMods(choice.speciesId, choice.propertyChoices);
  return PROPERTY_KEYS.every(k => {
    const v = c.properties[k];
    return Number.isInteger(v) && v >= base[k] && v <= getPropertyMax(eg.maxProperty, base[k]);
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

export function getTalentValues(character: Character): Record<string, number> {
  return Object.fromEntries(TALENTS.map(t => [t.name, getTalentPackageValue(character, t.name) + getBoughtTalentPoints(character, t)]));
}

export function canIncreaseTalent(character: Character, talent: Talent): { allowed: boolean; reason?: string } {
  const value = getTalentPackageValue(character, talent.name) + getBoughtTalentPoints(character, talent);
  const max = getTalentMax(character);
  if (value >= max) return { allowed: false, reason: `Höchstwert ${max} des Erfahrungsgrads erreicht` };
  if (calculateAPBreakdown(character).remaining < getStepCost(talent.sf, value + 1)) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

// Basiswerte nach https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-12-basiswerte-berechnen.html
// (die Beispiele dort runden .5 auf). Wundschwelle = KO/2 wie in Blanco.pdf.
// shortcut: AE/KE brauchen Tradition und Vorteil Zauberer/Geweihter, Vor-/Nachteil-Modifikatoren fehlen; nachrüsten, sobald Vor-/Nachteile modelliert sind
export function getDerivedValues(character: Character): Record<DerivedKey, number | null> {
  const p = character.properties;
  const species = SPECIES.find(s => s.id === character.speciesChoice.speciesId);
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const fromSpecies = (base: number | undefined, add: number) => (base === undefined ? null : base + add);
  return {
    LE: fromSpecies(species?.leGrundwert, 2 * p.KO),
    AE: null,
    KE: null,
    SK: fromSpecies(species?.skGrundwert, Math.round((p.MU + p.KL + p.IN) / 6)),
    ZK: fromSpecies(species?.zaGrundwert, Math.round((2 * p.KO + p.KK) / 6)),
    AW: Math.round(p.GE / 2),
    INI: Math.round((p.MU + p.GE) / 2),
    GS: species?.geGrundwert ?? null,
    WS: Math.round(p.KO / 2),
    SchiP: eg?.fatePoints ?? null,
  };
}

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
function isValidChosenTrait(c: ChosenTrait): boolean {
  const t = typeof c === 'object' && c !== null ? TRAIT_BY_ID.get(c.id) : undefined;
  return !!t && Number.isInteger(c.level) && c.level >= 1 && c.level <= t.maxLevel
    && (c.option === undefined || !!t.options?.some(o => o.label === c.option))
    && (c.spec === undefined || typeof c.spec === 'string') && (c.ap === undefined || isNum(c.ap));
}

// --- Vorteile, Nachteile, Sonderfertigkeiten

// AP eines gewählten Eintrags (für Nachteile der Betrag der Gutschrift)
export function getTraitCost(chosen: ChosenTrait): number {
  const t = TRAIT_BY_ID.get(chosen.id);
  if (!t || chosen.free) return 0;
  if (t.costs) return t.costs.slice(0, chosen.level).reduce((a, b) => a + b, 0);
  if (t.options) return t.options.find(o => o.label === chosen.option)?.cost ?? t.options[0].cost;
  return Math.max(0, chosen.ap ?? 0);
}

export function getTraitKindAP(traits: ChosenTrait[], kinds: TraitKind[]): number {
  return traits.filter(c => kinds.includes(TRAIT_BY_ID.get(c.id)?.kind as TraitKind)).reduce((sum, c) => sum + getTraitCost(c), 0);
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

// Unerfüllte, prüfbare Voraussetzungen bis zur Stufe `level`; frei formulierte Voraussetzungen prüft der Spieler selbst
// ignoreIndex: Index in character.traits (der geprüfte Eintrag selbst)
export function getUnmetPrerequisites(character: Character, id: string, level: number, ignoreIndex = -1): string[] {
  const t = TRAIT_BY_ID.get(id);
  const others = [...(getProfessionPackage(character)?.traits ?? []), ...character.traits.filter((_, i) => i !== ignoreIndex)];
  const levelOf = (tid: string) => Math.max(0, ...others.filter(c => c.id === tid).map(c => c.level));
  const roman = (n: number) => ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'][n - 1] ?? String(n);
  const unmet: string[] = [];
  for (const c of t?.checks ?? []) {
    if (c.level > level) continue;
    if (c.type === 'property') {
      if (character.properties[c.property] < c.min) unmet.push(`${c.property} ${c.min}`);
      continue;
    }
    const other = TRAIT_BY_ID.get(c.trait);
    const label = other ? `${other.name}${other.maxLevel > 1 ? ` ${roman(c.min)}` : ''}` : c.trait;
    if (c.type === 'trait' && levelOf(c.trait) < c.min) unmet.push(label);
    if (c.type === 'forbid' && levelOf(c.trait) > 0) unmet.push(`kein ${label}`);
  }
  return unmet;
}

// Hinzufügen erlaubt? Prüft Doppelwahl, Voraussetzungen und die 80-AP-Grenzen für Vor- und Nachteile
export function canAddTrait(character: Character, id: string): { allowed: boolean; reason?: string } {
  const t = TRAIT_BY_ID.get(id);
  if (!t) return { allowed: false, reason: 'Unbekannter Eintrag' };
  const repeatable = t.perUnit || !!t.options || (!t.costs && !t.options);
  const all = getAllTraits(character);
  if (!repeatable && all.some(c => c.id === id)) return { allowed: false, reason: 'Bereits gewählt' };
  const unmet = getUnmetPrerequisites(character, id, 1);
  if (unmet.length) return { allowed: false, reason: `Voraussetzung fehlt: ${unmet.join(', ')}` };
  const cost = getTraitCost({ id, level: 1, option: t.options?.[0].label });
  if (t.kind === 'vorteil' && getTraitKindAP(all, ['vorteil']) + cost > MAX_ADVANTAGE_AP) return { allowed: false, reason: `Mehr als ${MAX_ADVANTAGE_AP} AP für Vorteile` };
  if (t.kind === 'nachteil' && getTraitKindAP(all, ['nachteil']) + cost > MAX_DISADVANTAGE_AP) return { allowed: false, reason: `Mehr als ${MAX_DISADVANTAGE_AP} AP aus Nachteilen` };
  return { allowed: true };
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
  spells: PackageSpell[];
  languageAP: { ap: number; scripts: boolean } | null;
}

// Gewählte Optionen einer Auswahl, auf gültige Optionen und die erlaubte Anzahl begrenzt
export function getChoice(character: Character, key: string, options: string[], count: number): string[] {
  return (character.professionChoices[key] ?? []).filter(o => options.includes(o)).slice(0, count);
}

export function getProfessionPackage(character: Character): ProfessionPackage | null {
  const p = PROFESSION_BY_ID.get(character.professionId);
  if (!p) return null;
  const variant = p.variants?.find(v => v.id === character.professionVariant);
  const combatTechniques = { ...p.combatTechniques };
  p.combatChoices?.forEach((c, i) => {
    for (const name of getChoice(character, `kt:${i}`, c.options, c.count)) combatTechniques[name] = Math.max(combatTechniques[name] ?? 0, c.value ?? 0);
  });
  Object.assign(combatTechniques, variant?.combatTechniques);
  const spells = (p.spells ?? []).map(sp => (variant?.spells?.[sp.name] !== undefined ? { ...sp, value: variant.spells[sp.name] } : sp));
  p.spellChoices?.forEach((c, i) => {
    const chosen = getChoice(character, `spell:${i}`, c.options.map(o => o.name), c.count);
    spells.push(...c.options.filter(o => chosen.includes(o.name)).map(o => ({ ...o, ...(c.value !== null ? { value: c.value } : {}) })));
  });
  const removed = new Set(variant?.removeTraits);
  const traits: ChosenTrait[] = [
    ...(p.requiredTraits ?? []).map(t => ({ ...t, source: 'profession' as const })),
    ...[...(p.packageTraits ?? []), ...(variant?.addTraits ?? [])].filter(t => !removed.has(t.id)).map(t => ({ ...t, source: 'profession' as const, free: true })),
  ];
  return {
    profession: p, variant, apCost: variant?.apCost ?? p.apCost, minProperties: p.minProperties ?? {}, traits,
    talents: { ...p.talents, ...variant?.talents }, combatTechniques, spells, languageAP: p.languageAP ?? null,
  };
}

// Alle Vor-/Nachteile und SF: aus der Profession abgeleitete zuerst, dann die selbst gewählten
export function getAllTraits(character: Character): ChosenTrait[] {
  return [...(getProfessionPackage(character)?.traits ?? []), ...character.traits];
}

// --- Zauber & Liturgien (https://dsa.ulisses-regelwiki.de/Heldenerschaffung/schritt-8-steigerungen-vornehmen.html):
// Aktivierung kostet 1× Faktor, dann Kostentabelle; Zaubertricks und Segnungen 1 AP; Anzahl und Fremdzauber begrenzt der Erfahrungsgrad
export const MAX_SPELL_FW = 14; // ohne Merkmals-/Aspektkenntnis

// Ohne FW, kosten 1 AP und zählen nicht zur Höchstzahl
const isFlat = (kind?: string) => kind === 'Zaubertrick' || kind === 'Segnung';
const isSpell = (kind?: string) => kind === 'Zauber' || kind === 'Ritual';

// Vorteil Zauberer bzw. Geweihter: gewählt, aus der Profession oder (Zauberer) automatisch durch die Spezies
export function getCalling(character: Character): { magic: boolean; karma: boolean } {
  const species = SPECIES.find(s => s.id === character.speciesChoice.speciesId);
  const traits = getAllTraits(character);
  return {
    magic: !!species?.automaticAdvantages.includes('Zauberer') || traits.some(t => t.id === 'vorteil:zauberer'),
    karma: traits.some(t => t.id === 'vorteil:geweihter'),
  };
}
const isMagicKind = (kind: SpellKind) => isSpell(kind) || kind === 'Zaubertrick' || kind === 'Magische Handlung';

// Zauberer lernen Zauber, Rituale, Zaubertricks; Geweihte Liturgien und Zeremonien; dazu Segnungen bzw. magische Handlungen der Tradition
// Arten, die Vorteil und Tradition zu lernen erlauben
export function getSpellKinds(character: Character): SpellKind[] {
  const { magic, karma } = getCalling(character);
  const traditions = getTraditions(character);
  const has = (kind: SpellKind) => SPELLS.some(s => s.kind === kind && isOwnSpell(s, traditions));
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
  'Brobim-Geoden': { also: 'Geoden' }, // das Wiki nennt die Verbreitung nicht; ihr Paket besteht aus Geodenzaubern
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
    Tahaya: ['waldmenschen', 'utulus'], Trollzacker: ['trollzacker'],
  },
  Zauberbarden: { Ceoladir: ['mittelreicher'], Derwisch: ['novadis'], Sangara: ['thorwaler'], Satuduraki: ['zyklopaeer'] },
  Zaubertänzer: { Hazaqi: ['zahori'], Majuna: ['aranier'], Rahkisa: ['novadis'], Sharisad: ['mhanadistani'] },
  Geoden: { 'Herren der Erde': ['herr-der-erde-luftherr'], 'Diener der Erdmutter': ['diener-der-erdmutter'] },
};

// shortcut: passt weder Kultur noch Profession zu einer Teiltradition, ist alles erlaubt (außer bei Animisten, die ihre Kultur brauchen); Auswahl anbieten, falls Spieler sie vermissen
export function isOwnSchool(character: Character, spell: Spell): boolean {
  const needed = spell.kind === 'Magische Handlung' && spell.spread?.match(/(\S+) \((.*)\)/);
  if (!needed) return true;
  const own = Object.entries(SCHOOLS[needed[1]] ?? {}).filter(([, ids]) => ids.includes(character.cultureId) || ids.includes(character.professionId)).map(([name]) => name);
  return own.length ? needed[2].split(', ').some(s => own.includes(s)) : needed[1] !== 'Animisten';
}

// Hexenflüche: das Professionspaket mancher Hexen enthält ein AP-Budget dafür
const isCurse = (spell?: Spell) => spell?.kind === 'Magische Handlung' && !!spell.spread?.startsWith('Hexen');
export function getCurseAP(character: Character): { budget: number; spent: number } {
  return {
    budget: getProfessionPackage(character)?.profession.curseAP ?? 0,
    spent: getSpellEntries(character).filter(e => isCurse(e.spell)).reduce((sum, e) => sum + e.ap, 0),
  };
}
function canPaySpell(character: Character, spell: Spell, cost: number): boolean {
  const { budget, spent } = getCurseAP(character);
  return calculateAPBreakdown(character).remaining + (isCurse(spell) ? Math.max(0, budget - spent) : 0) >= cost;
}

// Warum die Tradition den Eintrag nicht zulässt; `others` sind die schon gelernten. Bei mehreren Traditionen genügt eine
function getSpellProblem(character: Character, spell: Spell, others: SpellEntry[]): string | undefined {
  const own = isOwnSpell(spell, getTraditions(character));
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

export function getSpellMax(character: Character): number {
  return Math.min(MAX_SPELL_FW, ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId)?.maxSkill ?? 0);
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
  const max = getSpellMax(character);
  const entries: SpellEntry[] = (getProfessionPackage(character)?.spells ?? []).filter((p, i, all) => all.findIndex(x => x.name === p.name) === i).map(p => {
    const spell = SPELL_BY_NAME.get(p.name);
    const base = p.value ?? 0;
    const trick = isFlat(spell?.kind ?? p.kind) || p.value === undefined;
    const cut = character.spellCuts[p.name];
    const removed = cut === -1 && !isMandatorySpell(p.name, traditions);
    const value = trick || removed ? null
      : cut >= 0 ? Math.min(base, cut)
      : Math.max(base, Math.min(character.spells[p.name] ?? base, max));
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
    const value = trick ? null : Math.min(stored, max);
    const ap = trick ? 1 : SF_FACTOR[spell.sf ?? 'A'] + stepsCost(spell.sf ?? 'A', 0, value ?? 0);
    entries.push({ name, spell, kind: spell.kind, base: null, value, ap, foreign: !isOwnSpell(spell, traditions), problem: getSpellProblem(character, spell, entries) });
  }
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
  const problem = getSpellProblem(character, spell, entries);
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
  const max = getSpellMax(character);
  if (entry.value >= max) return { allowed: false, reason: `Höchstwert ${max} erreicht (Erfahrungsgrad, ohne Merkmalskenntnis höchstens ${MAX_SPELL_FW})` };
  if (!canPaySpell(character, entry.spell, getStepCost(entry.spell.sf, entry.value + 1))) return { allowed: false, reason: 'Nicht genügend AP' };
  return { allowed: true };
}

// Wählbar, wenn Spezies/Kultur passen und die Mindestwerte innerhalb der Erfahrungsgrad-Grenzen liegen
export function canSelectProfession(character: Character, id: string): { allowed: boolean; reason?: string } {
  const p = PROFESSION_BY_ID.get(id);
  if (!p) return { allowed: false, reason: 'Unbekannte Profession' };
  if (p.speciesConstraint?.length && !p.speciesConstraint.includes(character.speciesChoice.speciesId)) return { allowed: false, reason: 'Andere Spezies nötig' };
  if (p.cultureConstraint?.length && !p.cultureConstraint.includes(character.cultureId)) return { allowed: false, reason: 'Andere Kultur nötig' };
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);
  const base = applySpeciesMods(character.speciesChoice.speciesId, character.speciesChoice.propertyChoices);
  const tooHigh = PROPERTY_KEYS.filter(k => eg && (p.minProperties?.[k] ?? 0) > getPropertyMax(eg.maxProperty, base[k]));
  if (tooHigh.length) return { allowed: false, reason: `Mindestwert über dem Maximum: ${tooHigh.map(k => `${k} ${p.minProperties![k]}`).join(', ')}` };
  return { allowed: true };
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

export function canIncreaseCombatTechnique(character: Character, kt: CombatTechnique): { allowed: boolean; reason?: string } {
  const value = getCombatTechniquePackageValue(character, kt.name) + getBoughtCombatTechniquePoints(character, kt);
  const max = getCombatTechniqueMax(character);
  if (value >= max) return { allowed: false, reason: `Höchstwert ${max} des Erfahrungsgrads erreicht` };
  if (calculateAPBreakdown(character).remaining < getStepCost(kt.sf, value + 1)) return { allowed: false, reason: 'Nicht genügend AP' };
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

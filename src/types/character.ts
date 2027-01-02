export const PROPERTY_KEYS = ['MU', 'KL', 'IN', 'CH', 'FF', 'GE', 'KO', 'KK'] as const;
export type PropertyKey = typeof PROPERTY_KEYS[number];

export const PROPERTY_NAMES: Record<PropertyKey, string> = {
  MU: 'Mut',
  KL: 'Klugheit',
  IN: 'Intuition',
  CH: 'Charisma',
  FF: 'Fingerfertigkeit',
  GE: 'Gewandtheit',
  KO: 'Konstitution',
  KK: 'Körperkraft',
};

export interface PropertyMod {
  property: PropertyKey | 'CHOICE';
  value: number;
  choices?: PropertyKey[];
}

export interface Erfahrungsgrad {
  id: string;
  name: string;
  ap: number;
  maxProperty: number;
  maxSkill: number;
  maxCombatTechnique: number;
  maxPropertySum: number;
  maxSpells: number;
  maxForeignSpells: number;
  fatePoints: number;
}

export interface Species {
  id: string;
  name: string;
  apCost: number;
  leGrundwert: number;
  skGrundwert: number;
  zaGrundwert: number;
  geGrundwert: number;
  propertyMods: PropertyMod[];
  usualCultures: string[];
  automaticTraits: PackageTrait[]; // Vor-/Nachteile, in den Spezies-AP enthalten
  description: string;
}

export interface Culture {
  id: string;
  name: string;
  speciesIds: string[];
  apCost: number;
  description: string;
  hidden?: boolean; // nicht wählbar, solange Werte fehlen
}

export interface CultureDetail {
  label: string;
  value: string;
  items?: CultureDetail[];
}

export interface CultureDetails {
  url: string;
  source?: string;
  details: CultureDetail[];
  packageTalents: Record<string, number>; // Talentname -> Bonus aus dem Kulturpaket
}

export type TalentGroup = 'Körpertalente' | 'Gesellschaftstalente' | 'Naturtalente' | 'Wissenstalente' | 'Handwerkstalente';

export interface Talent {
  name: string;
  group: TalentGroup;
  probe: [PropertyKey, PropertyKey, PropertyKey];
  sf: 'A' | 'B' | 'C' | 'D';
}

export type DerivedKey = 'LE' | 'AE' | 'KE' | 'SK' | 'ZK' | 'AW' | 'INI' | 'GS' | 'WS' | 'SchiP';

export interface DerivedValueInfo {
  key: DerivedKey;
  name: string;
  formula: string;
  info: string; // Bedeutung des Werts, wird im Tooltip angezeigt
}

export type TraitKind = 'vorteil' | 'nachteil' | 'allgemein' | 'kampf' | 'magisch' | 'karmal';

// Aus „Voraussetzungen“ gelesene, prüfbare Bedingungen (gelten ab `level`); der Rest steht nur als Text in `prerequisites`
export type TraitCheck = { level: number } & TraitCondition;
export type TraitCondition =
  | { type: 'property'; property: PropertyKey; min: number }
  // `specs`: nur mit einer dieser Spezifikationen bzw. Auswahlen, `same`: mit derselben wie der Eintrag, `when`: gilt nur, wenn der Eintrag diese hat
  | { type: 'trait' | 'forbid'; trait: string; min: number; specs?: string[]; same?: boolean; when?: string }
  | { type: 'talent' | 'combat' | 'spell'; name?: string; min: number } // ohne Name: das Talent bzw. der Zauber aus der Spezifikation
  | { type: 'species' | 'culture'; ids: string[]; label: string; not?: boolean } // leere ids: Spezies, die kein Held haben kann
  | { type: 'lead'; min: number } // Leiteigenschaft der Tradition
  | { type: 'blood' } // kein zweiter Ahnenblut-Vorteil
  | { type: 'limit'; max: number } // so oft wählbar
  | { type: 'any'; of: TraitCondition[]; count?: number; label?: string }; // „oder“; count: so viele davon

// Auswahl eines Eintrags mit eigenem Preis, z. B. eine Persönlichkeitsschwäche oder ein Gift
export interface TraitOption {
  label: string;
  cost: number;
  group?: string; // Überschrift in der Auswahl
  manual?: boolean; // „Andere“: AP von Hand
  specs?: string[]; // Unterauswahl (landet in `spec`), z. B. gegen wen sich Vorurteile richten; damit mehrfach wählbar
  specLabel?: string;
  maxPaid?: number; // nur so viele bringen AP, weitere 0
  excludes?: string[];
  forbids?: string; // Trait-ID, die der Held nicht schon haben darf
  caster?: boolean; // nur mit (true) bzw. ohne (false) Vorteil Zauberer
  prerequisites?: string;
  needs?: { talents?: Record<string, number>; traits?: string[]; options?: string[] }; // prüfbarer Teil von `prerequisites`
}

// Vorteil, Nachteil oder Sonderfertigkeit aus dem Regel-Wiki
export interface Trait {
  id: string;
  kind: TraitKind;
  name: string;
  category: string;
  url: string;
  maxLevel: number;
  apText: string;
  prerequisites: string;
  costs?: number[]; // AP je Stufe (Stufe I = Index 0)
  options?: TraitOption[]; // z. B. A-/B-/C-/D-Fertigkeit
  once?: boolean; // jede Auswahl nur einmal (außer mit Unterauswahl)
  maxOptions?: number; // höchstens so viele verschiedene
  onePerGroup?: boolean;
  perLevel?: boolean; // Preis der Auswahl gilt je Stufe
  rankedOptions?: boolean; // Fertigkeitsspezialisierung: je Talent 1×, 2×, 3× der Preis, ab FW 6/12/18
  apRange?: { min: number; max: number; default: number }; // Preis legt der Meister fest
  perUnit?: boolean; // mehrfach wählbar (pro Talent, pro Giftart, …)
  ranked?: boolean; // Merkmals-/Aspektkenntnis: `costs` gelten für die erste, zweite, dritte Wahl
  lead?: PropertyKey; // Leiteigenschaft einer Tradition; fehlt, wenn sie keine hat
  leadHalf?: boolean; // zählt nur zur Hälfte (aufgerundet) für die AE
  checks?: TraitCheck[];
}

export interface ChosenTrait {
  id: string;
  level: number;
  paidLevel?: number; // nur abgeleitet (getOwnTrait): bis zu dieser Stufe schon durch die Profession abgedeckt
  option?: string;
  spec?: string; // Spezifikation, z. B. das Talent bei Begabung
  ap?: number; // von Hand: Einträge ohne festen Preis und Auswahl „Andere“
  boughtBack?: number; // zurückgekaufte permanente AsP eines Traditionsartefakts
  source?: 'profession' | 'species'; // daraus abgeleitet, nicht entfernbar
  free?: boolean; // in den AP des Professionspakets bzw. der Spezies enthalten
}

export type ProfessionCategory = 'kämpfer' | 'ordensleute' | 'profane' | 'zauberer' | 'geweihte';

// Vor-/Nachteil oder SF aus Voraussetzungen bzw. Paket einer Profession
export interface PackageTrait {
  id: string;
  level: number;
  spec?: string;
  option?: string;
}

export type SpellKind = 'Zauber' | 'Ritual' | 'Zaubertrick' | 'Liturgie' | 'Zeremonie' | 'Segnung' | 'Magische Handlung';

// Eintrag aus spells.json (gen_reference.py)
export interface Spell {
  name: string;
  kind: SpellKind;
  url: string;
  probe?: PropertyKey[];
  sf?: 'A' | 'B' | 'C' | 'D';
  feature?: string; // Merkmal (Zauber) bzw. Aspekt (Liturgie)
  spread?: string; // Verbreitung: Traditionen bzw. Gottheiten
  effect?: string; // Anfang der Wirkung laut Wiki
  animal?: string; // Animistenkraft je Tierart: ein Eintrag pro Tier
  asp?: string; // AsP-Kosten, nur bei `animal`
  needs?: string; // Animistenkraft, die vorher auf FW 10 sein muss
}

export interface PackageSpell {
  name: string;
  value?: number;
  kind?: string; // SpellKind; fehlt ohne Eintrag in spells.json
  url?: string;
}

// 'eine der folgenden Kampftechniken 12: …'
export interface PackageChoice<T> {
  count: number;
  value: number | null;
  options: T[];
}

export interface ProfessionVariant {
  id: string;
  name: string;
  apCost: number;
  erfahrungsgradId?: string; // höheres Paket derselben Profession: gilt automatisch ab diesem Erfahrungsgrad
  minProperties?: Partial<Record<PropertyKey, number>>;
  talents?: Record<string, number>; // ersetzt den Paketwert
  combatTechniques?: Record<string, number>;
  combatChoices?: PackageChoice<string>[];
  spells?: Record<string, number>; // ersetzt den Paketwert oder kommt dazu
  removeSpells?: string[];
  spellChoices?: PackageChoice<PackageSpell>[]; // ersetzt die Auswahlen des Grundpakets
  requiredTraits?: PackageTrait[]; // zusätzlich zu denen der Profession, kosten AP
  cultureConstraint?: string[];
  languageAP?: { ap: number; scripts: boolean }; // ersetzt das Budget der Profession
  addTraits?: PackageTrait[];
  removeTraits?: string[];
  removeSpecs?: string[]; // ersetzte Fertigkeitsspezialisierungen des Grundpakets
  notes?: string[];
  removeNotes?: string[]; // Texte des Grundpakets, die hier nicht gelten
  talentBudget?: null; // ohne das Budget des Grundpakets
}

// AP im Paket für Talente nach Wahl: eine Gruppe (`others`: ohne die Talente des Pakets) oder eine Liste, höchstens bis FW `max`
export interface TalentBudget {
  ap: number;
  group?: TalentGroup;
  others?: boolean;
  talents?: string[];
  max?: number;
}

// Profession aus dem Regel-Wiki (generiert von scripts/wiki/gen_professions.py)
export interface Profession {
  id: string;
  name: string;
  url: string;
  category: ProfessionCategory;
  apCost: number;
  prerequisites: string;
  erfahrungsgradId?: string; // Mindest-Erfahrungsgrad („brillant“, „legendär“)
  minProperties?: Partial<Record<PropertyKey, number>>;
  requiredTraits?: PackageTrait[]; // kosten zusätzlich AP
  speciesConstraint?: string[];
  cultureConstraint?: string[];
  packageTraits?: PackageTrait[]; // im AP-Wert enthalten
  languageAP?: { ap: number; scripts: boolean }; // „Sprachen (und Schriften) für insgesamt N AP“
  talentBudget?: TalentBudget;
  specChoice?: string[]; // Fertigkeitsspezialisierung für eines dieser Talente, im AP-Wert enthalten
  traitChoice?: (PackageTrait & { name: string })[]; // eine dieser SF, im AP-Wert enthalten; `name` ist der Auswahltext
  curseAP?: number; // „Flüche für insgesamt N AP“
  spellCredit?: Record<string, number>; // im AP-Wert enthaltenes Guthaben je Zauber, nur im Grundpaket
  combatTechniques?: Record<string, number>;
  combatChoices?: PackageChoice<string>[];
  combatBudget?: { ap: number; options: string[] }; // frei verteilbare AP für diese Kampftechniken, im AP-Wert enthalten
  talents?: Record<string, number>;
  spells?: PackageSpell[];
  spellChoices?: PackageChoice<PackageSpell>[];
  variants?: ProfessionVariant[];
  notes?: string[]; // nicht auswertbare Paketteile
}

export interface CombatTechnique {
  name: string;
  url: string;
  ranged: boolean;
  lead: PropertyKey[];
  sf: 'A' | 'B' | 'C' | 'D';
}

export interface Language {
  name: string;
  region: string;
  dialects: string;
  script: string;
  note: string;
  maxLevel: number;
}

export interface Script {
  name: string;
  region: string;
  cost: number;
  languages: string;
}


export interface CharacterProperties {
  MU: number;
  KL: number;
  IN: number;
  CH: number;
  FF: number;
  GE: number;
  KO: number;
  KK: number;
}

export interface SpeciesChoice {
  speciesId: string;
  propertyChoices: Record<string, PropertyKey>;
}

export interface Character {
  name: string;
  erfahrungsgradId: string;
  speciesChoice: SpeciesChoice;
  cultureId: string;
  professionId: string;
  properties: CharacterProperties;
  talents: Record<string, number>; // gekaufte Punkte je Talent, ohne Pakete
  combatTechniques: Record<string, number>; // gekaufte Punkte je Kampftechnik, ohne Paket
  spells: Record<string, number>; // selbst gelernte bzw. gesteigerte Zauber/Liturgien: Name -> FW
  spellCuts: Record<string, number>; // Paketzauber unter dem Paketwert: Name -> FW, -1 = entfernt
  traits: ChosenTrait[];
  professionVariant: string; // '' = Grundprofession
  professionChoices: Record<string, string[]>; // 'kt:0' / 'spell:0' -> gewählte Optionen
  languages: { name: string; level: number }[];
  scripts: string[];
}

export interface APCostBreakdown {
  species: number;
  properties: number;
  culture: number;
  profession: number;
  advantages: number;
  disadvantages: number; // Gutschrift aus Nachteilen (positiv)
  specialAbilities: number;
  talents: number;
  combatTechniques: number;
  spells: number;
  languages: number; // Sprachen & Schriften über dem Paket-Budget
  total: number;
  maxAP: number;
  remaining: number;
  propertySum: number;
  maxPropertySum: number;
}

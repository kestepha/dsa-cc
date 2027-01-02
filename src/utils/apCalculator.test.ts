import { beforeEach, describe, expect, it } from 'vitest';
import { getSelectableCultures, compareSpells, canSelectProfession, getTalentCredit, getCombatCredit, getPackageTraits, getPermanentAsp, getTraitOptionProblems, getCapAP, isOwnSpell, getKnowledgeThemes, getSpellMax, calculateAPBreakdown, canAddTrait, getSpellsTitle, canIncreaseTalent, getTalentAP, canIncreaseCombatTechnique, getCombatTechniqueAP, canLearnSpell, canRaiseSpell, getSpellCounts, getSpellCredit, getSpellEntries, getSpellKinds, canDecreaseProperty, canIncreaseProperty, getAllTraits, getCombatTechniqueValues, getLanguageAP, getProfessionPackage, getTraitCost, getTraitRecommendation, getUnmetPrerequisites, getUsualProfessions, getUsualProfessionTerms, getPropertyCostFromBase, getDerivedValues, getSpeciesChoices, getTalentValues, isValidCharacter, migrateCharacter, exportCharacter, getMotherTongue } from './apCalculator';
import { useCharacterStore } from '../store/characterStore';
import { CULTURE_DETAILS } from '../data/cultureDetails';
import { SPECIES } from '../data/species';
import { PROFESSIONS } from '../data/professions';
import { TALENTS } from '../data/talents';
import { isCompanionTrait, RENAMED_TRAITS, TRAIT_BY_ID, TRAIT_RECOMMENDATIONS, TRAITS } from '../data/traits';
import { CULTURES } from '../data/cultures';
import { COMBAT_TECHNIQUES, RENAMED_SCRIPTS, SCRIPTS, SPELL_BY_NAME, SPELLS } from '../data/reference';
import type { Character, TraitCondition } from '../types/character';

const store = () => useCharacterStore.getState();
beforeEach(() => store().resetCharacter()); // jeder Test startet mit frischem Helden

describe('Eigenschaftskosten', () => {
  it('follows the cost curve: 15 AP per point up to 14, then 30, 45, ...', () => {
    expect(getPropertyCostFromBase(8)).toBe(0);
    expect(getPropertyCostFromBase(14)).toBe(90);
    expect(getPropertyCostFromBase(15)).toBe(120);
    expect(getPropertyCostFromBase(16)).toBe(165);
  });
});

describe('store', () => {
  beforeEach(() => store().resetCharacter());

  // Schritt 5 im Wiki: 100 Punkte kosten 555 AP mit einem Wert auf 15, 570 AP mit zwei
  it('starts every property at 8 and charges every point above, also for the species mod', () => {
    store().setSpecies('zwerg'); // KO +1, KK +1, CH -2
    expect(store().character.properties).toEqual({ MU: 8, KL: 8, IN: 8, CH: 8, FF: 8, GE: 8, KO: 8, KK: 8 });
    expect(store().getAPBreakdown().properties).toBe(0);
    expect(canDecreaseProperty('CH', store().character).allowed).toBe(false);
    store().increaseProperty('KO');
    expect(store().getAPBreakdown().properties).toBe(15);
    const cost = (properties: Character['properties']) => calculateAPBreakdown({ ...store().character, properties }).properties;
    expect(cost({ MU: 14, KL: 11, IN: 12, CH: 11, FF: 11, GE: 13, KO: 13, KK: 15 })).toBe(555);
    expect(cost({ MU: 14, KL: 11, IN: 12, CH: 10, FF: 12, GE: 11, KO: 15, KK: 15 })).toBe(570);
  });

  it('keeps bought points when re-selecting or moving a species choice', () => {
    store().setSpecies('elf');
    store().setCultura('auelfen');
    store().increaseProperty('MU');
    const { choiceKey } = getSpeciesChoices('elf')[0];

    store().setErfahrungsgrad(store().character.erfahrungsgradId);
    store().setSpecies('elf');
    store().setSpeciesChoice(choiceKey, 'KK');
    expect(store().character.properties).toMatchObject({ MU: 9, KL: 8, KK: 8 });
    expect(store().character.cultureId).toBe('auelfen');
  });

  it('resets bought properties to the minimums of the new profession', () => {
    store().setSpecies('mensch');
    store().setCultura('mittelreicher');
    store().increaseProperty('CH');
    store().setProfession('kriegerin');
    expect(store().character.properties.CH).toBeGreaterThan(8); // erste Wahl behält Gekauftes
    store().increaseProperty('MU');
    store().setProfession('borongeweihter');
    const changed = store().character;
    expect(changed.professionId).toBe('borongeweihter');

    store().resetCharacter();
    store().setSpecies('mensch');
    store().setCultura('mittelreicher');
    store().setProfession('borongeweihter');
    expect(changed.properties).toEqual(store().character.properties);
  });

  it('resets bought properties when a new culture drops the profession', () => {
    store().setSpecies('mensch');
    store().setCultura('mittelreicher');
    store().setProfession('kriegerin');
    store().setCultura('thorwaler');
    expect(store().character).toMatchObject({ cultureId: 'thorwaler', professionId: '' });
    expect(store().character.properties).toEqual({ MU: 8, KL: 8, IN: 8, CH: 8, FF: 8, GE: 8, KO: 8, KK: 8 });
  });

  it('shifts the property maximum by the species mod', () => {
    store().setSpecies('mensch'); // Erfahren: max 14
    store().setSpeciesChoice(getSpeciesChoices('mensch')[0].choiceKey, 'KK');
    for (let i = 0; i < 10; i++) store().increaseProperty('KK');
    expect(store().character.properties.KK).toBe(15);
    store().setSpeciesChoice(getSpeciesChoices('mensch')[0].choiceKey, 'MU'); // KK wieder höchstens 14
    expect(store().character.properties).toMatchObject({ MU: 8, KK: 14 });

    store().setSpecies('elf'); // KL -2
    for (let i = 0; i < 10; i++) store().increaseProperty('KL');
    expect(store().character.properties.KL).toBe(12);
  });

  it('blocks increases the AP budget cannot pay for', () => {
    const c: Character = {
      ...store().character,
      erfahrungsgradId: 'unerfahren', // 900 AP
      cultureId: 'andergaster', // 20
      professionId: 'kriegerin', // 216
      properties: { MU: 12, KL: 12, IN: 12, CH: 12, FF: 12, GE: 12, KO: 9, KK: 8 }, // 6 x 60 + 15
    };
    expect(calculateAPBreakdown(c).remaining).toBe(900 - 20 - 216 - 375);
    const expensive = { ...c, traits: [{ id: 'vorteil:hass-auf', level: 1, ap: 280 }] }; // AP von Hand
    expect(canIncreaseProperty('KK', expensive)).toEqual({ allowed: false, reason: 'Nicht genügend AP' });
  });
});

it('does not reorder the species data', () => {
  const before = JSON.stringify(SPECIES);
  getSpeciesChoices('mensch');
  store().setSpecies('mensch');
  expect(JSON.stringify(SPECIES)).toBe(before);
});

describe('isValidCharacter', () => {
  it('accepts a fresh character and rejects broken or over-cap files', () => {
    store().resetCharacter();
    const ok = store().character;
    expect(isValidCharacter(ok)).toBe(true);
    expect(isValidCharacter(null)).toBe(false);
    expect(isValidCharacter({ erfahrungsgradId: 'erfahren', properties: {}, speciesChoice: { speciesId: 'mensch' } })).toBe(false);
    expect(isValidCharacter({ ...ok, properties: { ...ok.properties, MU: 25 } })).toBe(false);
    expect(isValidCharacter({ ...ok, properties: { ...ok.properties, MU: 7 } })).toBe(false);
  });

  it('raises values below 8 in files saved when species mods still changed the value', () => {
    store().setSpecies('elf');
    const elf = { ...store().character, properties: { ...store().character.properties, KL: 6, IN: 9, GE: 9 } };
    for (const extra of [{}, { version: 2 }]) {
      const loaded = migrateCharacter({ ...elf, ...extra }) as Character;
      expect(loaded.properties).toMatchObject({ KL: 8, IN: 9, GE: 9 });
      expect(isValidCharacter(loaded)).toBe(true);
      expect(calculateAPBreakdown(loaded).properties).toBe(30); // die früher kostenlosen Punkte kosten jetzt
    }
    expect(isValidCharacter(migrateCharacter({ ...elf, version: 3 }))).toBe(false);
    expect(isValidCharacter(migrateCharacter({ ...elf, properties: null }))).toBe(false);
  });
});

it('applies the Kulturpaket to the talents', () => {
  const t = getTalentValues({ ...store().character, cultureId: 'andergaster' });
  expect(t['Holzbearbeitung']).toBe(2);
  expect(t['Sagen & Legenden']).toBe(1);
  expect(t['Klettern']).toBe(0);
  expect(Object.keys(t)).toHaveLength(59);
  expect(Object.values(getTalentValues(store().character)).every(v => v === 0)).toBe(true);
});

describe('Talente steigern', () => {
  const talent = (name: string) => TALENTS.find(t => t.name === name)!;
  const raise = (name: string, times: number) => { for (let i = 0; i < times; i++) store().changeTalent(talent(name), 1); };
  const value = (name: string) => getTalentValues(store().character)[name];

  it('charges each step above the package by factor and refunds it', () => {
    store().setCultura('andergaster');
    const start = value('Holzbearbeitung'); // 2 aus dem Kulturpaket, Faktor B
    const before = store().getAPBreakdown().total;
    raise('Holzbearbeitung', 2);
    expect(value('Holzbearbeitung')).toBe(start + 2);
    expect(store().getAPBreakdown().total - before).toBe(2 * 2);
    for (let i = 0; i < 5; i++) store().changeTalent(talent('Holzbearbeitung'), -1);
    expect(value('Holzbearbeitung')).toBe(start); // nie unter das Paket
    expect(store().getAPBreakdown().total).toBe(before);
  });

  it('follows the cost table above 12', () => {
    const c: Character = { ...store().character, erfahrungsgradId: 'meisterlich' };
    const cost = (points: number) => getTalentAP({ ...c, talents: { Klettern: points } }, talent('Klettern')); // Faktor B
    expect([12, 13, 14, 15].map(cost)).toEqual([24, 28, 34, 42]);
  });

  it('stops at the Erfahrungsgrad limit and at 0 AP', () => {
    raise('Klettern', 30);
    expect(value('Klettern')).toBe(10); // Erfahren
    for (const [eg, max] of [['kompetent', 13], ['meisterlich', 16]] as const) { // Höchstwert steigt mit, auch bei Eigenschaften 8
      store().setErfahrungsgrad(eg);
      raise('Klettern', 30);
      raise('Fliegen', 30);
      expect([value('Klettern'), value('Fliegen')]).toEqual([max, max]);
    }
    const broke: Character = { ...store().character, traits: [{ id: 'vorteil:zauberer', level: 1, ap: 0 }], erfahrungsgradId: 'unerfahren', properties: { MU: 14, KL: 14, IN: 14, CH: 14, FF: 14, GE: 14, KO: 14, KK: 14 }, cultureId: 'andergaster', professionId: 'kriegerin' };
    expect(canIncreaseTalent(broke, talent('Schwimmen')).reason).toBe('Nicht genügend AP');
  });

  it('keeps bought points off the bill when a limit drops, and checks imports', () => {
    store().setErfahrungsgrad('legendär');
    raise('Klettern', 14);
    expect(value('Klettern')).toBe(14);
    store().setErfahrungsgrad('erfahren');
    expect(value('Klettern')).toBe(10);
    expect(store().getAPBreakdown().talents).toBe(20);
    const c = store().character;
    expect(isValidCharacter(c)).toBe(true);
    expect(isValidCharacter({ ...c, talents: { Unsinn: 1 } })).toBe(false);
    expect(isValidCharacter({ ...c, talents: { Klettern: -1 } })).toBe(false);
    const { talents: _, ...old } = c;
    expect(isValidCharacter(old)).toBe(true);
    store().loadCharacter(old as Character);
    expect(store().character.talents).toEqual({});
  });
});

describe('Kampftechniken steigern', () => {
  const kt = (name: string) => COMBAT_TECHNIQUES.find(k => k.name === name)!;
  const raise = (name: string, times: number) => { for (let i = 0; i < times; i++) store().changeCombatTechnique(kt(name), 1); };
  const value = (name: string) => getCombatTechniqueValues(store().character).find(v => v.name === name)!.value;

  it('charges each step above 6 by factor, refunds it and stops at the Erfahrungsgrad limit', () => {
    raise('Dolche', 30); // Faktor B, Erfahren: 12
    expect(value('Dolche')).toBe(12);
    expect(store().getAPBreakdown().combatTechniques).toBe(6 * 2);
    expect(canIncreaseCombatTechnique(store().character, kt('Dolche')).reason).toBe('Höchstwert 12 des Erfahrungsgrads erreicht');
    store().changeCombatTechnique(kt('Dolche'), -1);
    expect([value('Dolche'), store().getAPBreakdown().combatTechniques]).toEqual([11, 10]);
    for (let i = 0; i < 10; i++) store().changeCombatTechnique(kt('Dolche'), -1);
    expect([value('Dolche'), store().getAPBreakdown().total]).toEqual([6, 0]);
  });

  it('follows the cost table above 12 and starts at the package value', () => {
    const c: Character = { ...store().character, erfahrungsgradId: 'legendär' };
    const cost = (points: number) => getCombatTechniqueAP({ ...c, combatTechniques: { Schwerter: points } }, kt('Schwerter')); // Faktor C
    expect([6, 7, 8, 9].map(cost)).toEqual([18, 24, 33, 45]); // 12, 13, 14, 15
    store().setProfession('kriegerin');
    store().setProfessionChoice('kt:0', ['Schwerter']); // Paket: 12
    raise('Schwerter', 1);
    expect([value('Schwerter'), store().getAPBreakdown().combatTechniques]).toEqual([12, 0]); // schon am Höchstwert
  });

  it('keeps bought points off the bill when the limit drops, and checks imports', () => {
    store().setErfahrungsgrad('meisterlich');
    raise('Bögen', 10); // bis 16
    store().setErfahrungsgrad('unerfahren'); // 8
    expect([value('Bögen'), store().getAPBreakdown().combatTechniques]).toEqual([8, 6]);
    const c = store().character;
    expect(isValidCharacter(c)).toBe(true);
    expect(isValidCharacter({ ...c, combatTechniques: { Unsinn: 1 } })).toBe(false);
    const { combatTechniques: _, ...old } = c;
    store().loadCharacter(old as Character);
    expect(store().character.combatTechniques).toEqual({});
  });
});

describe('Zauber & Liturgien lernen', () => {
  const spell = (name: string) => SPELL_BY_NAME.get(name)!;
  const entry = (name: string) => getSpellEntries(store().character).find(e => e.name === name);
  const zauberer = () => store().addTrait('vorteil:zauberer'); // 25 AP, ohne Tradition: nur 'Allgemein' ist eigen

  it('activates for 1× factor, raises by the cost table up to the Erfahrungsgrad and can be removed again', () => {
    zauberer();
    const before = store().getAPBreakdown().total;
    store().learnSpell(spell('Armatrutz')); // Allgemein, Faktor C
    expect([entry('Armatrutz')?.value, store().getAPBreakdown().spells]).toEqual([0, 3]);
    for (let i = 0; i < 20; i++) store().changeSpell('Armatrutz', 1);
    expect([entry('Armatrutz')?.value, entry('Armatrutz')?.ap]).toEqual([10, 3 + 10 * 3]); // Erfahren: 10
    for (let i = 0; i < 11; i++) store().changeSpell('Armatrutz', -1);
    expect(entry('Armatrutz')).toBeUndefined();
    expect(store().getAPBreakdown().total).toBe(before);
    expect(canLearnSpell(store().character, SPELLS.find(s => s.kind === 'Liturgie')!).allowed).toBe(false); // braucht Geweihter
  });

  it('charges Zaubertricks 1 AP and limits foreign spells', () => {
    zauberer();
    const trick = SPELLS.find(s => s.kind === 'Zaubertrick')!;
    store().learnSpell(trick);
    expect([entry(trick.name)?.value, entry(trick.name)?.ap]).toEqual([null, 1]);
    const foreign = SPELLS.filter(s => s.kind === 'Zauber' && s.sf && !(s.spread ?? '').includes('Allgemein')).slice(0, 3);
    foreign.forEach(s => store().learnSpell(s));
    expect(getSpellCounts(store().character)).toMatchObject({ active: 2, foreign: 2, maxForeign: 2 }); // Erfahren: 2 Fremdzauber
    expect(canLearnSpell(store().character, foreign[2]).reason).toBe('Höchstens 2 Fremdzauber beim Erfahrungsgrad');
  });

  it('offers Segnungen and magische Handlungen only to the matching tradition', () => {
    const hero = (professionId: string): Character => ({ ...store().character, professionId });
    const count = (id: string, kind: string) => getSpellEntries(hero(id)).filter(e => e.kind === kind).length;
    expect([count('borongeweihter', 'Segnung'), count('avesgeweihte', 'Segnung'), count('numinorupriester', 'Segnung')]).toEqual([12, 9, 6]);
    expect(canLearnSpell(hero('avesgeweihte'), spell('Grabsegen')).allowed).toBe(false); // Verbreitung ohne Aves
    expect(canLearnSpell(hero('zsahh-priesterin'), spell('Grabsegen')).allowed).toBe(true);
    expect(getSpellKinds(hero('achazschamane'))).not.toContain('Segnung');

    const dance = getSpellEntries(hero('sharisad')).find(e => e.name === 'Tanz der Bilder')!;
    expect([dance.kind, dance.value, dance.foreign, dance.spell?.sf]).toEqual(['Magische Handlung', 5, false, expect.any(String)]);
    expect(canLearnSpell(hero('sharisad'), spell('Patronruf')).reason).toBe('Nur mit passender Tradition');
    const meister = { ...store().character, professionId: '', traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: 'magisch:tradition-meistertalentierte', level: 1 }] };
    expect([getSpellKinds(meister), getSpellsTitle(meister)]).toEqual([[], 'Zauber & Rituale']);
    expect(getSpellKinds(hero('belhankaner-magierin'))).not.toContain('Magische Handlung');
    expect(new Set(SPELLS.map(s => s.name)).size).toBe(SPELLS.length); // Namen sind Schlüssel

    // Segnungen: 1 AP, zählen nicht zur Höchstzahl
    const c = { ...hero('zsahh-priesterin'), spells: { Grabsegen: 0 } };
    expect([calculateAPBreakdown(c).spells, getSpellCounts(c).active]).toEqual([1, getSpellCounts(hero('zsahh-priesterin')).active]);
    expect(calculateAPBreakdown({ ...hero('zsahh-priesterin'), spellCuts: { Tranksegen: -1 } }).spells).toBe(-1);
  });

  it('applies the learning rules of the traditions', () => {
    const hero = (professionId: string, spells = {}, spellCuts = {}): Character => ({ ...store().character, erfahrungsgradId: 'legendär', professionId, spells, spellCuts });
    const why = (c: Character, name: string) => canLearnSpell(c, spell(name)).reason;
    // Geweihte: nur allgemeine und eigene Liturgien
    const praios = SPELLS.find(s => s.kind === 'Liturgie' && /^Praios \([^,]*$/.test(s.spread ?? ''))!;
    expect(why(hero('borongeweihter'), praios.name)).toBe('Nur allgemeine Liturgien und die der eigenen Kirche');
    expect(getSpellEntries(hero('borongeweihter', { [praios.name]: 2 })).find(e => e.name === praios.name)?.problem).toBeTruthy(); // bleibt, wird markiert
    // Animisten: 3 Zauber jeder Tradition, Faktor höchstens B und einmal C, keine Rituale
    const nuan = 'nuan-nivesisches-wolfskind'; // Paket: Adlerauge, Axxeleratus, Firnlauf
    const cut = { Adlerauge: -1 };
    expect(getSpellCounts(hero(nuan)).foreign).toBe(0);
    expect(why(hero(nuan), 'Motoricus')).toBe('Animisten: höchstens 3 Zauber');
    expect(why(hero(nuan, {}, cut), 'Motoricus')).toBeUndefined();
    expect(why(hero(nuan, {}, cut), 'Ignisphaero')).toBe('Animisten: höchstens Faktor B, ein Zauber mit C');
    expect(getSpellKinds(hero(nuan))).toEqual(['Zauber', 'Zaubertrick', 'Magische Handlung']);
    // Barden und Tänzer: nur Handlungen und Tricks; Schelme Zauber nur mit Imitationszauberei
    expect(getSpellKinds(hero('sharisad'))).toEqual(['Zaubertrick', 'Magische Handlung']);
    const schelm = hero('schelmin');
    expect(why(schelm, 'Motoricus')).toBe('Schelme: nur mit SF Imitationszauberei');
    const mimic = { ...schelm, traits: [{ id: 'magisch:imitationszauberei', level: 1 }] };
    expect([why(mimic, 'Motoricus'), why({ ...mimic, spells: { Motoricus: 0 } }, 'Odem Arcanum')]).toEqual([undefined, 'Schelme: höchstens 1 Zauber']);
    const petro = { ...store().character, professionId: '', traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: 'magisch:tradition-petromantierer', level: 1 }] };
    const temporal = SPELLS.find(s => s.kind === 'Zauber' && s.feature === 'Temporal' && !s.spread?.includes('Petromantierer'))!;
    expect(why(petro, temporal.name)).toMatch(/^Petromantierer: kein Merkmal/);
    // gleichgestellte Traditionen
    expect(getSpellCounts(hero('qabaloth-der-nachtwinde')).foreign).toBeLessThan(2);
    expect(why(hero('adoru-magier-dorukha-goetterblut'), 'Schlangenruf (Zauber)')).toBe('Adoru-Magier: keine Zauber fremder Traditionen');
  });

  it('offers Flüche, Herrschafts-, Geoden- and Goblinrituale and Bannzeichen, limited to the own tribe or music tradition', () => {
    const hero = (professionId: string, cultureId = '', spells = {}): Character => ({ ...store().character, erfahrungsgradId: 'legendär', professionId, cultureId, spells });
    const why = (c: Character, name: string) => canLearnSpell(c, spell(name)).reason;
    const withTradition = (id: string, cultureId = ''): Character => ({ ...hero('', cultureId), traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: `magisch:tradition-${id}`, level: 1 }] });
    expect(SPELLS.filter(s => s.kind === 'Magische Handlung' && (!s.sf || s.probe?.length !== 3)).map(s => s.name)).toEqual([]);
    expect(['Geister', 'Elementare'].map(x => spell(`Schutzrune vor ${x}`).sf)).toEqual(['B', 'C']);
    expect([why(hero('katzenhexe'), 'Hexenschuss'), why(withTradition('darna'), 'Hexenschuss'), why(withTradition('druiden'), 'Wurzel des Blutes'),
      why(withTradition('goblinzauberinnen'), 'Goblin-Hauch'), why(withTradition('bannzeichner'), 'Bannzeichen wider Spinnen'), why(withTradition('brobim-geoden'), 'Gestalt aus Rauch')])
      .toEqual(Array(6).fill(undefined));
    expect(why(withTradition('druiden'), 'Hexenschuss')).toBe('Nur mit passender Tradition');
    expect(['Spinnen', 'Geister', 'Dämonen'].map(x => spell(`Bannzeichen wider ${x}`).sf)).toEqual(['A', 'B', 'C']);
    // 'Hagelschlag' im Paket meint das Ritual, nicht den gleichnamigen Fluch
    expect(getSpellEntries(hero('gratenfelser-haindruide')).map(e => e.name)).toContain('Hagelschlag und Sturmgebrüll');
    expect(getSpellEntries(hero('hueter-der-kraft')).map(e => e.name)).toContain('Fluch der Pestilenz');

    // Teiltradition nach Kultur bzw. Profession
    const tribal = SPELLS.find(s => s.spread === 'Animisten (Orks)')!.name;
    expect([why(withTradition('animisten', 'orkland'), tribal), why(withTradition('animisten', 'nivesen'), tribal)]).toEqual([undefined, 'Nur für Animisten (Orks)']);
    const dance = SPELLS.find(s => s.spread === 'Zaubertänzer (Rahkisa)')!.name;
    expect([why(withTradition('zaubertaenzer', 'novadis'), dance), why(withTradition('zaubertaenzer', 'mhanadistani'), dance), why(withTradition('zaubertaenzer', 'horasier'), dance)])
      .toEqual([undefined, 'Nur für Zaubertänzer (Rahkisa)', undefined]);
    expect(why(hero('diener-der-erdmutter'), 'Gestalt aus Rauch')).toBe('Nur für Brobim-Geoden, Geoden (Herren der Erde)');

    // Fluch-Budget der Eulenhexe (12 AP): FW 3 kostet 2 + 3 × 2 = 8, zwei Flüche 16
    const spells = (s: Record<string, number>) => calculateAPBreakdown(hero('eulenhexe', '', s)).spells;
    expect([spells({ Hexenschuss: 3 }), spells({ Hexenschuss: 3, 'Schlaf rauben': 3 })]).toEqual([0, 4]);
  });

  it('offers Animistenkräfte per animal, bound to one Tierpatron and to their prerequisite', () => {
    const hero = (spells: Record<string, number>): Character => ({
      ...store().character, erfahrungsgradId: 'legendär', cultureId: 'gjalsker', spells, traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: 'magisch:tradition-animisten', level: 1 }],
    });
    const why = (c: Character, name: string) => canLearnSpell(c, spell(name)).reason;
    const problem = (c: Character, name: string) => getSpellEntries(c).find(e => e.name === name)?.problem;
    expect(SPELLS.filter(s => s.animal)).toHaveLength(27 * 3);
    expect(['Bär', 'Wolf', 'Mammut'].map(a => [spell(`Mächtiger Patronruf I (${a})`).sf, spell(`Mächtiger Patronruf I (${a})`).asp])).toEqual([['C', '12 AsP'], ['B', '8 AsP'], ['D', '16 AsP']]);

    expect(why(hero({ Patronruf: 9 }), 'Mächtiger Patronruf I (Bär)')).toBe('Braucht Patronruf mit FW 10');
    expect(why(hero({ Patronruf: 10 }), 'Mächtiger Patronruf I (Bär)')).toBeUndefined();
    expect(why(hero({ 'Tierkräfte II': 10 }), 'Tierverwandlung (Bär)')).toBe('Braucht Tierkräfte III mit FW 10');

    // ein primärer Patron; Reihenfolge im Speicher egal
    const bear = hero({ 'Mächtiger Patronruf I (Bär)': 10, 'Mächtiger Patronruf II (Bär)': 10, Patronruf: 10 });
    expect([problem(bear, 'Mächtiger Patronruf I (Bär)'), problem(bear, 'Mächtiger Patronruf II (Bär)')]).toEqual([undefined, undefined]);
    expect(why(bear, 'Mächtiger Patronruf I (Wolf)')).toBe('Nur für das Tier des primären Patrons (Bär)');
    expect(problem({ ...bear, spells: { ...bear.spells, Patronruf: 5 } }, 'Mächtiger Patronruf I (Bär)')).toBe('Braucht Patronruf mit FW 10');
    expect(calculateAPBreakdown(hero({ Patronruf: 10, 'Mächtiger Patronruf I (Bär)': 2 })).spells - calculateAPBreakdown(hero({ Patronruf: 10 })).spells).toBe(3 + 2 * 3); // SF C

    const raise = (c: Character, name: string) => canRaiseSpell(c, getSpellEntries(c).find(e => e.name === name)!).reason;
    expect(raise(bear, 'Mächtiger Patronruf II (Bär)')).toBe('Nicht höher als Mächtiger Patronruf I (Bär)');
    expect(raise(bear, 'Mächtiger Patronruf I (Bär)')).toBeUndefined(); // Patronruf ist keine Stufe davon
  });

  it('lets Druiden, Elfen, Gildenmagier and Hexen learn three Bannzeichen with Bannzeichnungskunde', () => {
    const hero = (tradition: string, spells: Record<string, number> = {}, kunde = true): Character => ({
      ...store().character, spells, traits: ['vorteil:zauberer', `magisch:tradition-${tradition}`, ...(kunde ? ['magisch:bannzeichnungskunde'] : [])].map(id => ({ id, level: 1 })),
    });
    const why = (c: Character, name = 'Bannzeichen wider Gift') => canLearnSpell(c, spell(name)).reason;
    expect([why(hero('gildenmagier')), why(hero('gildenmagier', {}, false)), why(hero('schelme'))]).toEqual([undefined, 'Nur mit passender Tradition', 'Nur mit passender Tradition']);
    const three = { 'Bannzeichen wider Geister': 0, 'Bannzeichen wider Feen': 0, 'Siegel der Seelenruhe': 0 };
    expect(why(hero('gildenmagier', three))).toBe('Bannzeichnungskunde: höchstens 3 Bannzeichen');
    expect([why(hero('bannzeichner', three, false)), getSpellCounts(hero('gildenmagier', three)).foreign]).toEqual([undefined, 0]);
    expect([getSpellKinds(hero('gildenmagier')).includes('Magische Handlung'), getSpellKinds(hero('gildenmagier', {}, false)).includes('Magische Handlung')]).toEqual([true, false]);
  });

  it('gives the Geisterbeschwörer his rituals per Erfahrungsgrad', () => {
    const id = 'geisterbeschwoerer-erfahren-kompetent-meisterlich';
    const values = () => ['Geisterruf', 'Geisterbeschwörung'].map(n => getSpellEntries(store().character).find(e => e.name === n)?.value);
    const rudel = () => getAllTraits(store().character).filter(t => t.id === 'magisch:rudelbeschwoerung-geister').map(t => t.level);
    store().setSpecies('mensch');
    store().setCultura('mittelreicher');
    store().setProfession(id);
    expect([values(), rudel()]).toEqual([[10, undefined], []]);
    const at = (eg: string) => {
      store().setErfahrungsgrad(eg);
      return [values(), rudel(), store().character.properties.MU, getProfessionPackage(store().character)?.apCost];
    };
    expect(at('kompetent')).toEqual([[12, 8], [1], 15, 474]);
    expect(at('meisterlich')).toEqual([[12, 12], [2], 16, 674]);
    expect(at('legendär').slice(0, 2)).toEqual([[12, 12], [2]]); // darüber gilt weiter „Meisterlich“
    expect([at('unerfahren')[0], at('unerfahren')[3]]).toEqual([[10, undefined], 380]); // darunter „Erfahren“
    expect(isValidCharacter(store().character)).toBe(true);
  });

  it('takes the package of the Erfahrungsgrad for Feenritter, Elementarist and Nekromantin', () => {
    const pkg = (professionId: string, erfahrungsgradId: string) => getProfessionPackage({ ...store().character, professionId, erfahrungsgradId, professionChoices: { 'kt:0': ['Hiebwaffen'] } })!;
    const levels = (p: ReturnType<typeof pkg>, id: string) => p.traits.filter(t => t.id === id).map(t => t.level);
    const grades = ['erfahren', 'kompetent', 'meisterlich'];
    const ritter = grades.map(g => pkg('feenritter', g));
    expect(ritter.map(p => [p.apCost, p.minProperties.KO, p.minProperties.GE, p.combatTechniques.Schwerter, p.combatTechniques.Hiebwaffen, p.talents.Etikette]))
      .toEqual([[287, 13, 13, 11, 10, 6], [421, 15, 13, 14, 11, 8], [634, 15, 15, 16, 11, 12]]);
    expect(ritter.map(p => ['kampf:finte', 'kampf:belastungsgewoehnung', 'kampf:wuchtschlag'].map(id => levels(p, id)))) // jede SF nur einmal
      .toEqual([[[1], [1], [1]], [[1], [2], [1]], [[2], [2], [2]]]);
    const spells = (id: string, name: string) => grades.map(g => pkg(id, g).spells.find(s => s.name === name)?.value);
    expect(spells('elementarist-erfahren-kompetent-meisterlich', 'Dschinnenruf')).toEqual([undefined, 10, 14]);
    expect(spells('nekromantin-erfahren-kompetent-meisterlich', 'Skelettarius')).toEqual([10, 12, 14]);
    expect(grades.map(g => pkg('nekromantin-erfahren-kompetent-meisterlich', g)).map(p => [levels(p, 'magisch:rudelerschaffung-untote'), p.talents.Alchimie])).toEqual([[[], 5], [[1], 6], [[2], 11]]);
  });

  it('lets the Elementarist pick one faxius, leib and wand spell of any element', () => {
    const id = 'elementarist-erfahren-kompetent-meisterlich';
    const choices = { 'spell:0': ['Ignifaxius'], 'spell:1': ['Frostleib'], 'spell:2': ['Steinwand'] };
    const hero = (erfahrungsgradId: string, extra: Partial<Character> = {}): Character => ({ ...store().character, professionId: id, erfahrungsgradId, professionChoices: choices, ...extra });
    const picked = (c: Character) => getSpellEntries(c).filter(e => Object.values(choices).flat().includes(e.name)).map(e => [e.name, e.base, e.ap]);
    expect(picked(hero('erfahren'))).toEqual([['Ignifaxius', 10, 0], ['Frostleib', 5, 0], ['Steinwand', 8, 0]]);
    expect(picked(hero('meisterlich')).map(e => e[1])).toEqual([14, 9, 10]);
    expect(getProfessionPackage(hero('erfahren'))!.spellChoices.map(c => c.options.length)).toEqual([6, 6, 6]); // ein Zauber je Element
    expect(getSpellEntries(hero('erfahren', { professionChoices: {} })).every(e => e.spell)).toBe(true); // kein „(Element-)…“ mehr
    expect(canRaiseSpell(hero('erfahren'), getSpellEntries(hero('erfahren')).find(e => e.name === 'Frostleib')!).allowed).toBe(true);
    expect(canLearnSpell(hero('erfahren'), SPELL_BY_NAME.get('Aquafaxius')!).allowed).toBe(true); // weitere aus der Bibliothek

    // Guthaben: Dschinnenruf aktivieren (3 AP) ist bezahlt, das Steigern nicht; ab „Kompetent“ gibt es keines
    const spells = (c: Character) => calculateAPBreakdown(c).spells;
    expect([0, 1].map(fw => spells(hero('erfahren', { spells: { Dschinnenruf: fw } })))).toEqual([0, 3]);
    expect(spells(hero('erfahren', { spellCuts: { 'Elementarer Diener': 9 } }))).toBe(-2);
    expect(getSpellCredit(hero('erfahren', { spells: { Dschinnenruf: 1 } }))).toEqual({ budget: 7, spent: 3 });
    expect(getSpellCredit(hero('kompetent')).budget).toBe(0);
    // ohne freie AP: nur das Guthaben reicht
    const free = calculateAPBreakdown(hero('erfahren')).remaining;
    const broke = hero('erfahren', { traits: [{ id: 'vorteil:hass-auf', level: 1, ap: free }] }); // AP von Hand
    expect(calculateAPBreakdown(broke).remaining).toBe(0);
    expect(['Dschinnenruf', 'Aquafaxius'].map(n => canLearnSpell(broke, SPELL_BY_NAME.get(n)!).allowed)).toEqual([true, false]);
  });

  it('keeps package spells free, raises them above the package value, refunds AP below it and ignores spells the hero cannot cast', () => {
    store().setProfession('borongeweihter');
    const pkg = getSpellEntries(store().character).find(e => e.spell?.sf && e.value !== null)!;
    expect(pkg.ap).toBe(0);
    store().changeSpell(pkg.name, 1);
    expect(entry(pkg.name)?.ap).toBeGreaterThan(0);
    store().changeSpell(pkg.name, -1);
    expect([entry(pkg.name)?.ap, store().character.spells, store().character.spellCuts]).toEqual([0, {}, {}]);

    const total = () => store().getAPBreakdown().total;
    const start = total();
    const active = getSpellCounts(store().character).active;
    const factor = { A: 1, B: 2, C: 3, D: 4 }[pkg.spell!.sf!];
    store().changeSpell(pkg.name, -1);
    expect([entry(pkg.name)?.value, total()]).toEqual([pkg.value! - 1, start - factor]);
    for (let i = 0; i < pkg.value!; i++) store().changeSpell(pkg.name, -1); // unter 0: entfernt, samt Aktivierung
    expect([entry(pkg.name)?.removed, total()]).toEqual([true, start - (pkg.value! + 1) * factor]);
    expect(getSpellCounts(store().character).active).toBe(active - 1);
    expect(isValidCharacter(store().character)).toBe(true);
    store().resetSpell(pkg.name);
    expect([entry(pkg.name)?.value, total()]).toEqual([pkg.value, start]);

    store().removeSpell('Grabsegen'); // Pflicht für Geweihte der Zwölfgötter
    expect(store().character.spellCuts).toEqual({});
    store().removeSpell(pkg.name);
    store().setProfession('kriegerin'); // anderes Paket: alte Kürzungen gelten nicht weiter
    expect(store().character.spellCuts).toEqual({});

    const c = { ...store().character, professionId: '', spells: { Armatrutz: 5 } };
    expect(calculateAPBreakdown(c).spells).toBe(0); // kein Zauberer: zählt nicht
    expect(isValidCharacter(c)).toBe(true);
    expect(isValidCharacter({ ...c, spells: { Unsinn: 1 } })).toBe(false);
    const { spells: _, spellCuts: __, ...old } = c;
    store().loadCharacter(old as Character);
    expect([store().character.spells, store().character.spellCuts]).toEqual([{}, {}]);
  });
});

it('derives the Basiswerte like the wiki examples (.5 rounds up)', () => {
  const c: Character = {
    ...store().character,
    erfahrungsgradId: 'erfahren',
    speciesChoice: { speciesId: 'mensch', propertyChoices: {} },
    properties: { MU: 14, KL: 13, IN: 12, CH: 11, FF: 10, GE: 15, KO: 13, KK: 12 },
  };
  expect(getDerivedValues(c)).toEqual({
    LE: 5 + 26, AE: null, KE: null,
    SK: -5 + 7, // (14 + 13 + 12) / 6 = 6.5
    ZK: -5 + 6, // (13 + 13 + 12) / 6 = 6.33
    AW: 8, INI: 15, GS: 8, WS: 7, SchiP: 3, // 7.5, 14.5, 6.5 round up
  });
  expect(getDerivedValues({ ...c, speciesChoice: { speciesId: '', propertyChoices: {} } }).LE).toBeNull();
});

it('applies permanent Vor-/Nachteile to the Basiswerte', () => {
  const hero = (...traits: Character['traits']): Character => ({ ...store().character, speciesChoice: { speciesId: 'mensch', propertyChoices: {} }, traits });
  const base = getDerivedValues(hero());
  const diff = (...traits: Character['traits']) => {
    const v = getDerivedValues(hero(...traits));
    return Object.fromEntries((Object.keys(v) as (keyof typeof v)[]).filter(k => v[k] !== base[k]).map(k => [k, v[k]! - base[k]!]));
  };
  const cases: [string, number, Record<string, number>][] = [
    ['vorteil:hohe-lebenskraft', 7, { LE: 7 }], ['nachteil:niedrige-lebenskraft', 2, { LE: -2 }],
    ['vorteil:hohe-seelenkraft', 1, { SK: 1 }], ['nachteil:niedrige-seelenkraft', 1, { SK: -1 }],
    ['vorteil:hohe-zaehigkeit', 1, { ZK: 1 }], ['nachteil:niedrige-zaehigkeit', 1, { ZK: -1 }],
    ['vorteil:eisern', 1, { WS: 1 }], ['nachteil:glaesern', 1, { WS: -1 }],
    ['vorteil:flink', 1, { GS: 1 }], ['nachteil:behaebig', 1, { GS: -1 }],
    ['vorteil:leichter-gang', 1, { GS: 1 }], ['vorteil:feenblut-oreade', 1, { GS: -1 }],
    ['vorteil:dschinnenblut-luftdschinn', 1, { GS: 1, INI: 2 }],
    ['vorteil:glueck', 3, { SchiP: 3 }], ['nachteil:pech', 2, { SchiP: -2 }],
    ['kampf:kampfreflexe', 3, { INI: 3 }], ['kampf:verbessertes-ausweichen', 2, { AW: 2 }], ['allgemein:weg-des-taenzers', 1, { AW: 1 }],
    ['kampf:comante-stil', 1, {}], // gilt nur im Kampf
    ['vorteil:giftresistenz', 2, {}], // gilt nur gegen Gifte
  ];
  for (const [id, level, expected] of cases) {
    expect(TRAITS.some(t => t.id === id), id).toBe(true);
    expect(diff({ id, level }), id).toEqual(expected);
  }
  expect(diff({ id: 'nachteil:verstuemmelt', level: 1, option: 'Einbeinig' })).toEqual({ GS: -4 }); // 8 halbiert
  expect(diff({ id: 'nachteil:verstuemmelt', level: 1, option: 'Einbeinig' }, { id: 'nachteil:behaebig', level: 1 })).toEqual({ GS: -5 }); // 8 / 2 - 1, nur der Grundwert wird halbiert
  expect(diff({ id: 'nachteil:verstuemmelt', level: 1, option: 'Einarmig' })).toEqual({});
  expect(getDerivedValues({ ...hero({ id: 'vorteil:flink', level: 1 }), speciesChoice: { speciesId: '', propertyChoices: {} } }).GS).toBeNull();
});

it('counts only the highest level when the profession brings a lower one', () => {
  const hero = (level: number): Character => ({ ...store().character, professionId: 'baburiner-kriegerin', traits: level ? [{ id: 'kampf:kampfreflexe', level }] : [] });
  const own = getAllTraits(hero(0)).find(t => t.id === 'kampf:kampfreflexe')!.level;
  expect(own).toBeLessThan(3);
  expect(getDerivedValues(hero(3)).INI! - getDerivedValues({ ...hero(0), professionId: '' }).INI!).toBe(3);
});

describe('Automatische Vor- und Nachteile der Spezies', () => {
  const ids = (c: Character) => getAllTraits(c).map(t => t.id);

  it('lists them for free, with ids and options that exist', () => {
    for (const sp of SPECIES) {
      for (const t of sp.automaticTraits) {
        const trait = TRAITS.find(x => x.id === t.id);
        expect(trait, `${sp.id}: ${t.id}`).toBeDefined();
        if (trait!.options) expect(trait!.options.map(o => o.label)).toContain(t.option);
      }
    }
    store().setSpecies('achaz');
    expect(ids(store().character)).toEqual(['vorteil:dunkelsicht', 'vorteil:zusaetzliche-gliedmassen-schwanz', 'nachteil:kaeltestarre']);
    expect(store().getAPBreakdown()).toMatchObject({ advantages: 0, disadvantages: 0, total: 25 }); // nur die Spezies-AP
    store().setSpecies('mensch');
    expect(ids(store().character)).toEqual([]);
  });

  it('counts them for prerequisites', () => {
    store().setSpecies('mensch');
    expect(canAddTrait(store().character, 'nachteil:instabiler-zauberer').allowed).toBe(false);
    store().setSpecies('elf');
    expect(canAddTrait(store().character, 'nachteil:instabiler-zauberer').allowed).toBe(true);
    expect(canAddTrait(store().character, 'vorteil:zauberer').reason).toBe('Bereits gewählt');
    store().setSpecies('halbork'); // Zäher Hund schließt Zerbrechlich aus
    expect(canAddTrait(store().character, 'nachteil:zerbrechlich').allowed).toBe(false);
  });

  it('does not charge a profession prerequisite the species already brings', () => {
    const hero = (speciesId: string): Character => ({ ...store().character, professionId: 'belhankaner-magierin', speciesChoice: { speciesId, propertyChoices: {} } });
    expect(calculateAPBreakdown(hero('mensch')).advantages - calculateAPBreakdown(hero('elf')).advantages).toBe(25);
    expect(ids(hero('elf')).filter(id => id === 'vorteil:zauberer')).toHaveLength(1);
  });

  it('adds the next level for the difference, also over a dormant own pick', () => {
    store().setSpecies('mensch');
    store().addTrait('vorteil:dunkelsicht');
    store().setSpecies('goblin'); // bringt Stufe I selbst mit, die eigene ruht
    expect(store().getAPBreakdown().advantages).toBe(0);
    store().addTrait('vorteil:dunkelsicht');
    expect(store().character.traits).toEqual([{ id: 'vorteil:dunkelsicht', level: 2 }]);
    expect(store().getAPBreakdown().advantages).toBe(10);
    expect(canAddTrait(store().character, 'vorteil:dunkelsicht').reason).toBe('Bereits gewählt');
  });

  it('counts them towards the 80 AP cap', () => {
    const with60 = (speciesId: string): Character => ({ ...store().character, speciesChoice: { speciesId, propertyChoices: {} }, traits: [{ id: 'vorteil:glueck', level: 2 }] });
    expect([getCapAP(with60('mensch'), 'vorteil'), getCapAP(with60('elf'), 'vorteil'), getCapAP(with60('achaz'), 'nachteil')]).toEqual([60, 90, 15]);
    expect(canAddTrait(with60('mensch'), 'vorteil:flink').allowed).toBe(true);
    expect(canAddTrait(with60('elf'), 'vorteil:flink').reason).toBe('Mehr als 80 AP für Vorteile');
  });
});

it('sorts the library by name, Faktor or Merkmal, entries without one last', () => {
  const spells = ['Abkühlung', 'Ignifaxius', 'Armatrutz', 'Ablativum', 'Eidsegen'].map(n => SPELL_BY_NAME.get(n)!);
  const sorted = (by: 'name' | 'sf' | 'feature') => [...spells].sort((a, b) => compareSpells(a, b, by)).map(s => s.name);
  expect(sorted('name')).toEqual(['Abkühlung', 'Ablativum', 'Armatrutz', 'Eidsegen', 'Ignifaxius']);
  expect(sorted('sf').slice(-4)).toEqual(['Ignifaxius', 'Ablativum', 'Abkühlung', 'Eidsegen']); // C, D, ohne Faktor
  expect(sorted('feature')).toEqual(['Ablativum', 'Abkühlung', 'Ignifaxius', 'Armatrutz', 'Eidsegen']); // Antimagie, Elementar, Heilung …
});

it('has a short effect text for the spells', () => {
  expect(SPELLS.filter(s => !s.effect || !s.spread).map(s => s.name)).toEqual([]);
  expect(isOwnSpell(SPELL_BY_NAME.get('Beeren & Nüsse')!, ['Druiden'])).toBe(true); // '&' im Link: Seite fehlte früher
  expect(Math.max(...SPELLS.map(s => s.effect?.length ?? 0))).toBeLessThanOrEqual(160);
});

it('treats Geoden spells as own spells of the Brobim-Geoden', () => {
  const geoden = SPELLS.filter(s => s.kind === 'Zauber' && s.spread === 'Geoden');
  expect(geoden.length).toBeGreaterThan(0);
  expect(geoden.every(s => isOwnSpell(s, ['Brobim-Geoden']))).toBe(true);
  expect(geoden.some(s => isOwnSpell(s, ['Gildenmagier']))).toBe(false);
});

describe('AE und KE', () => {
  const energies = (tradition: string, MU: number, IN: number, extra: Character['traits'] = []) => {
    const calling = !tradition ? [] : [{ id: tradition.startsWith('karmal') ? 'vorteil:geweihter' : 'vorteil:zauberer', level: 1 }, { id: tradition, level: 1 }];
    const base = store().character;
    const { AE, KE } = getDerivedValues({
      ...base, professionId: '', speciesChoice: { speciesId: 'mensch', propertyChoices: {} },
      properties: { ...base.properties, MU, IN }, traits: [...calling, ...extra],
    });
    return [AE, KE];
  };

  it('adds the Leiteigenschaft of the tradition to 20 (wiki examples)', () => {
    expect(energies('magisch:tradition-elfen', 8, 14)).toEqual([34, null]);
    expect(energies('karmal:tradition-boronkirche', 14, 8)).toEqual([null, 34]);
    expect(energies('', 14, 14)).toEqual([null, null]);
  });

  it('adds half of it, rounded up, or nothing where the tradition says so', () => {
    expect(TRAITS.filter(t => t.leadHalf).map(t => t.id)).toEqual(['animisten', 'darna', 'zauberalchimisten', 'zauberbarden', 'zaubertaenzer'].map(s => `magisch:tradition-${s}`));
    expect(energies('magisch:tradition-animisten', 8, 13)).toEqual([27, null]);
    expect(energies('magisch:tradition-intuitive-zauberer', 8, 14)).toEqual([20, null]);
  });

  it('applies Hohe and Niedrige Astral-/Karmalkraft per level', () => {
    expect(energies('magisch:tradition-elfen', 8, 14, [{ id: 'vorteil:hohe-astralkraft', level: 3 }])).toEqual([37, null]);
    expect(energies('karmal:tradition-boronkirche', 14, 8, [{ id: 'nachteil:niedrige-karmalkraft', level: 2 }])).toEqual([null, 32]);
  });

  it('adds 6 per level of Große Meditation and Hohe Weihe', () => {
    expect(energies('magisch:tradition-elfen', 8, 14, [{ id: 'magisch:grosse-meditation', level: 2 }])).toEqual([46, null]);
    expect(energies('karmal:tradition-boronkirche', 14, 8, [{ id: 'karmal:hohe-weihe', level: 1 }])).toEqual([null, 40]);
  });

  it('subtracts the permanent AsP of artefacts the player bound', () => {
    const ae = (...extra: Character['traits']) => energies('magisch:tradition-gildenmagier', 8, 8, extra)[0]! - energies('magisch:tradition-gildenmagier', 8, 8)[0]!;
    expect(ae({ id: 'magisch:bindung-des-stabes', level: 1 })).toBe(-2);
    expect(ae({ id: 'magisch:bindung-des-stabes', level: 1 }, { id: 'magisch:volumenerweiterung-des-zauberstabes', level: 5 }, { id: 'magisch:hammer-volumenerweiterung', level: 2 })).toBe(-9);
    const swords = TRAITS.find(t => t.id === 'magisch:bindung-des-bannschwerts')!.options!.map(o => o.label);
    expect(swords.map(option => ae({ id: 'magisch:bindung-des-bannschwerts', level: 1, option }))).toEqual([-2, -4, -8]);
    expect(ae(...TRAITS.filter(t => t.id.includes('volumenerweiterung')).map(t => ({ id: t.id, level: 9 })))).toBe(-28); // nie unter 0
  });

  it('buys permanent AsP back for 2 AP each, at most what the artefact cost', () => {
    const base = energies('magisch:tradition-gildenmagier', 8, 8)[0]!;
    const buy = (t: Character['traits'][number]) => [getTraitCost(t), energies('magisch:tradition-gildenmagier', 8, 8, [t])[0]! - base];
    const staff = { id: 'magisch:bindung-des-stabes', level: 1 };
    expect([undefined, 1, 2, 9].map(boughtBack => buy({ ...staff, boughtBack }))).toEqual([[10, -2], [12, -1], [14, 0], [14, 0]]);
    const sword = { id: 'magisch:bindung-des-bannschwerts', level: 1, boughtBack: 8 };
    expect(['Dolche', 'Schwerter', 'Zweihandschwerter*'].map(option => buy({ ...sword, option }))).toEqual([[14, 0], [28, 0], [51, 0]]); // Preise laut Wiki
    expect(buy({ id: 'magisch:volumenerweiterung-des-zauberstabes', level: 3, boughtBack: 1 })).toEqual([15 + 2, -2]);
    expect(getTraitCost({ id: 'kampf:finte', level: 1, boughtBack: 5 })).toBe(getTraitCost({ id: 'kampf:finte', level: 1 }));

    const file = (boughtBack: unknown) => ({ ...store().character, traits: [{ ...staff, boughtBack }] });
    store().setSpecies('mensch');
    expect([undefined, 2, -1, 1.5, '2'].map(b => isValidCharacter(file(b)))).toEqual([true, true, false, false, false]);
  });

  it('keeps the AE of a profession that brings the bound artefact, its AsP are bought back', () => {
    const hero: Character = { ...store().character, professionId: 'belhankaner-magierin' };
    expect(getAllTraits(hero).some(t => t.id === 'magisch:bindung-des-stabes' && t.free)).toBe(true);
    expect(getDerivedValues(hero).AE).toBe(20 + hero.properties.KL);
    const withVolume = { ...hero, traits: [{ id: 'magisch:volumenerweiterung-des-zauberstabes', level: 3 }] };
    expect(getDerivedValues(withVolume).AE).toBe(20 + hero.properties.KL - 3);
  });

  it('starts at 20 for an elf without a tradition', () => {
    const c = store().character;
    expect(getDerivedValues({ ...c, professionId: '', traits: [], speciesChoice: { speciesId: 'elf', propertyChoices: {} } }).AE).toBe(20);
  });
});

describe('Merkmals- und Aspektkenntnis', () => {
  const props = { MU: 12, KL: 15, IN: 12, CH: 12, FF: 8, GE: 8, KO: 8, KK: 8 };
  const names = (f: (s: (typeof SPELLS)[number]) => boolean) => SPELLS.filter(f).map(s => s.name);
  const healing = names(s => s.kind === 'Zauber' && s.feature === 'Heilung');
  const influence = names(s => s.kind === 'Zauber' && s.feature === 'Einfluss');
  const mage = (patch: Partial<Character> = {}): Character => ({
    ...store().character, erfahrungsgradId: 'brillant', properties: props,
    traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: 'magisch:tradition-gildenmagier', level: 1 }],
    spells: Object.fromEntries([...healing.slice(0, 3), ...influence.slice(0, 3)].map(n => [n, 19])), ...patch,
  });
  const ID = 'magisch:merkmalskenntnis';
  const value = (c: Character, name: string) => getSpellEntries(c).find(e => e.name === name)!;

  it('keeps 14 as the limit and lifts it only for the chosen Merkmal', () => {
    const c = mage();
    expect([value(c, healing[0]).value, value(c, influence[0]).value]).toEqual([14, 14]);
    expect(canRaiseSpell(c, value(c, healing[0])).reason).toContain('Merkmalskenntnis (Heilung)');
    const k = mage({ traits: [...c.traits, { id: ID, level: 1, spec: 'Heilung' }] });
    expect([value(k, healing[0]).value, value(k, influence[0]).value]).toEqual([19, 14]);
    const erfahren = { ...k, erfahrungsgradId: 'erfahren' }; // die Grenze des Erfahrungsgrads bleibt
    expect(value(erfahren, healing[0]).value).toBe(10);
  });

  it('needs the Leiteigenschaft at 15 and three spells at 10', () => {
    expect(canAddTrait(mage(), ID).allowed).toBe(true);
    expect(canAddTrait(mage({ properties: { ...props, KL: 14 } }), ID).reason).toContain('Leiteigenschaft KL 15');
    expect(canAddTrait(mage({ spells: { [healing[0]]: 10, [healing[1]]: 10, [healing[2]]: 9 } }), ID).allowed).toBe(false);
  });

  it('costs 10, 20 and 40 AP in order and allows three', () => {
    const base = mage().traits;
    const known = (...specs: string[]) => mage({ traits: [...base, ...specs.map(spec => ({ id: ID, level: 1, spec }))] });
    const cost = (c: Character) => calculateAPBreakdown(c).specialAbilities - calculateAPBreakdown(mage()).specialAbilities;
    expect([known('Heilung'), known('Heilung', 'Einfluss'), known('Heilung', 'Einfluss', 'Objekt')].map(cost)).toEqual([10, 30, 70]);
    expect(canAddTrait(known('Heilung', 'Einfluss', 'Objekt'), ID).reason).toBe('Höchstens 3-mal wählbar');
    expect(canAddTrait(known('Heilung', 'Einfluss'), ID).allowed).toBe(false); // kein drittes Merkmal mit drei Zaubern
    store().loadCharacter(mage());
    store().addTrait(ID); store().addTrait(ID);
    expect(store().character.traits.slice(-2).map(t => t.spec)).toEqual(['Einfluss', 'Heilung']);
  });

  it('uses the aspects of the own church', () => {
    const c = mage({ spells: {}, traits: [{ id: 'vorteil:geweihter', level: 1 }, { id: 'karmal:tradition-boronkirche', level: 1 }, { id: 'karmal:aspektkenntnis', level: 1, spec: 'Tod' }] });
    expect(getKnowledgeThemes(c, 'karmal:aspektkenntnis').map(t => t.theme)).toEqual(['Allgemein', 'Tod', 'Traum']);
    const max = (spread: string) => getSpellMax(c, SPELLS.find(s => s.kind !== 'Segnung' && s.spread === spread)!);
    expect([max('Boron (Tod)'), max('Boron (Traum)'), max('Allgemein')]).toEqual([19, 14, 14]);
  });

  it('still loads files that saved the old Aspektkenntnis variants', () => {
    expect(isValidCharacter({ ...store().character, traits: [{ id: 'karmal:aspektkenntnis', level: 1, option: 'für die zweite' }] })).toBe(true);
  });
});

describe('Vorteile, Nachteile, Sonderfertigkeiten', () => {
  const base = (): Character => ({ ...store().character, traits: [] });

  it('prices levels, variants and Nachteile from the wiki data', () => {
    expect(getTraitCost({ id: 'kampf:finte', level: 2 })).toBe(15 + 20);
    expect(getTraitCost({ id: 'vorteil:hohe-lebenskraft', level: 3 })).toBe(18);
    expect(getTraitCost({ id: 'vorteil:begabung', level: 1, option: 'C-Fertigkeit' })).toBe(18);
    const c = { ...base(), traits: [{ id: 'vorteil:zauberer', level: 1 }, { id: 'nachteil:blutrausch', level: 1 }, { id: 'kampf:finte', level: 1 }] };
    const b = calculateAPBreakdown(c);
    expect([b.advantages, b.disadvantages, b.specialAbilities]).toEqual([25, 10, 15]);
    expect(b.total - calculateAPBreakdown(base()).total).toBe(25 - 10 + 15);
  });

  it('checks prerequisites, duplicates and the 80 AP caps', () => {
    const c = base();
    expect(canAddTrait({ ...c, properties: { ...c.properties, GE: 12 } }, 'kampf:finte')).toEqual({ allowed: false, reason: 'Voraussetzung fehlt: GE 13' });
    const strong = { ...c, properties: { ...c.properties, GE: 13 } };
    expect(canAddTrait(strong, 'kampf:finte').allowed).toBe(true);
    expect(getUnmetPrerequisites(strong, 'kampf:finte', 2)).toEqual(['GE 15']);
    expect(canAddTrait({ ...strong, traits: [{ id: 'kampf:finte', level: 1 }] }, 'kampf:finte').reason).toBe('Bereits gewählt');
    expect(canAddTrait({ ...c, traits: [{ id: 'nachteil:niedrige-lebenskraft', level: 1 }] }, 'vorteil:hohe-lebenskraft').reason).toMatch(/kein Niedrige Lebenskraft/);
    const rich = { ...c, traits: [{ id: 'vorteil:hohe-lebenskraft', level: 7 }, { id: 'vorteil:glueck', level: 1 }] }; // 42 + 30
    expect(canAddTrait(rich, 'vorteil:zauberer').reason).toBe('Mehr als 80 AP für Vorteile');
  });

  it('recommends by culture and profession', () => {
    const c = { ...base(), cultureId: 'andergaster', professionId: 'kriegerin' };
    expect(getTraitRecommendation(c, 'vorteil:zaeher-hund').recommended).toEqual(['Kultur', 'Profession']);
    expect(getTraitRecommendation(c, 'kampf:finte').recommended).toEqual(['Profession']);
    expect(getTraitRecommendation(c, 'vorteil:zauberer').unsuitable).toEqual(['Profession']);
  });

  it('validates imported traits and accepts files without them', () => {
    const c = base();
    expect(isValidCharacter({ ...c, traits: [{ id: 'kampf:finte', level: 3 }] })).toBe(true);
    expect(isValidCharacter({ ...c, traits: [{ id: 'kampf:finte', level: 4 }] })).toBe(false);
    expect(isValidCharacter({ ...c, traits: [{ id: 'gibt-es-nicht', level: 1 }] })).toBe(false);
    const { traits: _, ...old } = c;
    expect(isValidCharacter(old)).toBe(true);
  });
});

describe('Profession', () => {
  beforeEach(() => {
    store().resetCharacter();
    store().setSpecies('mensch');
    store().setCultura('andergaster');
  });

  it('raises and locks the property minimums and adds the package', () => {
    store().setProfession('kriegerin');
    const c = store().character;
    expect([c.properties.GE, c.properties.KO, c.properties.KK]).toEqual([13, 13, 13]);
    expect(canDecreaseProperty('KK', c)).toEqual({ allowed: false, reason: 'Mindestwert der Profession (13)' });
    expect(getTalentValues(c)['Kriegskunst']).toBe(7);
    expect(getTalentValues(c)['Holzbearbeitung']).toBe(2); // Kultur
    expect(getTalentValues(c)['Sagen & Legenden']).toBe(1 + 2); // Kultur + Profession
    const b = calculateAPBreakdown(c);
    expect(b.profession).toBe(216);
    expect(b.specialAbilities).toBe(0); // Paket-SF sind im AP-Wert enthalten
    expect(getAllTraits(c).some(t => t.id === 'kampf:finte' && t.free)).toBe(true);
    expect(canAddTrait(c, 'kampf:finte').reason).toBe('Bereits gewählt');
  });

  it('charges profession prerequisites separately', () => {
    store().setProfession('borongeweihter');
    const b = calculateAPBreakdown(store().character);
    expect([b.advantages, b.disadvantages, b.specialAbilities]).toEqual([25, 40, 130]);
  });

  it('matches profession traditions and spells to the wiki entries', () => {
    const hero = (professionId: string): Character => ({ ...store().character, professionId }); // ohne Spezies-/Kulturprüfung
    const tradition = (id: string) => getAllTraits(hero(id)).filter(t => t.id.includes(':tradition-')).map(t => [t.id, getTraitCost(t)]);
    const spells = (id: string) => Object.fromEntries(getSpellEntries(hero(id)).map(e => [e.name, e]));
    expect(tradition('katzenhexe')).toEqual([['magisch:tradition-hexen', 135]]);
    expect(Object.values(spells('katzenhexe')).filter(e => e.foreign)).toEqual([]);
    expect(spells('katzenhexe')['Odem Arcanum']).toMatchObject({ value: 4, kind: 'Zauber' }); // im Paket nur 'Odem'
    expect(tradition('tairachschamane')).toEqual([['karmal:tradition-tairachschamane', 135]]);
    expect(tradition('graumagier-kampfseminar-andergast')).toEqual([['magisch:tradition-gildenmagier', 155]]);
    expect(spells('graumagier-kampfseminar-andergast').Armatrutz.value).toBe(5); // stand hinter der Trickliste
    expect(getSpellsTitle(hero('zsahh-priesterin'))).toBe('Liturgien & Zeremonien');
    const lost = PROFESSIONS.flatMap(p => (p.spellChoices ?? []).filter(c => c.options.length === 0).map(() => p.id));
    expect(lost).toEqual([]);
    const unknown = PROFESSIONS.flatMap(p => (p.spellChoices ?? []).flatMap(c => c.options.filter(o => !SPELL_BY_NAME.has(o.name)).map(o => `${p.id}: ${o.name}`)));
    expect(unknown).toEqual([]);
  });

  it('names the bound artefact instead of Bindung (Dämonen)', () => {
    const bindings = (id: string) => PROFESSIONS.find(p => p.id === id)!.packageTraits!.filter(t => t.id.includes(':bindung-')).map(t => [t.id, t.spec ?? t.option]).sort();
    expect(bindings('adoru-magier-dorukha-goetterblut')).toEqual([['magisch:bindung-des-stabes', 'Adoru-Zepter']]);
    expect(bindings('weissmagier-der-schule-des-magischen-wissens-zu-methumis')).toEqual([['magisch:bindung-des-stabes', undefined]]);
    for (const id of ['rashduler-daemonologe', 'schwarzmagier-nach-shanada-von-ben-oni', 'schwarzmagierin-der-dunklen-halle-der-geister-zu-brabak'])
      expect(bindings(id)).toEqual([['magisch:bindung-des-bannschwerts', 'Dolche'], ['magisch:bindung-des-stabes', undefined]]);
  });

  it('finds the Zauberstil although the profession page spells it differently', () => {
    const traits = (id: string) => PROFESSIONS.find(p => p.id === id)!.packageTraits!.map(t => t.id);
    expect(traits('rashduler-daemonologe')).toContain('magisch:scholar-der-rashduler-daemonologen');
    expect(traits('schwarzmagierin-der-dunklen-halle-der-geister-zu-brabak')).toContain('magisch:scholar-der-dunklen-halle-der-geister-zu-brabak');
    expect(traits('gildenlose-magierin-nach-halib-abu-l-ketab')).toContain('magisch:scholar-des-halib-abu-l-ketab');
    expect(traits('belhankaner-magierin')).toContain('magisch:scholar-der-akademie-der-geistreisen-zu-belhanka');
    expect(traits('weissmagier-der-schule-des-magischen-wissens-zu-methumis')).toContain('magisch:scholar-der-akademie-des-magischen-wissens-zu-methumis');
  });

  it('gives the Rhodensteinerin the Tradition (Rondrakirche), charged once', () => {
    const hero: Character = { ...store().character, professionId: 'rhodensteinerin', traits: [] };
    const tradition = { id: 'karmal:tradition-rondrakirche', level: 1 };
    const paid = (c: Character) => getAllTraits(c).filter(t => t.id === tradition.id).map(t => getTraitCost(t));
    expect(paid(hero)).toEqual([150]);
    expect(getSpellEntries(hero).filter(e => e.foreign)).toEqual([]);
    expect(canLearnSpell(hero, SPELL_BY_NAME.get('Ehrenhaftigkeit')!).reason ?? '').not.toMatch(/Tradition/);
    store().loadCharacter({ ...hero, traits: [tradition, { id: 'vorteil:mystiker', level: 1 }] }); // früher von Hand gewählt
    expect(paid(store().character)).toEqual([150]);
  });

  it('ignores own picks while the profession brings them, and gives them back afterwards', () => {
    const geweihter = { id: 'vorteil:geweihter', level: 1 };
    const tradition = { id: 'karmal:tradition-rondrakirche', level: 1 };
    const ap = (c: Character) => calculateAPBreakdown(c);
    const base: Character = { ...store().character, professionId: '', traits: [] };
    const picked = { ...base, traits: [geweihter, tradition] };
    const priest = { ...base, professionId: 'rondrageweihter' };
    expect(ap({ ...picked, professionId: 'rondrageweihter' }).total).toBe(ap(priest).total);
    store().loadCharacter({ ...picked, professionId: 'rondrageweihter' });
    expect(store().character.traits).toEqual([geweihter, tradition]); // bleibt gespeichert
    expect(getAllTraits({ ...store().character, professionId: '' })).toEqual([geweihter, tradition]);
  });

  it('charges only the difference for a higher level than the profession brings', () => {
    const id = 'kampf:belastungsgewoehnung';
    const costs = TRAITS.find(t => t.id === id)!.costs!;
    const base: Character = { ...store().character, professionId: 'rhodensteinerin', traits: [] }; // Stufe I im Paket
    const extra = (level: number) => calculateAPBreakdown({ ...base, traits: [{ id, level }] }).total - calculateAPBreakdown(base).total;
    expect([extra(1), extra(2)]).toEqual([0, costs[1]]);
    expect(getTraitCost({ id, level: 2 })).toBe(costs[0] + costs[1]); // ohne Profession der volle Preis
  });

  it('charges the price of the Tradition-SF where the profession page names another one', () => {
    const differing = PROFESSIONS.flatMap(p => (p.requiredTraits ?? []).filter(t => t.id.includes(':tradition-')).flatMap(t => {
      const wiki = p.prerequisites.match(/Tradition \([^)]*\)\s*\((\d+) AP\)/);
      const cost = getTraitCost(t);
      return wiki && Number(wiki[1]) !== cost ? [[p.id, Number(wiki[1]), cost]] : [];
    }));
    // Entschieden: es gilt die SF. Neue Abweichungen nach einem Wiki-Lauf erst prüfen, dann hier eintragen
    expect(differing).toEqual([['levthanpriester', 125, 100]]);
  });

  it('shows spells only for Zauberer or Geweihter', () => {
    store().setProfession('kriegerin');
    const c = store().character;
    expect(getSpellsTitle(c)).toBe('');
    expect(getSpellsTitle({ ...c, traits: [{ id: 'vorteil:zauberer', level: 1 }] })).toBe('Zauber & Rituale');
    expect(getSpellsTitle({ ...c, traits: [{ id: 'vorteil:blutzauberer', level: 1 }] })).toBe('');
    const elf = { ...c, professionId: '', speciesChoice: { speciesId: 'elf', propertyChoices: {} } };
    expect(getSpellsTitle(elf)).toBe('Zauber & Rituale');
    expect(getSpellsTitle({ ...elf, traits: [{ id: 'vorteil:geweihter', level: 1 }] })).toBe('Magie & Götterwirken');
    store().setProfession('borongeweihter');
    expect(getSpellsTitle(store().character)).toBe('Liturgien & Zeremonien');
    store().setProfession('belhankaner-magierin');
    expect(getSpellsTitle(store().character)).toBe('Zauber & Rituale');
  });

  it('applies combat technique choices and variants', () => {
    store().setProfession('kriegerin');
    store().setProfessionChoice('kt:0', ['Schwerter', 'Hiebwaffen']); // nur eine erlaubt
    const kt = Object.fromEntries(getCombatTechniqueValues(store().character).map(v => [v.name, v]));
    expect([kt.Schwerter.value, kt.Hiebwaffen.value, kt.Raufen.value, kt.Dolche.value]).toEqual([12, 6, 10, 6]);
    expect([kt.Schwerter.at, kt.Schwerter.pa]).toEqual([12, 6 + 1]); // MU 8, GE/KK 13
    expect(kt.Armbrüste.pa).toBeNull();

    store().setProfession('streuner');
    store().setProfessionVariant('dieb-in');
    const pkg = getProfessionPackage(store().character)!;
    expect([pkg.apCost, pkg.talents['Taschendiebstahl']]).toEqual([221, 7]);
  });

  it('pays languages and scripts from the package budget first', () => {
    store().setProfession('kriegerin'); // Sprachen und Schriften für insgesamt 10 AP
    store().setLanguage('Garethi', 3); // Muttersprache der Andergaster: frei
    store().setLanguage('Bosparano', 3);
    store().toggleScript('Kusliker Zeichen');
    expect(getLanguageAP(store().character)).toEqual({ languages: 6, scripts: 2, budget: 10, charged: 0 });
    store().setLanguage('Tulamidya', 3);
    expect(getLanguageAP(store().character).charged).toBe(4);
    expect(calculateAPBreakdown(store().character).languages).toBe(4);
  });

  it('drops unknown professions from older files instead of rejecting them', () => {
    const old = { ...store().character, professionId: 'geweihter_boron', professionVariant: 'x' };
    expect(isValidCharacter(old)).toBe(true);
    store().loadCharacter(old);
    expect([store().character.professionId, store().character.professionVariant]).toEqual(['', '']);
  });

  it('reads the usual professions of a culture from the wiki text', () => {
    const usage = (culture: string, ids: string[]) => ids.map(id => getUsualProfessions(culture).get(id));
    // „alle außer Gladiator und Stammeskrieger“, Hexe, Gildenmagier, „alle Geweihte alveranischer Gottheiten“ (die Zwölfgötter)
    expect(usage('andergaster', ['baeuerin', 'ritter', 'gladiatorin', 'stammeskriegerin', 'katzenhexe', 'nekromantin-erfahren-kompetent-meisterlich', 'borongeweihter', 'rahjageweihte', 'schelmin', 'korgeweihter', 'angroschpriester', 'namenloser-geweihter']))
      .toEqual(['üblich', 'üblich', undefined, undefined, 'üblich', 'üblich', 'üblich', 'üblich', undefined, undefined, undefined, undefined]);
    // „Halbgötter (außer Levthan und Swafnir)“, „Halbgötter (selten)“
    expect(usage('mittelreicher', ['gladiatorin', 'stammeskriegerin', 'korgeweihter', 'levthanpriester', 'swafnirgeweihte'])).toEqual(['üblich', undefined, 'üblich', undefined, undefined]);
    expect(usage('maraskaner', ['korgeweihter', 'golgaritin', 'noionit', 'borongeweihter', 'rur-und-gror-priesterin'])).toEqual(['selten', 'selten', 'selten', 'üblich', 'üblich']);
    // „Ordensprofessionen“: die 29 auf https://dsa.ulisses-regelwiki.de/professionen/weltliche/ordensleute.html
    expect(getUsualProfessionTerms('andergaster').flatMap(g => g.terms).find(t => t.name === 'Ordensprofessionen')!.ids).toHaveLength(29);
    expect(usage('aranier', ['ritter', 'nekromantin-erfahren-kompetent-meisterlich', 'katzenhexe'])).toEqual([undefined, 'üblich', 'üblich']);
    expect(usage('zahori', ['hazaqi', 'majuna', 'bardin', 'ritter'])).toEqual(['üblich', undefined, 'üblich', undefined]);
    expect(usage('orkland', ['baeuerin', 'jaeger', 'seefahrerin', 'tairachschamane'])).toEqual(Array(4).fill('üblich'));
    expect(getUsualProfessions('gibt-es-nicht').size).toBe(0);
    expect(usage('auelfen', ['wildnislaeuferin', 'zauberweber', 'ritter'])).toEqual(['üblich', 'üblich', undefined]); // Einzahl „Übliche Profession“
    expect(usage('nuanaae_lie', ['jaeger', 'nuan-nivesisches-wolfskind', 'ritter'])).toEqual(['üblich', 'üblich', undefined]); // eigene Felder je Art
    const empty = Object.entries(CULTURE_DETAILS).filter(([id, c]) => c.details.some(d => d.label.startsWith('Übliche Prof')) && getUsualProfessions(id).size === 0);
    expect(empty.map(([id]) => id)).toEqual([]);
    // jeder Begriff findet eine Profession
    const lost = Object.keys(CULTURE_DETAILS).flatMap(id => getUsualProfessionTerms(id).flatMap(g => g.terms.filter(t => t.ids.length === 0).map(t => t.name)));
    expect([...new Set(lost)]).toEqual([]);
    expect(usage('erzzwerge', ['gladiatorin', 'diener-der-erdmutter', 'angroschpriester'])).toEqual([undefined, 'üblich', 'üblich']); // Mehrzahl „Gladiatoren“, „Geoden“
  });

  it('only offers professions the species and culture allow', () => {
    store().setProfession('kristallomant'); // nur Achaz der Achaz-Rha
    expect(store().character.professionId).toBe('');
  });
});

describe('Einträge mit Auswahl', () => {
  const hero = (traits: Character['traits'], more: Partial<Character> = {}): Character => ({ ...store().character, traits, ...more });
  const ap = (c: Character) => c.traits.map(t => getTraitCost(t, getAllTraits(c)));
  const weak = (option: string, spec?: string) => ({ id: 'nachteil:persoenlichkeitsschwaeche', level: 1, option, spec });

  it('leaves only Blutpfand without a price in the wiki', () => {
    expect(TRAITS.filter(t => !t.costs && !t.options && !t.apRange).map(t => t.name)).toEqual(['Blutpfand']);
  });

  it('refunds Vorurteile once and Weltfremd for two areas', () => {
    const c = hero([weak('Vorurteile', 'Elfen'), weak('Vorurteile', 'Zwerge'), weak('Weltfremd', 'Geld'), weak('Weltfremd', 'Adel'), weak('Weltfremd', 'Religion')]);
    expect(ap(c)).toEqual([5, 0, 10, 10, 0]);
    expect(getCapAP(c, 'nachteil')).toBe(25);
  });

  it('allows two different weaknesses, each once unless it has categories', () => {
    const problems = getTraitOptionProblems(hero([weak('Vorurteile', 'Elfen'), weak('Arroganz')]), 'nachteil:persoenlichkeitsschwaeche');
    expect([problems.get('Arroganz'), problems.get('Neid'), problems.get('Vorurteile')]).toEqual(['Bereits gewählt', 'Höchstens 2 verschiedene', undefined]);
    store().addTrait('nachteil:schlechte-eigenschaft');
    store().updateTrait(0, { option: 'Geiz' });
    expect(getTraitOptionProblems(store().character, 'nachteil:schlechte-eigenschaft').get('Verschwendungssucht')).toBe('Nicht zusammen mit Geiz');
    store().addTrait('nachteil:schlechte-eigenschaft');
    expect(store().character.traits.map(t => t.option)).toEqual(['Geiz', 'Aberglaube']);
    expect(canAddTrait(store().character, 'nachteil:schlechte-eigenschaft').allowed).toBe(false);
  });

  it('keeps AP typed by hand in older saves until an option is picked', () => {
    const old = { id: 'nachteil:persoenlichkeitsschwaeche', level: 1, ap: 8, spec: 'Unheimlich!' };
    expect(isValidCharacter(hero([old]))).toBe(true);
    expect(ap(hero([old, { ...old, ap: undefined }, { ...old, option: 'Neid' }, { ...old, option: 'Andere' }]))).toEqual([8, 0, 5, 8]);
    expect(ap(hero([{ id: 'nachteil:boeser-namensvetter', level: 1 }, { id: 'nachteil:boeser-namensvetter', level: 1, ap: 50 }]))).toEqual([10, 20]);
  });

  it('prices a skill specialisation by factor and count, from FW 6, 12, 18', () => {
    const id = 'allgemein:fertigkeitsspezialisierung-talente';
    const spec = { id, level: 1, option: 'Klettern' };
    const c = hero([spec, { ...spec }, { ...spec, option: 'Singen' }], { erfahrungsgradId: 'legendär', talents: { Klettern: 12, Singen: 6 } });
    expect(ap(c)).toEqual([2, 4, 1]);
    const problems = getTraitOptionProblems(c, id);
    expect([problems.get('Klettern'), problems.get('Singen'), problems.get('Tanzen')]).toEqual(['FW 18 nötig', 'FW 12 nötig', 'FW 6 nötig']);
    expect(getTraitOptionProblems(c, id, 1).get('Klettern')).toBeUndefined();
    // Profession nennt das Talent in `spec`: verlangte kosten AP und zählen als erste
    expect(getTraitCost({ id, level: 1, spec: 'Klettern', source: 'profession' })).toBe(2);
    expect(getTraitCost(spec, [{ id, level: 1, spec: 'Klettern', free: true }, spec])).toBe(4);
  });

  it('prices Biss per level, Drachenblut by calling and Recherchegespür per subject', () => {
    expect(ap(hero([{ id: 'vorteil:biss', level: 3, option: 'riesig' }]))).toEqual([27]);
    store().addTrait('vorteil:drachenblut-purpurwurm');
    expect(store().character.traits[0].option).toBe('kein Zauberer');
    expect(getTraitOptionProblems(hero([{ id: 'vorteil:zauberer', level: 1 }]), 'vorteil:drachenblut-purpurwurm').get('kein Zauberer')).toBe('Nur ohne Vorteil Zauberer');
    const research = getTraitOptionProblems(hero([{ id: 'karmal:recherchegespuer', level: 1, option: 'Hauptfach: Magiekunde' }]), 'karmal:recherchegespuer');
    expect([research.get('Hauptfach: Rechnen'), research.get('Nebenfach: Magiekunde'), research.get('Nebenfach: Rechnen')]).toEqual(['Hauptfach bereits gewählt', 'Nicht zusammen mit Hauptfach: Magiekunde', undefined]);
  });

  it('prices items by complexity, poisons without a fixed level by QS 6', () => {
    const cost = (id: string, label: string) => TRAITS.find(t => t.id === id)!.options!.find(o => o.label === label)?.cost;
    const secret = 'allgemein:berufsgeheimnisse-geheimwissen';
    expect(['Florett', 'Fernrohr, groß', 'Fernrohr, klein', 'Tarnelixier (Harmlose Gestalt)', 'Tulmadron-Abbau', 'Belmartfieber', 'Panzerarm'].map(l => cost(secret, l))).toEqual([3, 5, 3, 3, expect.any(Number), 1, undefined]);
    expect(['Fliegenpilz', 'Angstgift', 'Serpentialisgift'].map(l => cost('vorteil:immunitaet-gegen-gift', l))).toEqual([expect.any(Number), 3, 3]);
    expect(['Krätze', 'Schamlausbefall'].map(l => cost('vorteil:immunitaet-gegen-krankheit', l))).toEqual([2, 1]);
  });

  it('checks talents, SF and other secrets a Berufsgeheimnis needs', () => {
    const id = 'allgemein:berufsgeheimnisse-geheimwissen';
    const problem = (label: string, c: Character) => getTraitOptionProblems(c, id).get(label);
    expect(problem('Florett', hero([]))).toBe('Voraussetzung fehlt: Waffenbau');
    expect(problem('Florett', hero([{ id: 'allgemein:waffenbau', level: 1 }]))).toBeUndefined();
    expect(problem('Dachsschlitten', hero([], { talents: { Fahrzeuge: 7 } }))).toBe('Voraussetzung fehlt: Fahrzeuge 8');
    expect(problem('Dachsschlitten', hero([], { talents: { Fahrzeuge: 8 } }))).toBeUndefined();
    const porcelain = hero([], { talents: { Alchimie: 12 }, erfahrungsgradId: 'legendär' });
    expect(problem('Unauer Porzellan', porcelain)).toBe('Voraussetzung fehlt: Berufsgeheimnis Porzellan');
    expect(problem('Unauer Porzellan', { ...porcelain, traits: [{ id, level: 1, option: 'Porzellan' }] })).toBeUndefined();
  });

  it('offers only options that fit the 80 AP cap', () => {
    const c = hero([{ id: 'vorteil:hass-auf', level: 1, option: 'Häufig (15 AP)' }, ...Array(6).fill({ id: 'vorteil:hass-auf', level: 1, option: 'Gelegentlich (10 AP)' })]);
    expect(getCapAP(c, 'vorteil')).toBe(75);
    expect([...getTraitOptionProblems(c, 'vorteil:hass-auf').keys()]).toEqual(['Häufig (15 AP)', 'Gelegentlich (10 AP)']);
    store().loadCharacter(c);
    store().addTrait('vorteil:hass-auf');
    expect(store().character.traits.slice(-1)[0].option).toBe('Selten (5 AP)');
  });
});

describe('Professionspakete: früher nur als Text', () => {
  const hero = (professionId: string, professionVariant = '', more: Partial<Character> = {}): Character => ({ ...store().character, erfahrungsgradId: 'erfahren', professionId, professionVariant, ...more });
  const pkg = (id: string, variant = '', more: Partial<Character> = {}) => getProfessionPackage(hero(id, variant, more))!;

  it('includes talents and combat techniques the wiki misspells', () => {
    expect(pkg('apothekarius').talents['Heilkunde Krankheiten']).toBe(7);
    expect(pkg('adlige').talents['Brett- & Glücksspiel']).toBe(3);
    expect(pkg('amazone').talents.Reiten).toBe(8);
    expect(pkg('gildenlose-magierin-nach-rafim-bey').talents).toMatchObject({ Betören: 3, Etikette: 4 });
    expect(pkg('hirte').combatTechniques.Schleudern).toBe(10);
    expect(pkg('heilerin', 'medicus-a').talents['Heilkunde Krankheiten']).toBe(8);
    expect(pkg('echsenreiter', 'flugechsenreiter').talents).toMatchObject({ Fliegen: 8, Reiten: 0 });
  });

  it('offers combat technique choices written as „A oder B“ or as a list', () => {
    expect(pkg('ardarit', '', { professionChoices: { 'kt:0': ['Fechtwaffen'] } }).combatTechniques.Fechtwaffen).toBe(12);
    expect(pkg('jaeger', 'kopfgeldjaeger-in', { professionChoices: { 'kt:0': ['Schwerter'] } }).combatTechniques.Schwerter).toBe(12);
    expect(pkg('gladiatorin', 'grubenkaempfer-in', { professionChoices: { 'kt:0': ['Schwerter'] } }).combatTechniques.Schwerter).toBeUndefined();
  });

  it('charges ordained variants for Geweihter and Tradition and gives them their liturgies', () => {
    const c = hero('ardarit', 'rondrageweihter-ardarit');
    const given = getAllTraits(c).filter(t => ['vorteil:geweihter', 'karmal:tradition-rondrakirche'].includes(t.id));
    expect(given.map(t => getTraitCost(t) > 0)).toEqual([true, true]);
    const spells = getSpellEntries(c);
    expect(spells.find(s => s.name === 'Opfergang')?.value).toBe(6);
    expect(spells.filter(s => s.kind === 'Segnung')).toHaveLength(12);
  });

  it('replaces spells in variants', () => {
    expect(pkg('adoru-magier-dorukha-goetterblut', 'humus').spells.map(s => s.name).sort()).toEqual(['Dornenwand', 'Eichenleib', 'Humofaxius', 'Humosphaero', 'Manifesto', 'Pflanzenform', 'Weisheit der Bäume']);
    expect(pkg('adoru-magier-dorukha-goetterblut', 'humus').spellChoices.map(c => c.options[0].name)).toEqual(['Feuerspiel']); // nur der Zaubertrick, nicht Erz/Feuer
    const names = pkg('zauberweber-der-shakagra', 'elementarist').spells.map(s => s.name);
    expect([names.includes('Sturmlied'), names.includes('Sklavenlied'), names.includes('Analys Arkanstruktur')]).toEqual([true, false, false]);
  });

  it('gives elf songs and limits elven professions to elves', () => {
    expect(pkg('bewahrerin').spells.find(s => s.name === 'Freundschaftslied')?.value).toBe(4);
    store().setSpecies('mensch');
    expect(canSelectProfession(store().character, 'bewahrerin').allowed).toBe(false);
  });

  it('applies minimum properties, language budget and culture of a variant', () => {
    store().setErfahrungsgrad('erfahren');
    store().setSpecies('mensch');
    store().setCultura('andergaster');
    store().setProfession('sklavin');
    store().setProfessionVariant('minensklave-in');
    expect(store().character.properties.KK).toBeGreaterThanOrEqual(13);
    expect(pkg('kuensterlin', 'musicus-a').languageAP?.ap).toBe(20);
    store().setProfession('bardin');
    store().setProfessionVariant('skalde-in');
    expect(store().character.professionVariant).toBe('');
    store().setCultura('thorwaler');
    store().setProfession('bardin');
    store().setProfessionVariant('skalde-in');
    expect(store().character.professionVariant).toBe('skalde-in');
  });

  it('pays craft talents from the package budget first', () => {
    const talents = (Holzbearbeitung: number) => hero('runenschoepfer-runahoefundur', '', { talents: { Holzbearbeitung } });
    const ap = (c: Character) => calculateAPBreakdown(c).talents;
    const start = pkg('runenschoepfer-runahoefundur').talents.Holzbearbeitung ?? 0;
    expect(getTalentCredit(talents(0))).toMatchObject({ budget: 24, spent: 0 });
    expect(ap(talents(1))).toBe(0);
    expect(ap(talents(10 - start))).toBe(2 * 2); // bis FW 8 aus dem Budget, 9 und 10 kosten je 2 AP
  });

  it('lets the Entdecker pick the specialised talent', () => {
    const c = hero('entdecker', '', { professionChoices: { spec: ['Geographie'] } });
    expect(getAllTraits(c).find(t => t.spec === 'Geographie')?.free).toBe(true);
  });

  it('treats SF the wiki lists in the wrong field as part of the package', () => {
    const c = hero('drachenjaeger');
    expect(getAllTraits(c).map(t => t.free)).toEqual([true, true, true]);
    expect(pkg('drachenjaeger').languageAP?.ap).toBe(8);
    expect(pkg('neersander-krieger').traits.some(t => t.id === 'kampf:belastungsgewoehnung' && t.free)).toBe(true); // nur in den Voraussetzungen genannt
    expect(getAllTraits(hero('fleischer')).filter(t => t.spec === 'Lebensmittelbearbeitung')).toHaveLength(1);
  });

  it('swaps a specialisation instead of adding one', () => {
    expect(getAllTraits(hero('haendler', 'geldwechsler-in')).map(t => t.spec)).toEqual(['Rechnen']);
  });

  it('uses the prices of the rebuilt wiki together with what they now include', () => {
    expect(pkg('fleischer').apCost).toBe(234);
    expect(pkg('landwehrsoldat').apCost).toBe(243);
    const has = (p: ReturnType<typeof pkg>, id: string) => p.traits.some(t => t.id === id && t.free);
    expect([pkg('klippag-schwertgeselle').apCost, has(pkg('klippag-schwertgeselle'), 'kampf:klippag-stil')]).toEqual([376, true]);
    expect([pkg('amazone').apCost, has(pkg('amazone'), 'kampf:berittener-kampf')]).toEqual([290, true]);
    const lord = pkg('herr-der-erde-luftherr', 'feuerherr'); // die Varianten hatten keine eigenen Zauber
    expect([lord.apCost, lord.spells.some(s => s.name === 'Ignifaxius'), lord.spells.some(s => s.name === 'Orcanofaxius')]).toEqual([349, true, false]);
    expect(pkg('viehtreiber-2').profession.name).toBe('Walfänger');
  });
});

describe('Pakete aus dem umgebauten Wiki', () => {
  const hero = (professionId: string, professionVariant = '', extra: Partial<Character> = {}): Character => ({ ...store().character, professionId, professionVariant, ...extra });
  const pkg = (id: string, variant = '', extra: Partial<Character> = {}) => getProfessionPackage(hero(id, variant, extra))!;

  // Steigerungskosten eines Werts: Faktor je Punkt, ab 13 ein Vielfaches
  const FACTOR = { A: 1, B: 2, C: 3, D: 4 };
  const steps = (sf: 'A' | 'B' | 'C' | 'D', from: number, to: number) => Array.from({ length: Math.max(0, to - from) }, (_, i) => FACTOR[sf] * Math.max(1, from + i + 1 - 11)).reduce((a, b) => a + b, 0);
  const ktCost = (name: string, value: number) => steps(COMBAT_TECHNIQUES.find(k => k.name === name)!.sf, 6, value);
  const spellCost = (name: string, value?: number | null) => {
    const s = SPELL_BY_NAME.get(name);
    return s?.sf && value != null ? FACTOR[s.sf] + steps(s.sf, 0, value) : 1; // Zaubertricks und Segnungen 1 AP
  };
  const packageValue = (p: typeof PROFESSIONS[number], v?: NonNullable<typeof p.variants>[number]) => {
    const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
    const spells = { ...Object.fromEntries((p.spells ?? []).filter(s => !v?.removeSpells?.includes(s.name)).map(s => [s.name, s.value])), ...v?.spells };
    const traits = getPackageTraits(p, v);
    return sum(Object.entries({ ...p.talents, ...v?.talents }).map(([n, x]) => steps(TALENTS.find(t => t.name === n)!.sf, 0, x)))
      + sum(Object.entries({ ...p.combatTechniques, ...v?.combatTechniques }).map(([n, x]) => ktCost(n, x)))
      + sum((v?.combatChoices ?? p.combatChoices ?? []).map(c => c.count * Math.min(...c.options.map(n => ktCost(n, c.value ?? 6)))))
      + sum(Object.entries(spells).map(([n, x]) => spellCost(n, x)))
      + sum((v?.spellChoices ?? p.spellChoices ?? []).map(c => c.count * Math.min(...c.options.map(o => spellCost(o.name, c.value)))))
      + sum(traits.map(t => getTraitCost({ ...t, source: 'profession' }) + 2 * getPermanentAsp({ ...t, source: 'profession' }))) // samt Rückkauf der permanenten AsP
      + sum([(v?.languageAP ?? p.languageAP)?.ap ?? 0, p.curseAP ?? 0, (v?.talentBudget === null ? 0 : p.talentBudget?.ap) ?? 0, p.combatBudget?.ap ?? 0, p.specChoice ? 2 : 0, p.traitChoice ? Math.min(...p.traitChoice.map(t => getTraitCost({ ...t, source: 'profession' }))) : 0, v ? 0 : sum(Object.values(p.spellCredit ?? {}))])
      + sum([...(p.notes ?? []).filter(n => !v?.removeNotes?.includes(n)), ...(v?.notes ?? [])].map(n => +(n.match(/^(?!Vorteil |Nachteil |Sonderfertigkeit ).*\((\d+) AP\)$/)?.[1] ?? 0))); // SF, die es in den Daten noch nicht gibt
  };

  it('charges for every package what its parts cost', () => {
    const wrong = PROFESSIONS.flatMap(p => [undefined, ...(p.variants ?? [])].map(v => ({ id: v ? `${p.id} / ${v.id}` : p.id, ap: (v ?? p).apCost, value: packageValue(p, v) }))).filter(x => x.ap !== x.value);
    expect(wrong).toEqual([]);
  });

  it('asks for two different combat techniques where the wiki names two values', () => {
    expect(pkg('soldatin').combatChoices.map(c => c.value)).toEqual([12, 10]);
    const c = pkg('soldatin', '', { professionChoices: { 'kt:0': ['Schwerter'], 'kt:1': ['Schwerter'] } });
    expect(c.combatChoices[1].options).not.toContain('Schwerter');
    const both = pkg('soldatin', '', { professionChoices: { 'kt:0': ['Schwerter'], 'kt:1': ['Stangenwaffen'] } });
    expect(both.combatTechniques).toMatchObject({ Schwerter: 12, Stangenwaffen: 10 });
    expect(pkg('soldatin', 'bogenschuetze-in').combatChoices.map(c => c.value)).toEqual([10]);
  });

  it('carries the SF, recipes and liturgies that packages used to name only as text', () => {
    const traits = (id: string, variant = '') => pkg(id, variant).traits.filter(t => t.free).map(t => [t.id, t.option].filter(Boolean).join(' '));
    expect(traits('artefaktmagier-brillant')).toEqual(expect.arrayContaining(['magisch:matrixgeber', 'magisch:artefaktthese-der-effizienz A']));
    expect(traits('artefaktmagier-brillant', 'effizienzthese-c').filter(t => t.startsWith('magisch:artefaktthese'))).toEqual(['magisch:artefaktthese-der-effizienz C']);
    const secret = (name: string) => `allgemein:berufsgeheimnisse-geheimwissen ${name}`;
    expect(traits('intuitiver-alchimist-brillant')).toEqual(expect.arrayContaining(['magisch:alchimie-ohne-ruecksicht-auf-verluste', 'allgemein:meister-der-elixiere', ...['Rachenputzer', 'Seifenblasen-Packesel', 'Antidot', 'Hylailer Feuer', 'Feuerwerk'].map(secret)]));
    expect(traits('intuitiver-zauberschmied-brillant')).toEqual(expect.arrayContaining(['magisch:einmalartefakt', 'magisch:vielfachartefakt', 'magisch:magischer-meisterschmied', 'magisch:zaubertrick-artefakt', 'magisch:ungesehene-zeichen']));
    store().setErfahrungsgrad('meisterlich');
    expect(pkg('homunculusalchimist-salamandrischer-homunculus').traits.map(t => t.option ?? t.id)).toEqual(expect.arrayContaining(['Salamandrischer Homunculus', 'magisch:zauberbindung']));
    const rahja = { ...store().character, professionId: 'rahjasutra-meister', professionVariant: 'rahjageweihte-r-rahjasutra-meister-in' };
    expect(getSpellEntries(rahja).find(e => e.name === 'Hand der Lust')).toMatchObject({ value: 5, kind: 'Liturgie' });
    expect(pkg('baburiner-kriegerin').traits.find(t => t.id === 'allgemein:befehl-sichelangriff')).toMatchObject({ level: 1 }); // verlangt, kostet extra
    // Was Text bleibt: Zaubererweiterungen kennt die App nicht
    const left = PROFESSIONS.flatMap(p => [p, ...(p.variants ?? [])].flatMap(o => (o.notes ?? []).filter(n => /^(?!Vorteil |.*Nachteil |Tradition ).*AP\)$/.test(n))));
    expect([...new Set(left)]).toEqual(['Animatio: Schlauer Gegenstand (4 AP)', 'Stein Wandle: Längere Wirkungsdauer I (3 AP)', 'Stein Wandle: Längere Wirkungsdauer II (6 AP)']);
  });

  it('writes requirements as readable text, whatever the page layout', () => {
    const text = (id: string) => PROFESSIONS.find(p => p.id === id)!.prerequisites;
    expect(text('scharlatan')).toBe('Vorteil Zauberer (25 AP), Sonderfertigkeit Tradition (Scharlatane) (125 AP)');
    expect(text('priesterin-der-vier-ojomyaa')).toContain('Nachteil Prinzipientreue II (Kult der Vier) (–20 AP), Nachteil Verpflichtungen II (Tempel) (–20 AP)');
    expect(PROFESSIONS.filter(p => /^Voraussetzung/.test(p.prerequisites)).map(p => p.id)).toEqual([]);
  });

  it('takes the requirements a profession page names', () => {
    expect(pkg('ritter').traits.find(t => t.id === 'vorteil:adel')).toMatchObject({ level: 1 });
    expect(PROFESSIONS.find(p => p.id === 'garether-kriegerin')!.minProperties).toMatchObject({ MU: 13 }); // für Lanzenangriff
    expect(PROFESSIONS.find(p => p.id === 'thorwalsche-godi')!.cultureConstraint).toEqual(['thorwaler']);
  });

  it('lets the Haremswächter pick Finte I or Wuchtschlag I, each with its own minimum', () => {
    const at = (erfahrungsgradId: string) => canSelectProfession({ ...store().character, erfahrungsgradId }, 'haremswaechter').reason;
    store().setSpecies('mensch');
    store().setCultura('novadis');
    store().setProfession('haremswaechter');
    const given = () => getAllTraits(store().character).filter(t => ['kampf:finte', 'kampf:wuchtschlag'].includes(t.id));
    const { GE, KK } = store().character.properties;
    expect([given(), Math.max(GE, KK) < 13]).toEqual([[], true]);
    store().setProfessionChoice('trait', ['Wuchtschlag I']);
    expect(given()).toEqual([{ id: 'kampf:wuchtschlag', level: 1, source: 'profession', free: true }]);
    expect(store().character.properties).toMatchObject({ GE, KK: 13 });
    expect(canDecreaseProperty('KK', store().character).allowed).toBe(false);
    store().setProfessionChoice('trait', ['Finte I']);
    expect([given().map(t => t.id), store().character.properties.GE, canDecreaseProperty('KK', store().character).allowed]).toEqual([['kampf:finte'], 13, true]);
    expect([at('erfahren'), at('unerfahren')]).toEqual([undefined, expect.stringContaining('Mindestwert')]);
  });

  it('lets Firun- and Ifirngeweihte pick their Geländekunde', () => {
    const names = (id: string) => pkg(id).traitChoice.map(o => o.name);
    expect(names('ifirngeweihte')).toEqual(['Eis- und Schneekundig', 'Gebirgskundig', 'Steppenkundig', 'Waldkundig']);
    expect(names('firungeweihter')).toEqual(['Eis- und Schneekundig', 'Gebirgskundig', 'Steppenkundig', 'Sumpfkundig', 'Waldkundig']);
    const terrain = (professionChoices: Character['professionChoices']) => pkg('firungeweihter', '', { professionChoices }).traits.filter(t => t.id === 'allgemein:gelaendekunde').map(t => t.spec);
    expect([terrain({}), terrain({ trait: ['Sumpfkundig'] })]).toEqual([[], ['Sumpfkundig']]);
  });

  it('pays combat techniques from the free budget of the package first', () => {
    const c = (points: Record<string, number>) => hero('stammeskriegerin', '', { combatTechniques: points });
    const ap = (points: Record<string, number>) => calculateAPBreakdown(c(points)).combatTechniques;
    expect(getCombatCredit(c({}))).toMatchObject({ budget: 42, spent: 0 });
    expect(ap({ Schwerter: 6 })).toBe(0); // 18 AP
    expect(ap({ Schwerter: 6, Stangenwaffen: 6, Raufen: 4 })).toBe(18 + 18 + 8 - 42);
    expect(ap({ Lanzen: 1 })).toBeGreaterThan(0); // steht nicht auf der Liste
  });

  it('needs the level of experience for brillante and legendäre professions', () => {
    const at = (erfahrungsgradId: string) => canSelectProfession(hero('', '', { erfahrungsgradId }), 'hofmagier-brillant').allowed;
    expect([at('erfahren'), at('brillant'), at('legendär')]).toEqual([false, true, true]);
    store().setErfahrungsgrad('brillant');
    store().setSpecies('mensch');
    store().setCultura('mittelreicher');
    store().setProfession('hofmagier-brillant');
    expect(store().character.professionId).toBe('hofmagier-brillant');
    store().setErfahrungsgrad('erfahren');
    expect(store().character.professionId).toBe('');
  });

  it('offers professions and variants that only the rebuilt wiki lists', () => {
    expect([pkg('offizierin', 'kavallerieoffizierin').apCost, pkg('papageienhexe-der-napewanha').apCost, pkg('graumagier-der-drachenei-akademie-zu-khunchom', 'pfad-des-haendlers').apCost]).toEqual([257, 377, 339]);
    expect(pkg('golembauer', '', { erfahrungsgradId: 'meisterlich' }).apCost).toBe(675);
    expect(pkg('harodische-pflanzenkundlerin').apCost).toBe(297);
    expect(pkg('harodische-pflanzenkundlerin', 'mit-gelaendekunde-gm-h').apCost).toBe(312);
    const ids = PROFESSIONS.map(p => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PROFESSIONS) for (const list of [p.packageTraits, p.requiredTraits, ...(p.variants ?? []).flatMap(v => [v.addTraits, v.requiredTraits])]) for (const t of list ?? []) expect(TRAITS.some(x => x.id === t.id), `${p.id}: ${t.id}`).toBe(true);
  });
});

describe('Neue Einträge aus dem Wiki', () => {
  const trait = (id: string) => TRAIT_BY_ID.get(id);
  const trees = (id: string) => (trait(id)?.checks ?? []).flatMap(c => ('trait' in c ? [`${c.type} ${c.trait}`] : []));

  it('knows every trait a package or recommendation refers to', () => {
    const used = [
      ...PROFESSIONS.flatMap(p => [p, ...(p.variants ?? [])].flatMap(o => [...('packageTraits' in o ? o.packageTraits ?? [] : []), ...('traitChoice' in o ? o.traitChoice ?? [] : []), ...('addTraits' in o ? o.addTraits ?? [] : []), ...(o.requiredTraits ?? [])].map(t => t.id).concat('removeTraits' in o ? o.removeTraits ?? [] : []))),
      ...[TRAIT_RECOMMENDATIONS.culture, TRAIT_RECOMMENDATIONS.profession].flatMap(r => Object.values(r).flatMap(x => [...(x.recommended ?? []), ...(x.unsuitable ?? [])])),
      ...TRAITS.flatMap(t => (t.checks ?? []).flatMap(c => ('trait' in c ? [c.trait] : []))),
    ];
    expect([...new Set(used)].filter(id => !trait(id))).toEqual([]);
  });

  it('has the new SF and keeps the ones whose wiki pages can no longer be read', () => {
    expect([trait('magisch:zirkelmeister-untote')?.costs, trait('magisch:rudelerschaffung-transmutationen')?.costs, trait('magisch:rudelerschaffung-untote')?.costs]).toEqual([[12], [20, 25, 30], [10, 15, 20]]);
    expect(['magisch:alraunenschrei', 'magisch:feenflut', 'magisch:elementare-haerte-2'].filter(id => !trait(id))).toEqual([]);
    expect(TRAITS.filter(t => t.name.startsWith('Paktgeschenke ('))).toEqual([]);
    for (const id of ['karmal:macht-der-purpurnen-toga', 'karmal:macht-der-namenlosen-klinge']) {
      expect([trait(id)?.maxLevel, trait(id)?.costs?.[12]]).toEqual([13, 13]);
      expect(trees(id)).toEqual(['trait karmal:tradition-namenloser-kult']);
    }
    expect(TRAITS.filter(t => / [,;]/.test(t.prerequisites)).map(t => t.id)).toEqual([]);
  });

  it('reads Paktgeschenke and Homunculusfähigkeiten from the combined wiki pages', () => {
    const of = (category: string) => TRAITS.filter(t => t.category === category);
    expect(of('Homunculusfähigkeiten')).toHaveLength(19);
    expect(of('Homunculusfähigkeiten').filter(t => !t.costs || !t.prerequisites.startsWith('Kreaturenart: '))).toEqual([]);
    expect([trait('magisch:homunculusfluch')?.costs, trait('magisch:homunculusfluch')?.prerequisites]).toEqual([[12], 'Kreaturenart: Flatter-Homunculus']);
    // IDs bleiben, auch bei gleichem Namen (Elementar-, Feen- und Dämonenpakt) und geändertem Namen
    expect(['magisch:raub-der-lebenskraft', 'magisch:raub-der-lebenskraft-2', 'magisch:elementare-haerte', 'magisch:elementare-haerte-2', 'magisch:macht-wieder-daemonen'].map(id => [trait(id)?.name, trait(id)?.costs, trait(id)?.prerequisites])).toEqual([
      ['Raub der Lebenskraft', [12], ''], ['Raub der Lebenskraft', [20], 'Feenpakt Stufe II, Domäne Finsternis'],
      ['Elementare Härte', [25], 'Element Erz, Elementarpakt Stufe I'], ['Elementare Härte', [25], 'Feenpakt Stufe I, Domäne Berg'],
      ['Macht wider Dämonen', [15], 'Feenpakt Stufe II, Domäne Licht'],
    ]);
    expect(trait('magisch:dunkles-abbild-der-buendnisgabe')?.costs).toEqual([25, 25, 25]);
  });

  it('prices Blut der Anderswelt like the Feenblut-Vorteil it copies, but not one the hero has', () => {
    const id = 'magisch:blut-der-anderswelt';
    const labels = trait(id)?.options?.map(o => o.label) ?? [];
    expect(labels).toHaveLength(15);
    expect(labels.filter(l => l.startsWith('Feenblut'))).toEqual([]);
    expect([getTraitCost({ id, level: 1, option: 'Dickes Fell' }), getTraitCost({ id, level: 1, option: 'Glatte Haut' })]).toEqual([15, 5]);
    const problems = getTraitOptionProblems({ ...store().character, traits: [{ id: 'vorteil:glatte-haut', level: 1 }] }, id);
    expect([problems.get('Glatte Haut'), problems.get('Seesprache')]).toEqual(['Vorteil Glatte Haut bereits vorhanden', undefined]);
  });

  it('does not sell Homunculusfähigkeiten to the hero, but still loads heroes that have one', () => {
    const ids = TRAITS.filter(t => t.category === 'Homunculusfähigkeiten').map(t => t.id);
    expect(ids.filter(id => canAddTrait(store().character, id).allowed || !isCompanionTrait(trait(id)!))).toEqual([]);
    expect(TRAITS.filter(isCompanionTrait)).toHaveLength(19);
    const saved = { ...store().character, traits: [{ id: 'magisch:alraunenbeere', level: 1 }] };
    expect(isValidCharacter(migrateCharacter(JSON.parse(exportCharacter(saved))))).toBe(true);
  });

  it('asks tribal SF for the Keulenweihe of their own tribe', () => {
    for (const tribe of ['achaz', 'ferkina', 'fjarninger', 'tairach', 'trollzacker']) expect(trees(`karmal:keulenwurf-${tribe}`)).toEqual([`trait karmal:keulenweihe-${tribe}`]);
    expect(trees('karmal:tairachs-magieentzug')).toEqual(['trait karmal:keulenweihe-tairach', 'forbid karmal:blutende-keule-tairach']);
    expect(trees('karmal:friedensaura')).toEqual(['trait karmal:tradition-tsakirche', 'forbid karmal:licht-des-prismas']);
    expect(trees('karmal:aura-der-friedfertigkeit')).toContain('trait karmal:tradition-traviakirche');
  });

  it('gives the Nekromantin Zirkelmeister (Untote) instead of a note', () => {
    const p = getProfessionPackage({ ...store().character, professionId: 'nekromantin-erfahren-kompetent-meisterlich', erfahrungsgradId: 'meisterlich' })!;
    expect([p.apCost, p.traits.some(t => t.id === 'magisch:zirkelmeister-untote' && t.free), p.variant?.notes]).toEqual([680, true, undefined]);
  });

  it('gives the Seenritter with style the SF instead of a note', () => {
    const v = PROFESSIONS.find(p => p.id === 'ritter-der-streitenden-koenigreiche')!.variants!.find(x => x.id === 'seenritter-mit-stil')!;
    expect([v.apCost, v.addTraits, v.notes]).toEqual([292, [{ id: 'kampf:seenritter', level: 1 }], ['Reiten FW 8 → 10']]);
  });

  it('gives goblins the wiki cultures instead of the two placeholder duplicates', () => {
    expect(SPECIES.flatMap(s => s.usualCultures).filter(id => !CULTURES.some(c => c.id === id))).toEqual([]);
    expect(SPECIES.find(s => s.id === 'goblin')!.usualCultures).toEqual(['bornlaender', 'nordaventurier', 'raeuberbande', 'stammesgoblins']);
    expect(PROFESSIONS.flatMap(p => [p, ...(p.variants ?? [])].flatMap(o => o.cultureConstraint ?? [])).filter(id => !CULTURES.some(c => c.id === id))).toEqual([]);
    const goblin = { ...store().character, speciesChoice: { speciesId: 'goblin', propertyChoices: {} }, cultureId: 'bornlaender' };
    expect(canSelectProfession(goblin, 'goblinischer-rattenfaenger').allowed).toBe(true);
    // alte Dateien mit und ohne `version`
    for (const extra of [{}, { version: 2 }]) {
      expect(migrateCharacter({ ...goblin, cultureId: 'bornlaender_goblin', ...extra })).toMatchObject({ cultureId: 'bornlaender' });
      expect(migrateCharacter({ ...goblin, cultureId: 'nordaventurier_goblin', ...extra })).toMatchObject({ cultureId: 'nordaventurier' });
    }
    expect(migrateCharacter(goblin)).toMatchObject({ cultureId: 'bornlaender' });
  });

  it('offers every species the cultures its wiki page calls usual', () => {
    const missing = SPECIES.flatMap(s => s.usualCultures.filter(id => !CULTURES.find(c => c.id === id)?.speciesIds.includes(s.id)).map(id => `${s.id}: ${id}`));
    expect(missing).toEqual([]);
    const usual = (id: string) => SPECIES.find(s => s.id === id)!.usualCultures;
    expect(usual('halself')).toContain('andergaster');
    expect(usual('elf')).toEqual(['auelfen', 'firnelfen', 'steppenelfen', 'waldelfen', 'wuestenelfen']);
    expect(usual('zwerg')).toContain('wildzwerge');
    expect(usual('mensch')).toEqual(expect.arrayContaining(['aranier', 'thorwaler', 'utulus', 'zahori']));
    expect(CULTURES.find(c => c.id === 'raeuberbande')!.speciesIds).toContain('mensch'); // steht nur auf der Kulturseite
  });

  it('has Stammesgoblins, Tocamuyac and Engasaler with the values of the wiki, and Zahori for 28 AP', () => {
    const culture = (id: string) => CULTURES.find(c => c.id === id);
    expect(['stammesgoblins', 'tocamuyac', 'engasaler', 'zahori'].map(id => culture(id)?.apCost)).toEqual([45, 49, 10, 28]);
    const selectable = (speciesId: string) => getSelectableCultures({ ...store().character, cultureId: '', speciesChoice: { speciesId, propertyChoices: {} } }).map(c => c.id);
    expect(selectable('goblin')).toContain('stammesgoblins');
    expect(selectable('mensch')).toEqual(expect.arrayContaining(['tocamuyac', 'engasaler']));
    expect(SPECIES.find(s => s.id === 'mensch')!.usualCultures).toEqual(expect.arrayContaining(['tocamuyac', 'engasaler']));
    expect(['stammesgoblins', 'tocamuyac', 'engasaler'].map(cultureId => getMotherTongue({ ...store().character, cultureId }))).toEqual(['Goblinisch', 'Tahaya', 'Garethi']);
    for (const id of ['stammesgoblins', 'tocamuyac', 'engasaler']) expect(TRAIT_RECOMMENDATIONS.culture[id]?.recommended?.length).toBeGreaterThan(5);
    expect(TRAIT_RECOMMENDATIONS.culture.tocamuyac?.unsuitable).toContain('vorteil:kaelteresistenz');
  });

  it('charges for the new Kulturpakete what their talents cost', () => {
    for (const id of ['stammesgoblins', 'tocamuyac', 'engasaler', 'zahori']) {
      const sum = Object.entries(CULTURE_DETAILS[id]?.packageTalents ?? {}).reduce((a, [name, n]) => a + n * { A: 1, B: 2, C: 3, D: 4 }[TALENTS.find(t => t.name === name)!.sf as 'A'], 0);
      expect(sum, id).toBe(CULTURES.find(c => c.id === id)?.apCost);
    }
  });

  it('lets the new cultures choose every profession the wiki calls usual for them', () => {
    const speciesOf: Record<string, string> = { stammesgoblins: 'goblin', tocamuyac: 'mensch', engasaler: 'mensch' };
    for (const [cultureId, speciesId] of Object.entries(speciesOf)) {
      const usual = getUsualProfessionTerms(cultureId).flatMap(g => g.terms);
      expect(usual.length, cultureId).toBeGreaterThan(5);
      const hero = { ...store().character, erfahrungsgradId: 'legendär', cultureId, speciesChoice: { speciesId, propertyChoices: {} } };
      expect(usual.filter(t => !t.ids.some(id => canSelectProfession(hero, id).reason !== 'Andere Kultur nötig')).map(t => t.name), cultureId).toEqual([]);
    }
    const trader = PROFESSIONS.find(p => p.id === 'haendler')!.variants!.find(v => v.id === 'tauschhaendler-in')!;
    expect(trader.cultureConstraint).toContain('tocamuyac');
  });

  it('has Guter and Schlechter Geschmack, which exclude each other and are recommended for Engasaler', () => {
    expect([getTraitCost({ id: 'vorteil:guter-geschmack', level: 1 }), getTraitCost({ id: 'nachteil:schlechter-geschmack', level: 1 })]).toEqual([3, 2]);
    expect([trees('vorteil:guter-geschmack'), trees('nachteil:schlechter-geschmack')[0]]).toEqual([['forbid nachteil:schlechter-geschmack'], 'forbid vorteil:guter-geschmack']);
    expect(TRAIT_RECOMMENDATIONS.culture.engasaler!.recommended).toContain('nachteil:schlechter-geschmack');
    expect(TRAIT_RECOMMENDATIONS.culture.engasaler!.unsuitable).toContain('vorteil:guter-geschmack');
  });

  it('translates renamed scripts only in files saved before the renaming', () => {
    const scripts = ['Kusliker Zeichen', 'Arkanil', 'Drakhard-Zinke', 'Khami- Hieroglyphen'];
    const hero = { ...store().character, scripts };
    for (const extra of [{}, { version: 3 }]) {
      const old = migrateCharacter({ ...hero, ...extra }) as Character;
      expect(old.scripts).toEqual(['Kusliker Zeichen', 'Arkanil (Rohalsschrift)', 'Drakhard-Zinken', 'Khami-Hieroglyphen']);
      expect(isValidCharacter(old)).toBe(true);
      expect(getLanguageAP(old).scripts).toBe(20);
    }
    // „Arkanil“ ohne Zusatz ist jetzt nur noch die Schrift aus Myranor
    const saved = JSON.parse(exportCharacter({ ...store().character, scripts: ['Arkanil'] }));
    expect((migrateCharacter(saved) as Character).scripts).toEqual(['Arkanil']);
    for (const bad of ['x', [null]]) expect(isValidCharacter(migrateCharacter({ ...hero, scripts: bad }))).toBe(false);
    expect(Object.values(RENAMED_SCRIPTS).filter(n => !SCRIPTS.some(s => s.name === n))).toEqual([]);
  });

  it('charges the Myranor price for scripts that cost more there', () => {
    const cost = (name: string) => getLanguageAP({ ...store().character, scripts: [name] }).scripts;
    expect([cost('Hjaldingsche Runen'), cost('Hjaldingsche Runen (Myranor)')]).toEqual([2, 4]);
    // der Name ist der Schlüssel: gleichnamige Schriften müssen gleich viel kosten
    expect(SCRIPTS.filter(s => SCRIPTS.some(x => x.name === s.name && x.cost !== s.cost)).map(s => s.name)).toEqual([]);
  });

  it('translates renamed SF only in files saved before the renaming', () => {
    const file = (extra: object) => ({ ...store().character, traits: [{ id: 'karmal:aura-der-friedfertigkeit', level: 1 }, { id: 'karmal:glueckskind', level: 1 }, { id: 'vorteil:glueck', level: 2 }], ...extra });
    const old = migrateCharacter(file({})) as Character;
    expect(old.traits).toEqual([{ id: 'karmal:friedensaura', level: 1 }, { id: 'karmal:glueck-mit-dir', level: 1 }, { id: 'vorteil:glueck', level: 2 }]);
    expect(isValidCharacter(old)).toBe(true);
    const saved = JSON.parse(exportCharacter({ ...store().character, traits: [{ id: 'karmal:aura-der-friedfertigkeit', level: 1 }] }));
    expect((migrateCharacter(saved) as Character).traits).toEqual([{ id: 'karmal:aura-der-friedfertigkeit', level: 1 }]);
    expect(migrateCharacter(saved)).not.toHaveProperty('version');
    expect(Object.values(RENAMED_TRAITS).filter(id => !trait(id))).toEqual([]);
    for (const bad of [null, 5, { traits: 'x' }, { traits: [null] }]) expect(isValidCharacter(migrateCharacter(bad))).toBe(false);
  });
});

describe('Voraussetzungen aus dem Wiki-Text', () => {
  type Traits = Character['traits'];
  const species = (speciesId: string) => ({ speciesId, propertyChoices: {} });
  const hero = (patch: Partial<Character> = {}): Character => ({ ...store().character, erfahrungsgradId: 'erfahren', speciesChoice: species('mensch'), cultureId: 'mittelreicher', ...patch });
  const unmet = (id: string, patch: Partial<Character> = {}, level = 1) => getUnmetPrerequisites(hero(patch), id, level);
  const withTrait = (...ids: string[]): Traits => ids.map(id => ({ id, level: 1 }));
  // der letzte Eintrag in `traits` wird selbst geprüft
  const own = (...traits: Traits) => getUnmetPrerequisites(hero({ traits }), traits[traits.length - 1].id, 1, traits.length - 1);

  it('checks talent, combat technique and spell values', () => {
    expect(unmet('allgemein:fallentarnung', { talents: { Schlösserknacken: 7 }, traits: withTrait('allgemein:fallen-entschaerfen') })).toEqual(['Schlösserknacken 8']);
    expect(unmet('allgemein:fallentarnung', { talents: { Schlösserknacken: 8 }, traits: withTrait('allgemein:fallen-entschaerfen') })).toEqual([]);
    expect(unmet('allgemein:weg-der-schaukaempferin')).toContain('Raufen 10');
    expect(unmet('allgemein:weg-der-schaukaempferin', { combatTechniques: { Raufen: 4 } })).not.toContain('Raufen 10');
    expect(unmet('magisch:vielfache-ladung')).toContain('Arcanovi 14');
    expect(unmet('magisch:golembauer')).toContain('Stein wandle');
  });

  it('accepts any alternative of an "oder"', () => {
    const props = hero().properties;
    expect(unmet('kampf:festnageln')).toEqual(['GE 13 oder KK 13']);
    expect(unmet('kampf:festnageln', { properties: { ...props, KK: 13 } })).toEqual([]);
    expect(unmet('allgemein:waffenbau')).toEqual(['Holzbearbeitung 8, Metallbearbeitung 8 oder Steinbearbeitung 8']);
    expect(unmet('allgemein:waffenbau', { talents: { Steinbearbeitung: 8 } })).toEqual([]);
    expect(unmet('allgemein:ingenieurin', { talents: { Lederbearbeitung: 4 } })).toEqual(['Mechanik 8']);
    expect(unmet('karmal:predigt-der-zuversicht')).toEqual(['Geweihter oder Prediger']);
    expect(unmet('karmal:predigt-der-zuversicht', { traits: withTrait('vorteil:prediger') })).toEqual([]);
    expect(unmet('magisch:zauberrunenkunde', { traits: withTrait('vorteil:zauberer', 'magisch:tradition-elfen') })).toEqual([]);
    expect(unmet('vorteil:odemwaffe', { traits: withTrait('vorteil:drachenblut-kaiserdrache') })).toEqual([]);
  });

  it('needs two of the named talents for the Äquivalenzlehre', () => {
    const at = (talents: Record<string, number>) => unmet('allgemein:alchimistische-aequivalenzlehre', { talents: { Alchimie: 10, ...talents } }).length;
    expect([at({ Magiekunde: 10 }), at({ Magiekunde: 10, Sternkunde: 10 })]).toEqual([1, 0]);
  });

  it('carries "kein" over to the following entries of the list', () => {
    for (const [id, option, problem] of [['nachteil:fettleibig', undefined, 'kein Fettleibig'], ['nachteil:verstuemmelt', 'Einbeinig', 'kein Verstümmelt (Einbeinig)']] as const) {
      expect(unmet('vorteil:flink', { traits: [{ id, level: 1, option }] })).toEqual([problem]);
    }
    expect(unmet('vorteil:flink', { traits: [{ id: 'nachteil:verstuemmelt', level: 1, option: 'Einohrig' }] })).toEqual([]);
    expect(unmet('vorteil:allerweltsname', { traits: withTrait('nachteil:schurkenname') })).toEqual(['kein Schurkenname']);
  });

  it('compares the specification: same skill, same sense, fixed talent', () => {
    const unable = (spec?: string) => ({ id: 'nachteil:unfaehig', level: 1, option: 'B-Talent', spec });
    const gifted = (spec?: string) => ({ id: 'vorteil:begabung', level: 1, option: 'B-Fertigkeit', spec });
    expect(own(unable('Reiten'), gifted('reiten '))).toEqual(['kein Unfähig (Reiten)']);
    expect(own(unable('Reiten'), gifted('Klettern'))).toEqual([]);
    expect(own(unable('Reiten'), gifted())).toEqual([]); // noch nichts eingetragen
    expect(own(gifted('Reiten'), unable('Reiten'))).toEqual(['kein Begabung (Reiten)']);
    expect(unmet('allgemein:abrichter', { talents: { Tierkunde: 8 }, traits: [unable('Tierkunde')] })).toEqual(['kein Unfähig (Tierkunde)']);
    const keen = (spec?: string) => ({ id: 'vorteil:herausragender-sinn', level: 1, option: 'Sicht/Gehör', spec });
    expect(own({ id: 'nachteil:eingeschraenkter-sinn', level: 1, option: 'Sicht' }, keen('Sicht'))).toEqual(['kein Eingeschränkter Sinn (Sicht)']);
    expect(own({ id: 'nachteil:blind', level: 1 }, keen('Sicht'))).toEqual(['kein Blind']);
    expect(own({ id: 'nachteil:blind', level: 1 }, keen('Gehör'))).toEqual([]);
    expect(unmet('nachteil:blutrausch', { traits: [{ id: 'nachteil:schlechte-eigenschaft', level: 1, option: 'Jähzorn' }] })).toEqual([]);
    expect(unmet('nachteil:blutrausch', { traits: [{ id: 'nachteil:schlechte-eigenschaft', level: 1, option: 'Geiz' }] })).toEqual(['Schlechte Eigenschaft (Jähzorn)']);
  });

  it('needs both Unfähig (Reiten) and Unfähig (Tierkunde) for Raubtiergeruch', () => {
    const unable = (...specs: string[]) => unmet('nachteil:raubtiergeruch', { traits: specs.map(spec => ({ id: 'nachteil:unfaehig', level: 1, option: 'B-Talent', spec })) });
    expect([unable(), unable('Reiten'), unable('Reiten', 'Tierkunde')]).toEqual([['Unfähig (Reiten)', 'Unfähig (Tierkunde)'], ['Unfähig (Tierkunde)'], []]);
  });

  it('checks the value of the chosen talent', () => {
    const way = (spec?: string) => getUnmetPrerequisites(hero({ talents: { Rechnen: 8 }, traits: [{ id: 'allgemein:weg-der-gelehrten', level: 1, option: 'A-Talent', spec }] }), 'allgemein:weg-der-gelehrten', 1, 0);
    expect([way('Rechnen'), way('Handel'), way()]).toEqual([[], ['Handel 8'], []]);
    expect(unmet('allgemein:weg-der-gelehrten')).toEqual(['ein Talent auf 8']);
  });

  it('checks species, culture, Leiteigenschaft, Ahnenblut and the number of entries', () => {
    expect(unmet('kampf:xorlosch-stil')).toContain('Spezies Zwerg');
    expect(unmet('kampf:xorlosch-stil', { speciesChoice: species('zwerg') })).not.toContain('Spezies Zwerg');
    expect(unmet('vorteil:allerweltsname', { speciesChoice: species('elf') })).toEqual(['nicht Spezies Elf']);
    expect(unmet('nachteil:friedlos')).toEqual(['Kultur Thorwaler']);
    expect(unmet('nachteil:friedlos', { cultureId: 'thorwaler' })).toEqual([]);
    const mage = withTrait('vorteil:zauberer', 'magisch:tradition-gildenmagier');
    const lead = TRAITS.find(t => t.kind === 'magisch' && t.checks?.some(c => c.type === 'lead' && c.min === 15) && !t.ranked)!;
    expect(unmet(lead.id, { traits: mage })).toContain('Leiteigenschaft KL 15');
    expect(unmet(lead.id, { traits: mage, properties: { ...hero().properties, KL: 15 } })).not.toContain('Leiteigenschaft KL 15');
    expect(unmet('vorteil:feenblut-dryade', { traits: withTrait('vorteil:drachenblut-kaiserdrache') })).toEqual(['kein anderer Ahnenblut-Vorteil']);
    const unable = { id: 'nachteil:unfaehig', level: 1, option: 'A-Talent' };
    expect(canAddTrait(hero({ traits: [unable] }), 'nachteil:unfaehig').allowed).toBe(true);
    expect(canAddTrait(hero({ traits: [unable, unable] }), 'nachteil:unfaehig').reason).toBe('Voraussetzung fehlt: höchstens 2-mal');
  });

  it('needs one of the Talentstile the wiki names', () => {
    expect(unmet('allgemein:allgemeinwissen')[0]).toMatch(/Weg der Gelehrten.* oder /);
    expect(unmet('allgemein:allgemeinwissen', { traits: withTrait('allgemein:weg-der-gelehrten') })).toEqual([]);
    expect(unmet('allgemein:allgemeinwissen', { traits: withTrait('allgemein:weg-des-adligen') })).toHaveLength(1);
  });

  it('assigns values to the right level despite typos in the wiki', () => {
    const props = { ...hero().properties, IN: 13 };
    expect([1, 2].map(level => unmet('kampf:praeziser-schuss-wurf', { properties: props }, level))).toEqual([[], ['IN 15']]);
    expect([1, 2].map(level => unmet('magisch:rudelbeschwoerung-feen', { properties: { ...props, MU: 15 } }, level).filter(x => x.startsWith('MU')))).toEqual([[], ['MU 16']]);
  });

  it('names only talents, spells and traits that exist', () => {
    const names = { talent: new Set(TALENTS.map(t => t.name)), combat: new Set(COMBAT_TECHNIQUES.map(t => t.name)), spell: new Set(SPELLS.map(s => s.name)) };
    const flat = (c: TraitCondition): TraitCondition[] => (c.type === 'any' ? c.of.flatMap(flat) : [c]);
    const bad = TRAITS.flatMap(t => (t.checks ?? []).flatMap(flat).filter(c => ((c.type === 'talent' || c.type === 'spell' || c.type === 'combat') && c.name && !names[c.type].has(c.name))
      || ((c.type === 'trait' || c.type === 'forbid') && !TRAIT_BY_ID.has(c.trait))).map(c => `${t.id}: ${JSON.stringify(c)}`));
    expect(bad).toEqual([]);
  });
});

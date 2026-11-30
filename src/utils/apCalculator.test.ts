import { beforeEach, describe, expect, it } from 'vitest';
import { calculateAPBreakdown, canAddTrait, canDecreaseProperty, canIncreaseProperty, getAllTraits, getCombatTechniqueValues, getLanguageAP, getProfessionPackage, getTraitCost, getTraitRecommendation, getUnmetPrerequisites, getPropertyCostFromBase, getDerivedValues, getSpeciesChoices, getTalentValues, isValidCharacter } from './apCalculator';
import { useCharacterStore } from '../store/characterStore';
import { SPECIES } from '../data/species';
import type { Character } from '../types/character';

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

  it('charges bought points but not species mods', () => {
    store().setSpecies('elf'); // KL -2 pre-selected
    expect(store().character.properties.KL).toBe(6);
    expect(store().getAPBreakdown().properties).toBe(0);
    store().increaseProperty('KL');
    store().increaseProperty('KL');
    expect(store().getAPBreakdown().properties).toBe(30);
  });

  it('keeps bought points when re-selecting or moving a species choice', () => {
    store().setSpecies('elf');
    store().setCultura('auelfen');
    store().increaseProperty('MU');
    const { choiceKey } = getSpeciesChoices('elf')[0];

    store().setErfahrungsgrad(store().character.erfahrungsgradId);
    store().setSpecies('elf');
    store().setSpeciesChoice(choiceKey, 'KK');
    expect(store().character.properties).toMatchObject({ MU: 9, KL: 8, KK: 6 });
    expect(store().character.cultureId).toBe('auelfen');
  });

  it('shifts the property maximum by the species mod', () => {
    store().setSpecies('mensch'); // Erfahren: max 14
    store().setSpeciesChoice(getSpeciesChoices('mensch')[0].choiceKey, 'KK');
    for (let i = 0; i < 10; i++) store().increaseProperty('KK');
    expect(store().character.properties.KK).toBe(15);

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
    expect([pkg.apCost, pkg.talents['Taschendiebstahl']]).toEqual([218, 7]);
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

  it('only offers professions the species and culture allow', () => {
    store().setProfession('kristallomant'); // nur Achaz der Achaz-Rha
    expect(store().character.professionId).toBe('');
  });
});

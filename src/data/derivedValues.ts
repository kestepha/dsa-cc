import type { DerivedKey, DerivedValueInfo } from '../types/character';

// info: Bedeutung des Werts für den Tooltip — leer lassen, bis der Text feststeht
export const DERIVED_VALUES: DerivedValueInfo[] = [
  { key: 'LE', name: 'Lebensenergie', formula: 'Spezies-Grundwert + 2 × KO ± Hohe/Niedrige Lebenskraft', info: '' },
  { key: 'AE', name: 'Astralenergie', formula: '20 (Vorteil Zauberer) + Leiteigenschaft der Tradition (bei manchen nur zur Hälfte oder gar nicht) ± Hohe/Niedrige Astralkraft, Große Meditation +6 je Stufe − permanente AsP selbst gewählter Bindungen und Volumenerweiterungen, soweit nicht zurückgekauft', info: '' },
  { key: 'KE', name: 'Karmaenergie', formula: '20 (Vorteil Geweihter) + Leiteigenschaft der Tradition ± Hohe/Niedrige Karmalkraft, Hohe Weihe +6 je Stufe', info: '' },
  { key: 'SK', name: 'Seelenkraft', formula: 'Spezies-Grundwert + (MU + KL + IN) / 6 ± Hohe/Niedrige Seelenkraft', info: '' },
  { key: 'ZK', name: 'Zähigkeit', formula: 'Spezies-Grundwert + (KO + KO + KK) / 6 ± Hohe/Niedrige Zähigkeit', info: '' },
  { key: 'AW', name: 'Ausweichen', formula: 'GE / 2 + Verbessertes Ausweichen, Weg des Tänzers (nur ohne Belastung)', info: '' },
  { key: 'INI', name: 'Initiative', formula: '(MU + GE) / 2 + Kampfreflexe, Dschinnenblut (Luftdschinn) +2', info: '' },
  { key: 'GS', name: 'Geschwindigkeit', formula: 'Spezies-Grundwert (bei Einbeinig halbiert) ± Vor- und Nachteile (z. B. Flink, Behäbig)', info: '' },
  { key: 'WS', name: 'Wundschwelle', formula: 'KO / 2 ± Eisern/Gläsern', info: '' },
  { key: 'SchiP', name: 'Schicksalspunkte', formula: '3 ± Glück/Pech', info: '' },
];

// Dauerhafte Änderung je Stufe durch Vor-/Nachteile und SF laut Wiki, für einen Helden ohne Belastung;
// was nur in bestimmten Lagen oder auf Zeit gilt (Gifte, Krankheiten, im Kampf, aktivierte Kräfte …), fehlt absichtlich
export const DERIVED_MODS: Partial<Record<DerivedKey, Record<string, number>>> = {
  LE: { 'vorteil:hohe-lebenskraft': 1, 'nachteil:niedrige-lebenskraft': -1 },
  AE: { 'vorteil:hohe-astralkraft': 1, 'nachteil:niedrige-astralkraft': -1, 'magisch:grosse-meditation': 6 },
  KE: { 'vorteil:hohe-karmalkraft': 1, 'nachteil:niedrige-karmalkraft': -1, 'karmal:hohe-weihe': 6 },
  SK: { 'vorteil:hohe-seelenkraft': 1, 'nachteil:niedrige-seelenkraft': -1 },
  ZK: { 'vorteil:hohe-zaehigkeit': 1, 'nachteil:niedrige-zaehigkeit': -1 },
  AW: { 'kampf:verbessertes-ausweichen': 1, 'allgemein:weg-des-taenzers': 1 },
  INI: { 'kampf:kampfreflexe': 1, 'vorteil:dschinnenblut-luftdschinn': 2 },
  GS: { 'vorteil:flink': 1, 'nachteil:behaebig': -1, 'vorteil:leichter-gang': 1, 'vorteil:dschinnenblut-luftdschinn': 1, 'vorteil:feenblut-oreade': -1 },
  WS: { 'vorteil:eisern': 1, 'nachteil:glaesern': -1 },
  SchiP: { 'vorteil:glueck': 1, 'nachteil:pech': -1 },
};

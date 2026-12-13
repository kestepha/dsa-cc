import type { DerivedValueInfo } from '../types/character';

// info: Bedeutung des Werts für den Tooltip — leer lassen, bis der Text feststeht
export const DERIVED_VALUES: DerivedValueInfo[] = [
  { key: 'LE', name: 'Lebensenergie', formula: 'Spezies-Grundwert + 2 × KO', info: '' },
  { key: 'AE', name: 'Astralenergie', formula: '20 (Vorteil Zauberer) + Leiteigenschaft der Tradition (bei manchen nur zur Hälfte oder gar nicht) ± Hohe/Niedrige Astralkraft', info: '' },
  { key: 'KE', name: 'Karmaenergie', formula: '20 (Vorteil Geweihter) + Leiteigenschaft der Tradition ± Hohe/Niedrige Karmalkraft', info: '' },
  { key: 'SK', name: 'Seelenkraft', formula: 'Spezies-Grundwert + (MU + KL + IN) / 6', info: '' },
  { key: 'ZK', name: 'Zähigkeit', formula: 'Spezies-Grundwert + (KO + KO + KK) / 6', info: '' },
  { key: 'AW', name: 'Ausweichen', formula: 'GE / 2', info: '' },
  { key: 'INI', name: 'Initiative', formula: '(MU + GE) / 2', info: '' },
  { key: 'GS', name: 'Geschwindigkeit', formula: 'Spezies-Grundwert', info: '' },
  { key: 'WS', name: 'Wundschwelle', formula: 'KO / 2', info: '' },
  { key: 'SchiP', name: 'Schicksalspunkte', formula: '3 (Vor- und Nachteile können das ändern)', info: '' },
];

import type { Species } from '../types/character';
import speciesValues from './species.json';

type Info = Pick<Species, 'id' | 'name' | 'description'>;

// Werte, übliche Kulturen und automatische Vor-/Nachteile: species.json, erzeugt von scripts/wiki/gen_species.py
const INFO: Info[] = [
  { id: 'mensch', name: 'Mensch', description: 'Die verbreitetste Spezies Aventuriens. Vielfältig in Kulturen und Talenten.' },
  { id: 'elf', name: 'Elf', description: 'Uralte, magiebegabte Wesen, eins mit der Natur. Besitzen 20 AsP durch Zauberer-Vorteil.' },
  { id: 'halself', name: 'Halbelf', description: 'Kinder zweier Welten, vereinen sie elfische Anmut mit menschlicher Vielseitigkeit.' },
  { id: 'zwerg', name: 'Zwerg', description: 'Robuste, zähe Bergbewohner, meisterhafte Schmiede und Krieger.' },
  { id: 'halbork', name: 'Halbork', description: 'Zähe und widerstandsfähige Mischlinge mit orkischer Stärke.' },
  { id: 'holberker', name: 'Holberker', description: 'Nachfahren von Orks und Menschen, robuster als ihre Vorfahren.' },
  { id: 'goblin', name: 'Goblin', description: 'Kleine, flinke Wesen mit scharfen Sinnen und großer Anpassungsfähigkeit.' },
  { id: 'ork', name: 'Ork', description: 'Starke, zähe Kämpfer mit ausgeprägtem Überlebenswillen.' },
  { id: 'nachtalb', name: 'Nachtalb', description: 'Mysteriöse nächtliche Wesen mit angeborener Magie. Besitzen 20 AsP durch Zauberer-Vorteil.' },
  { id: 'achaz', name: 'Achaz', description: 'Echsenwesen aus den Dschungeln und Sümpfen Aventuriens mit natürlichem Panzer und Dunkelsicht.' },
];

const VALUES = speciesValues as Record<string, Omit<Species, keyof Info>>;
export const SPECIES: Species[] = INFO.map(s => ({ ...s, ...VALUES[s.id] }));

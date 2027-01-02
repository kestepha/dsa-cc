import type { CombatTechnique, Language, Script, Spell } from '../types/character';
import combatData from './combatTechniques.json';
import languageData from './languages.json';
import spellData from './spells.json';

// Generiert von scripts/wiki/gen_reference.py
export const COMBAT_TECHNIQUES = combatData as CombatTechnique[];
export const LANGUAGES = languageData.languages as Language[];
export const SCRIPTS = languageData.scripts as Script[];
// Umbenannt im umgebauten Wiki, für Dateien vor Version 4; „Arkanil“ heißt jetzt nur noch die Schrift aus Myranor
export const RENAMED_SCRIPTS: Record<string, string> = {
  Arkanil: 'Arkanil (Rohalsschrift)',
  'Drakhard-Zinke': 'Drakhard-Zinken',
  'Khami- Hieroglyphen': 'Khami-Hieroglyphen',
};
export const SPELLS = spellData as Spell[];
export const SPELL_BY_NAME = new Map(SPELLS.map(s => [s.name, s]));

import type { CombatTechnique, Language, PackageSpell, Script } from '../types/character';
import combatData from './combatTechniques.json';
import languageData from './languages.json';
import spellData from './spells.json';

// Generiert von scripts/wiki/gen_reference.py
export const COMBAT_TECHNIQUES = combatData as CombatTechnique[];
export const LANGUAGES = languageData.languages as Language[];
export const SCRIPTS = languageData.scripts as Script[];
export const SPELLS = spellData as PackageSpell[];

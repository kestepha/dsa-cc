import { useCharacterStore } from '../store/characterStore';
import { TALENTS } from '../data/talents';
import { CULTURES } from '../data/cultures';
import { getProfessionPackage, getTalentValues } from '../utils/apCalculator';
import type { TalentGroup } from '../types/character';

const GROUPS: TalentGroup[] = ['Körpertalente', 'Gesellschaftstalente', 'Naturtalente', 'Wissenstalente', 'Handwerkstalente'];

// Talentwerte nach Gruppen; `compact` ist die schmale Variante für die Seitenleiste
export function TalentGroups({ compact = false }: { compact?: boolean }) {
  const character = useCharacterStore(s => s.character);
  const values = getTalentValues(character);

  return (
    <div className={compact ? 'space-y-3' : 'grid grid-cols-1 md:grid-cols-2 gap-4'}>
      {GROUPS.map(group => (
        <div key={group} className={compact ? '' : 'p-3 rounded-lg bg-abyss-700/30 border border-gold-500/10'}>
          <div className={`font-cinzel text-gold-400 mb-1 ${compact ? 'text-xs' : 'text-sm'}`}>{group}</div>
          <table className={`w-full text-abyss-100 ${compact ? 'text-xs' : 'text-sm'}`}>
            <tbody>
              {TALENTS.filter(t => t.group === group).map(t => (
                <tr key={t.name} className="border-b border-gold-500/5 last:border-0">
                  <td className={`py-0.5 pr-2 ${values[t.name] > 0 ? 'text-gold-300' : ''}`}>{t.name}</td>
                  {!compact && <td className="py-0.5 pr-2 text-abyss-300 whitespace-nowrap">{t.probe.join('/')}</td>}
                  {!compact && <td className="py-0.5 pr-2 text-abyss-300 text-center">{t.sf}</td>}
                  <td className={`py-0.5 text-right font-semibold w-8 ${values[t.name] > 0 ? 'text-gold-400' : 'text-abyss-400'}`}>{values[t.name]}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export default function TalentList() {
  const character = useCharacterStore(s => s.character);
  const culture = CULTURES.find(c => c.id === character.cultureId);
  const pkg = getProfessionPackage(character);
  const profession = pkg && `${pkg.profession.name}${pkg.variant ? ` (${pkg.variant.name})` : ''}`;

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">📜</span> Schritt 6: Talente
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Alle Talente beginnen mit Fertigkeitswert 0. {culture
          ? <>Das Kulturpaket <span className="text-gold-400">{culture.name}</span>{profession ? <> und das Professionspaket <span className="text-gold-400">{profession}</span> sind</> : ' ist'} bereits eingerechnet (hervorgehoben, Werte addiert).</>
          : 'Wähle eine Kultur, um ihr Kulturpaket einzurechnen.'}{' '}
        Spalten: Probe, Steigerungsfaktor, Fertigkeitswert.
      </p>
      <TalentGroups />
    </div>
  );
}

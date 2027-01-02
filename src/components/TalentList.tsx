import { useCharacterStore } from '../store/characterStore';
import { TALENTS } from '../data/talents';
import { CULTURES } from '../data/cultures';
import { canIncreaseTalent, getBoughtTalentPoints, getProfessionPackage, getStepCost, getTalentAP, getTalentCredit, getTalentValues } from '../utils/apCalculator';
import type { TalentGroup } from '../types/character';

const GROUPS: TalentGroup[] = ['Körpertalente', 'Gesellschaftstalente', 'Naturtalente', 'Wissenstalente', 'Handwerkstalente'];

// Talentwerte nach Gruppen
function TalentGroups() {
  const character = useCharacterStore(s => s.character);
  const changeTalent = useCharacterStore(s => s.changeTalent);
  const values = getTalentValues(character);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
      {GROUPS.map(group => (
        <div key={group} className="p-3 rounded-lg bg-abyss-700/30 border border-gold-500/10 overflow-x-auto">
          <div className="font-cinzel text-gold-400 mb-1 text-sm">{group}</div>
          <table className="w-full text-abyss-100 text-sm">
            <tbody>
              {TALENTS.filter(t => t.group === group).map(t => {
                const bought = getBoughtTalentPoints(character, t);
                const increase = canIncreaseTalent(character, t);
                return (
                <tr key={t.name} className="border-b border-gold-500/5 last:border-0">
                  <td className={`py-0.5 pr-2 ${values[t.name] > 0 ? 'text-gold-300' : ''}`}>
                    {t.name}
                    <span className="block sm:hidden text-[10px] text-abyss-300">{t.probe.join('/')} · SF {t.sf}{bought > 0 && ` · ${getTalentAP(character, t)} AP`}</span>
                  </td>
                  <td className="hidden sm:table-cell py-0.5 pr-2 text-abyss-300 whitespace-nowrap">{t.probe.join('/')}</td>
                  <td className="hidden sm:table-cell py-0.5 pr-2 text-abyss-300 text-center">{t.sf}</td>
                  <td className="py-0.5 pr-1 w-6">
                    <button
                      onClick={() => changeTalent(t, -1)}
                      disabled={bought === 0}
                      aria-label={`${t.name} senken`}
                      title={bought === 0 ? 'Keine gekauften Punkte' : `Senken (gibt ${getStepCost(t.sf, values[t.name])} AP)`}
                      className="property-btn-decrease !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      −
                    </button>
                  </td>
                  <td className={`py-0.5 text-center font-semibold w-8 ${values[t.name] > 0 ? 'text-gold-400' : 'text-abyss-300'}`}>{values[t.name]}</td>
                  <td className="py-0.5 pl-1 w-6">
                    <button
                      onClick={() => changeTalent(t, 1)}
                      disabled={!increase.allowed}
                      aria-label={`${t.name} steigern`}
                      title={increase.reason ?? `Steigern (kostet ${getStepCost(t.sf, values[t.name] + 1)} AP)`}
                      className="property-btn-increase !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                    >
                      +
                    </button>
                  </td>
                  <td className="hidden sm:table-cell py-0.5 pl-2 w-14 text-right text-xs text-abyss-300 whitespace-nowrap">{bought > 0 && `${getTalentAP(character, t)} AP`}</td>
                </tr>
                );
              })}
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
  const credit = getTalentCredit(character);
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
        Mit + und − kaufst du Punkte mit AP. Den Höchstwert bestimmt der Erfahrungsgrad.
        Spalten: Probe, Steigerungsfaktor, Fertigkeitswert, bezahlte AP.
      </p>
      {credit.budget > 0 && (
        <p className="text-sm text-abyss-100 mb-4">
          Aus dem Professionspaket: <span className="text-gold-400">{credit.spent} von {credit.budget} AP</span> verbraucht für {credit.talents.join(', ')}{credit.max && ` (höchstens bis FW ${credit.max})`}.
          Steigerungen dieser Talente zahlen zuerst dieses Guthaben.
        </p>
      )}
      <TalentGroups />
    </div>
  );
}

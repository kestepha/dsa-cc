import { useCharacterStore } from '../store/characterStore';
import { COMBAT_TECHNIQUES } from '../data/reference';
import { COMBAT_TECHNIQUE_START, canIncreaseCombatTechnique, getBoughtCombatTechniquePoints, getCombatCredit, getCombatTechniqueAP, getCombatTechniqueValues, getProfessionPackage, getStepCost } from '../utils/apCalculator';
import ProfessionChoice from './ProfessionChoice';

export default function CombatTechniques() {
  const character = useCharacterStore(s => s.character);
  const pkg = getProfessionPackage(character);
  const changeCombatTechnique = useCharacterStore(s => s.changeCombatTechnique);
  const values = getCombatTechniqueValues(character);
  const credit = getCombatCredit(character);

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">🗡</span> Schritt 7: Kampftechniken
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Jede Kampftechnik startet mit {COMBAT_TECHNIQUE_START}; die Werte des Professionspakets sind eingerechnet (hervorgehoben).
        Mit + und − kaufst du Punkte mit AP, bis zum Höchstwert des Erfahrungsgrads.
        AT = KtW + 1 je 3 volle Punkte MU über 8, PA = KtW/2 (aufgerundet) + Bonus der Leiteigenschaft, FK = KtW + Bonus aus FF.
      </p>
      {!!pkg?.combatChoices.length && (
        <div className="space-y-2 mb-4">
          {pkg.combatChoices.map((c, i) => (
            <ProfessionChoice key={i} choiceKey={`kt:${i}`} count={c.count} value={c.value} options={c.options.map(name => ({ name }))} label={`${pkg.profession.name}: Kampftechnik`} />
          ))}
        </div>
      )}
      {credit.budget > 0 && (
        <p className="text-sm text-abyss-100 mb-4">
          Aus dem Professionspaket: <span className="text-gold-400">{credit.spent} von {credit.budget} AP</span> verbraucht für {credit.options.join(', ')}.
          Steigerungen dieser Kampftechniken zahlen zuerst dieses Guthaben.
        </p>
      )}
      {[false, true].map(ranged => (
        <section key={String(ranged)} className="mb-6 last:mb-0">
          <h4 className="subsection-title">{ranged ? 'Fernkampf' : 'Nahkampf'}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-abyss-100">
              <thead>
                <tr className="font-cinzel text-xs text-gold-400 text-left border-b border-gold-500/30">
                  <th className="px-1 sm:px-2 py-2">Kampftechnik</th><th className="hidden sm:table-cell p-2">Leiteig.</th><th className="hidden sm:table-cell p-2 text-center">SF</th>
                  <th className="p-2 text-center">KtW</th><th className="px-1 sm:px-2 py-2 text-right">{ranged ? 'FK' : 'AT'}</th>
                  {!ranged && <th className="px-1 sm:px-2 py-2 text-right">PA</th>}
                  <th className="hidden sm:table-cell p-2 text-right">AP</th>
                </tr>
              </thead>
              <tbody>
                {COMBAT_TECHNIQUES.map((kt, i) => {
                  if (kt.ranged !== ranged) return null;
                  const v = values[i];
                  const raised = v.value > COMBAT_TECHNIQUE_START;
                  const bought = getBoughtCombatTechniquePoints(character, kt);
                  const increase = canIncreaseCombatTechnique(character, kt);
                  return (
                    <tr key={kt.name} className="border-b border-gold-500/10">
                      <td className="px-1 sm:px-2 py-2">
                        <a href={kt.url} target="_blank" rel="noreferrer" className={`underline decoration-gold-500/30 ${raised ? 'text-gold-300' : ''}`}>{kt.name}</a>
                        <span className="block sm:hidden text-[10px] text-abyss-300">{kt.lead.join('/')} · SF {kt.sf}{bought > 0 && ` · ${getCombatTechniqueAP(character, kt)} AP`}</span>
                      </td>
                      <td className="hidden sm:table-cell p-2 text-abyss-300">{kt.lead.join('/')}</td>
                      <td className="hidden sm:table-cell p-2 text-center text-abyss-300">{kt.sf}</td>
                      <td className="px-1 sm:px-2 py-2">
                        <div className="flex items-center justify-center gap-1 sm:gap-2">
                          <button
                            onClick={() => changeCombatTechnique(kt, -1)}
                            disabled={bought === 0}
                            aria-label={`${kt.name} senken`}
                            title={bought === 0 ? 'Keine gekauften Punkte' : `Senken (gibt ${getStepCost(kt.sf, v.value)} AP)`}
                            className="property-btn-decrease !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            −
                          </button>
                          <span className={`w-6 text-center font-semibold ${raised ? 'text-gold-400' : 'text-abyss-300'}`}>{v.value}</span>
                          <button
                            onClick={() => changeCombatTechnique(kt, 1)}
                            disabled={!increase.allowed}
                            aria-label={`${kt.name} steigern`}
                            title={increase.reason ?? `Steigern (kostet ${getStepCost(kt.sf, v.value + 1)} AP)`}
                            className="property-btn-increase !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="px-1 sm:px-2 py-2 text-right">{v.at}</td>
                      {!ranged && <td className="px-1 sm:px-2 py-2 text-right">{v.pa ?? '–'}</td>}
                      <td className="hidden sm:table-cell p-2 text-right text-xs text-abyss-300 whitespace-nowrap">{bought > 0 && `${getCombatTechniqueAP(character, kt)} AP`}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ))}
    </div>
  );
}

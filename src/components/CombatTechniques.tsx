import { useCharacterStore } from '../store/characterStore';
import { COMBAT_TECHNIQUES } from '../data/reference';
import { COMBAT_TECHNIQUE_START, getCombatTechniqueValues, getProfessionPackage } from '../utils/apCalculator';
import ProfessionChoice from './ProfessionChoice';

export default function CombatTechniques() {
  const character = useCharacterStore(s => s.character);
  const pkg = getProfessionPackage(character);
  const values = getCombatTechniqueValues(character);

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">🗡</span> Schritt 7: Kampftechniken
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Jede Kampftechnik startet mit {COMBAT_TECHNIQUE_START}; die Werte des Professionspakets sind eingerechnet (hervorgehoben).
        AT = KtW + 1 je 3 volle Punkte MU über 8, PA = KtW/2 (aufgerundet) + Bonus der Leiteigenschaft, FK = KtW + Bonus aus FF.
      </p>
      {pkg?.profession.combatChoices && (
        <div className="space-y-2 mb-4">
          {pkg.profession.combatChoices.map((c, i) => (
            <ProfessionChoice key={i} choiceKey={`kt:${i}`} count={c.count} value={c.value} options={c.options.map(name => ({ name }))} label={`${pkg.profession.name}: Kampftechnik`} />
          ))}
        </div>
      )}
      {[false, true].map(ranged => (
        <section key={String(ranged)} className="mb-6 last:mb-0">
          <h4 className="subsection-title">{ranged ? 'Fernkampf' : 'Nahkampf'}</h4>
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-abyss-100">
              <thead>
                <tr className="font-cinzel text-xs text-gold-400 text-left border-b border-gold-500/30">
                  <th className="p-2">Kampftechnik</th><th className="p-2">Leiteig.</th><th className="p-2 text-center">SF</th>
                  <th className="p-2 text-right">KtW</th><th className="p-2 text-right">{ranged ? 'FK' : 'AT'}</th>
                  {!ranged && <th className="p-2 text-right">PA</th>}
                </tr>
              </thead>
              <tbody>
                {COMBAT_TECHNIQUES.map((kt, i) => {
                  if (kt.ranged !== ranged) return null;
                  const v = values[i];
                  const raised = v.value > COMBAT_TECHNIQUE_START;
                  return (
                    <tr key={kt.name} className="border-b border-gold-500/10">
                      <td className="p-2">
                        <a href={kt.url} target="_blank" rel="noreferrer" className={`underline decoration-gold-500/30 ${raised ? 'text-gold-300' : ''}`}>{kt.name}</a>
                      </td>
                      <td className="p-2 text-abyss-300">{kt.lead.join('/')}</td>
                      <td className="p-2 text-center text-abyss-300">{kt.sf}</td>
                      <td className={`p-2 text-right font-semibold ${raised ? 'text-gold-400' : 'text-abyss-300'}`}>{v.value}</td>
                      <td className="p-2 text-right">{v.at}</td>
                      {!ranged && <td className="p-2 text-right">{v.pa ?? '–'}</td>}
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

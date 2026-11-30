import { useCharacterStore } from '../store/characterStore';
import { getProfessionPackage } from '../utils/apCalculator';
import ProfessionChoice from './ProfessionChoice';

export default function Spells() {
  const character = useCharacterStore(s => s.character);
  const pkg = getProfessionPackage(character);
  const spells = pkg?.spells ?? [];

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">✧</span> Schritt 8: Zauber & Liturgien
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Zauber, Rituale, Zaubertricks, Liturgien und Zeremonien aus dem Professionspaket (im AP-Wert der Profession enthalten).
      </p>
      {!pkg ? (
        <p className="text-abyss-300 text-sm italic">Bitte zuerst eine Profession wählen.</p>
      ) : (
        <>
          {pkg.profession.spellChoices && (
            <div className="space-y-2 mb-4">
              {pkg.profession.spellChoices.map((c, i) => (
                <ProfessionChoice key={i} choiceKey={`spell:${i}`} count={c.count} value={c.value} options={c.options} label={pkg.profession.name} />
              ))}
            </div>
          )}
          {spells.length === 0 ? (
            <p className="text-abyss-300 text-sm italic">Das Paket von {pkg.profession.name} enthält keine Zauber oder Liturgien.</p>
          ) : (
            <table className="w-full text-sm text-abyss-100">
              <thead>
                <tr className="font-cinzel text-xs text-gold-400 text-left border-b border-gold-500/30">
                  <th className="p-2">Name</th><th className="p-2">Art</th><th className="p-2 text-right">FW</th>
                </tr>
              </thead>
              <tbody>
                {spells.map(sp => (
                  <tr key={sp.name} className="border-b border-gold-500/10">
                    <td className="p-2">{sp.url ? <a href={sp.url} target="_blank" rel="noreferrer" className="text-gold-300 underline decoration-gold-500/30">{sp.name} ↗</a> : sp.name}</td>
                    <td className="p-2 text-abyss-300">{sp.kind ?? '–'}</td>
                    <td className="p-2 text-right font-semibold text-gold-400">{sp.value ?? '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </>
      )}
    </div>
  );
}

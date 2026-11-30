import { useCharacterStore } from '../store/characterStore';
import { getChoice } from '../utils/apCalculator';

// Auswahl aus dem Professionspaket („eine der folgenden … 12: A, B, C“), gespeichert unter `choiceKey`
export default function ProfessionChoice({ choiceKey, count, value, options, label }: {
  choiceKey: string; count: number; value: number | null; options: { name: string; url?: string }[]; label: string;
}) {
  const character = useCharacterStore(s => s.character);
  const setChoice = useCharacterStore(s => s.setProfessionChoice);
  const chosen = getChoice(character, choiceKey, options.map(o => o.name), count);
  const toggle = (name: string) => setChoice(choiceKey, chosen.includes(name) ? chosen.filter(n => n !== name) : [...chosen, name].slice(-count));

  return (
    <fieldset className="p-3 rounded-lg bg-abyss-700/40 border border-gold-500/20">
      <legend className="px-1 text-sm text-abyss-100">
        {label}: {count === 1 ? 'eine' : count} Auswahl{value !== null ? ` auf ${value}` : ''}
        <span className={`ml-2 text-xs ${chosen.length === count ? 'text-green-400/80' : 'text-gold-400'}`}>({chosen.length}/{count} gewählt)</span>
      </legend>
      <div className="flex flex-wrap gap-2 mt-1">
        {options.map(o => (
          <label key={o.name} className={`flex items-center gap-1.5 px-2 py-1 rounded text-sm border cursor-pointer ${
            chosen.includes(o.name) ? 'bg-gold-500/20 border-gold-400 text-gold-300' : 'bg-abyss-800/60 border-abyss-400/30 text-abyss-200 hover:border-gold-500/50'
          }`}>
            <input type={count === 1 ? 'radio' : 'checkbox'} name={choiceKey} checked={chosen.includes(o.name)} onChange={() => toggle(o.name)} className="accent-gold-400" />
            {o.name}
            {o.url && <a href={o.url} target="_blank" rel="noreferrer" onClick={e => e.stopPropagation()} className="text-gold-400/70 hover:text-gold-300" aria-label={`${o.name} im Wiki`}>↗</a>}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

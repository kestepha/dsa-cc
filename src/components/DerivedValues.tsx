import { useCharacterStore } from '../store/characterStore';
import { DERIVED_VALUES } from '../data/derivedValues';
import { getDerivedValues } from '../utils/apCalculator';

export default function DerivedValues() {
  const character = useCharacterStore(s => s.character);
  const values = getDerivedValues(character);

  return (
    <div className="dark-panel">
      <h3 className="subsection-title">Basiswerte</h3>
      <ul className="text-sm divide-y divide-gold-500/10">
        {DERIVED_VALUES.map(d => (
          <li key={d.key} className="relative group flex items-center justify-between gap-2 py-1">
            <span className="flex items-center gap-1.5 text-abyss-100">
              {d.name} <span className="text-abyss-300 text-xs">({d.key})</span>
              <button
                type="button"
                aria-label={`${d.name}: Erklärung`}
                aria-describedby={`basiswert-${d.key}`}
                className="w-4 h-4 rounded-full border border-gold-500/40 text-[10px] leading-none text-gold-400 hover:border-gold-400 focus:outline-none focus:border-gold-400"
              >
                i
              </button>
            </span>
            <span className="font-cinzel font-semibold text-gold-400">{values[d.key] ?? '–'}</span>
            <span
              id={`basiswert-${d.key}`}
              role="tooltip"
              className="invisible opacity-0 group-hover:visible group-hover:opacity-100 group-focus-within:visible group-focus-within:opacity-100 transition-opacity absolute z-30 left-0 right-0 top-full mt-1 p-2 rounded border border-gold-500/40 bg-abyss-800 shadow-gold text-xs text-abyss-100"
            >
              {d.info || <span className="italic text-abyss-300">Beschreibung folgt.</span>}
              <span className="block mt-1 text-abyss-300">Formel: {d.formula}</span>
            </span>
          </li>
        ))}
      </ul>
      {!character.speciesChoice.speciesId && (
        <p className="text-xs text-abyss-300 italic mt-2">LE, SK, ZK und GS erscheinen nach der Wahl der Spezies.</p>
      )}
    </div>
  );
}

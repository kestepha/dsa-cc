import { useCharacterStore } from '../store/characterStore';
import { PROPERTY_KEYS, PROPERTY_NAMES } from '../types/character';

export default function PropertyBar() {
  const properties = useCharacterStore(s => s.character.properties);

  return (
    <dl aria-label="Eigenschaften" className="grid grid-cols-4 sm:grid-cols-8 gap-1.5 flex-1">
      {PROPERTY_KEYS.map(key => (
        <div
          key={key}
          title={PROPERTY_NAMES[key]}
          className="flex items-center justify-center gap-x-2 rounded border border-gold-500/30 bg-abyss-800/60 px-2 py-1 font-cinzel"
        >
          <dt className="text-xs text-abyss-200">
            <span aria-hidden="true">{key}</span>
            <span className="sr-only">{PROPERTY_NAMES[key]}</span>
          </dt>
          <dd className="text-xl leading-tight font-bold text-gold-300">{properties[key]}</dd>
        </div>
      ))}
    </dl>
  );
}

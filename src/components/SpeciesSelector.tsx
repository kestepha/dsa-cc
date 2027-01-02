import { useCharacterStore } from '../store/characterStore';
import { ERFAHRUNGSGRADE } from '../data/erfahrungsgrade';
import { SPECIES } from '../data/species';
import { getPropertyMax, getSpeciesChoices, getSpeciesMods, getTraitCost } from '../utils/apCalculator';
import { traitLabel } from './ProfessionDetails';
import { PROPERTY_NAMES, type PropertyKey } from '../types/character';

export default function SpeciesSelector() {
  const character = useCharacterStore(s => s.character);
  const setSpecies = useCharacterStore(s => s.setSpecies);
  const setSpeciesChoice = useCharacterStore(s => s.setSpeciesChoice);

  const speciesId = character.speciesChoice.speciesId;
  const choices = speciesId ? getSpeciesChoices(speciesId) : [];
  const speciesMods = getSpeciesMods(speciesId, character.speciesChoice.propertyChoices);
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId)!;

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">🐉</span> Schritt 2: Spezies wählen
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Die Spezies bestimmt die Höchstwerte der Eigenschaften, automatische Vor- und Nachteile sowie die verfügbaren Kulturen.
        Automatische Vor- und Nachteile sind in den AP der Spezies enthalten; Eigenschaftspunkte kaufst du in Schritt 5.
      </p>

      <div role="radiogroup" aria-label="Spezies" className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-4">
        {SPECIES.map(sp => {
          const isActive = speciesId === sp.id;
          return (
            <div
              key={sp.id}
              role="radio"
              aria-checked={isActive}
              tabIndex={0}
              onClick={() => setSpecies(sp.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setSpecies(sp.id); } }}
              className={isActive ? 'selection-card-active' : 'selection-card'}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 rounded-full border-2 ${isActive ? 'bg-gold-400 border-gold-400' : 'border-gold-500/50'}`} />
                  <span className="font-cinzel font-bold text-gold-300">{sp.name}</span>
                </div>
                <span className="ap-badge whitespace-nowrap">{sp.apCost} AP</span>
              </div>
              <p className="text-xs text-abyss-200 mb-2">{sp.description}</p>
              <div className="space-y-1 text-xs">
                <div className="text-abyss-100">
                  LE-Grundwert: <span className="text-gold-400">{sp.leGrundwert}</span> |
                  SK: <span className="text-gold-400">{sp.skGrundwert}</span> |
                  ZÄ: <span className="text-gold-400">{sp.zaGrundwert}</span> |
                  GS: <span className="text-gold-400">{sp.geGrundwert}</span>
                </div>
                <div className="text-abyss-100">
                  Höchstwerte der Eigenschaften:
                  <div className="flex flex-wrap gap-1 mt-0.5">
                    {sp.propertyMods.map((mod, i) => (
                      <span key={i} className="px-1.5 py-0.5 rounded bg-abyss-600/40 break-words">
                        {/* \u200B lets long choice lists like MU/KL/IN/… break after a slash */}
                        {mod.property === 'CHOICE' ? mod.choices?.join('/\u200B') : mod.property} {mod.value > 0 ? '+' : ''}{mod.value}
                      </span>
                    ))}
                  </div>
                </div>
                {([['vorteil', 'Vorteile', 'text-green-400/80'], ['nachteil', 'Nachteile', 'text-red-400/80']] as const).map(([kind, label, color]) => {
                  const traits = sp.automaticTraits.filter(t => t.id.startsWith(kind));
                  return traits.length > 0 && (
                    <div key={kind} className={color}>
                      {label}: {traits.map(t => `${traitLabel(t)} (${kind === 'nachteil' ? '-' : ''}${getTraitCost(t)} AP)`).join(', ')}
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Species Property Choices */}
      {choices.length > 0 && (
        <div className="mt-4 p-4 bg-abyss-700/40 rounded-lg border border-gold-500/20">
          <h4 className="subsection-title">Spezies-Entscheidungen</h4>
          <p className="text-abyss-200 text-xs mb-3">
            Wähle, bei welcher Eigenschaft sich der Höchstwert ändert. Der Wert selbst bleibt gleich; Punkte kosten in Schritt 5 AP.
          </p>
          {choices.map(choice => {
            const currentChoice = character.speciesChoice.propertyChoices[choice.choiceKey] ?? choice.options[0];
            return (
              <div key={choice.choiceKey} className="mb-3">
                <label className="block text-sm text-abyss-100 mb-1">
                  Höchstwert {choice.value > 0 ? 'erhöhen' : 'senken'} um {choice.value > 0 ? '+' : ''}{choice.value}:
                </label>
                <div className="flex flex-wrap gap-2">
                  {choice.options.map(opt => (
                    <button
                      key={opt}
                      onClick={() => setSpeciesChoice(choice.choiceKey, opt as PropertyKey)}
                      className={`px-3 py-1.5 rounded text-sm font-cinzel transition-all ${
                        currentChoice === opt
                          ? 'bg-gold-500/30 text-gold-300 border border-gold-400'
                          : 'bg-abyss-600/50 text-abyss-200 border border-abyss-400/30 hover:border-gold-500/50'
                      }`}
                    >
                      {PROPERTY_NAMES[opt]} ({opt})
                    </button>
                  ))}
                </div>
              </div>
            );
          })}

          {/* Show resulting maximums */}
          <div className="gold-divider" />
          <div className="text-xs text-abyss-200">
            <span className="font-cinzel text-gold-400">Höchstwerte beim Erfahrungsgrad {eg.name}:</span>
            <div className="flex flex-wrap gap-3 mt-2">
              {(Object.entries(speciesMods) as [PropertyKey, number][]).map(([key, mod]) => (
                <span key={key} className={`px-2 py-0.5 rounded ${mod !== 0 ? (mod > 0 ? 'bg-green-900/30 text-green-400' : 'bg-red-900/30 text-red-400') : 'bg-abyss-600/30 text-abyss-200'}`}>
                  {key}: {getPropertyMax(eg.maxProperty, mod)} {mod !== 0 && `(${mod > 0 ? '+' : ''}${mod})`}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

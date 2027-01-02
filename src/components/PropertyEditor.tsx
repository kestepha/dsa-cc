import { useCharacterStore } from '../store/characterStore';
import { PROPERTY_KEYS, PROPERTY_NAMES } from '../types/character';
import { BASE_PROPERTY_VALUE, START_PROPERTY_POINTS, canIncreaseProperty, canDecreaseProperty, getPropertyCostFromBase, getPropertyMax, getSpeciesMods } from '../utils/apCalculator';
import { ERFAHRUNGSGRADE } from '../data/erfahrungsgrade';

export default function PropertyEditor() {
  const character = useCharacterStore(s => s.character);
  const increaseProperty = useCharacterStore(s => s.increaseProperty);
  const decreaseProperty = useCharacterStore(s => s.decreaseProperty);
  const getAPBreakdown = useCharacterStore(s => s.getAPBreakdown);

  const speciesMods = getSpeciesMods(character.speciesChoice.speciesId, character.speciesChoice.propertyChoices);
  const breakdown = getAPBreakdown();
  const eg = ERFAHRUNGSGRADE.find(e => e.id === character.erfahrungsgradId);

  if (!character.speciesChoice.speciesId) {
    return (
      <div className="dark-panel opacity-60">
        <h3 className="section-title flex items-center gap-2">
          <span className="text-gold-400">📊</span> Schritt 5: Eigenschaften verteilen
        </h3>
        <p className="text-abyss-300 text-sm italic">Bitte zuerst eine Spezies wählen, um Eigenschaften zu verteilen.</p>
      </div>
    );
  }

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">📊</span> Schritt 5: Eigenschaften verteilen
      </h3>
      <p className="text-abyss-200 text-sm mb-2">
        Verteile Eigenschaftspunkte auf die acht Eigenschaften. Jede startet bei {BASE_PROPERTY_VALUE};
        die Spezies ändert nur den Höchstwert, auch dieser Punkt kostet AP. Jeder Punkt bis 14 kostet <span className="text-gold-400">15 AP</span>, darüber steigt der Preis
        (15→<span className="text-gold-400">30 AP</span>, 16→<span className="text-gold-400">45 AP</span>, etc.).
      </p>
      <p className="text-abyss-200 text-sm mb-4">
        Eigenschaftssumme: <span className={`font-bold ${breakdown.propertySum > breakdown.maxPropertySum ? 'text-red-400' : 'text-gold-400'}`}>
          {breakdown.propertySum} / {breakdown.maxPropertySum}
        </span>
        {' '}(davon {START_PROPERTY_POINTS} kostenlose Startpunkte)
        {eg && <> | Max. Wert: <span className="text-gold-400">{eg.maxProperty}</span>, verschoben um die Spezies-Modifikation</>}
      </p>

      <div className="space-y-3">
        {PROPERTY_KEYS.map(key => {
          const value = character.properties[key];
          const mod = speciesMods[key];
          const diff = value - BASE_PROPERTY_VALUE;
          const increaseCheck = canIncreaseProperty(key, character);
          const decreaseCheck = canDecreaseProperty(key, character);
          const totalCost = getPropertyCostFromBase(value);
          const nextCostUp = getPropertyCostFromBase(value + 1) - totalCost;
          const nextCostDown = getPropertyCostFromBase(value - 1) - totalCost;
          const maxValue = eg ? getPropertyMax(eg.maxProperty, mod) : undefined;
          const isAtMax = maxValue !== undefined && value >= maxValue;

          return (
            <div key={key} className="flex flex-wrap md:flex-nowrap items-center gap-2 md:gap-3 p-3 rounded-lg bg-abyss-800/50 border border-gold-500/10 hover:border-gold-500/30 transition-all">
              {/* Property Name: below md it fills the first line together with the maximum (5rem + gap) */}
              <div className="w-[calc(100%-5.5rem)] md:w-36 flex-shrink-0">
                <div className="font-cinzel font-bold text-gold-300 text-sm">{key}</div>
                <div className="text-xs text-abyss-300">{PROPERTY_NAMES[key]}</div>
              </div>

              {/* Maximum with the species mod */}
              <div className="w-20 text-right md:text-left text-xs text-abyss-200 flex-shrink-0">
                Max: <span className="text-gold-400">{maxValue ?? '–'}</span>
                {mod !== 0 && <span className={mod > 0 ? 'text-green-400' : 'text-red-400'}> ({mod > 0 ? '+' : ''}{mod})</span>}
              </div>

              {/* Decrease Button */}
              <button
                onClick={() => decreaseProperty(key)}
                disabled={!decreaseCheck.allowed}
                className={`property-btn-decrease ${!decreaseCheck.allowed ? 'opacity-30 cursor-not-allowed' : ''}`}
                title={decreaseCheck.reason || `Senken (gibt ${Math.abs(nextCostDown)} AP)`}
              >
                −
              </button>

              {/* Value Display */}
              <div className={`w-12 text-center font-cinzel font-bold text-2xl ${
                isAtMax ? 'text-red-400' : diff > 0 ? 'text-gold-400' : 'text-abyss-100'
              }`}>
                {value}
              </div>

              {/* Increase Button */}
              <button
                onClick={() => increaseProperty(key)}
                disabled={!increaseCheck.allowed}
                className={`property-btn-increase ${!increaseCheck.allowed ? 'opacity-30 cursor-not-allowed' : ''}`}
                title={increaseCheck.reason || `Steigern (kostet ${nextCostUp} AP)`}
              >
                +
              </button>

              {/* Diff indicator */}
              <div className="hidden md:block w-16 text-xs flex-shrink-0">
                {diff > 0 && <span className="text-green-400">(+{diff})</span>}
              </div>

              {/* AP cost and next step: stacked at the right edge below md */}
              <div className="ml-auto flex flex-col items-end gap-1 md:contents">
                <div className="md:w-20 text-xs flex-shrink-0">
                  <span className="ap-badge">{totalCost} AP</span>
                </div>
                <div className="text-xs text-abyss-300 flex-shrink-0">
                  {increaseCheck.allowed && <span>→+1: {nextCostUp} AP</span>}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Property Sum Warning */}
      {breakdown.propertySum > breakdown.maxPropertySum && (
        <div className="mt-4 p-3 rounded-lg bg-red-900/20 border border-red-500/30 text-red-300 text-sm">
          ⚠ Eigenschaftssumme überschreitet das Maximum von {breakdown.maxPropertySum}! Senke Eigenschaften, um fortzufahren.
        </div>
      )}

    </div>
  );
}

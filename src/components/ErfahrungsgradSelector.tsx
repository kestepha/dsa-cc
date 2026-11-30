import { useCharacterStore } from '../store/characterStore';
import { ERFAHRUNGSGRADE, MAX_ADVANTAGE_AP, MAX_DISADVANTAGE_AP, MAX_UNSPENT_AP } from '../data/erfahrungsgrade';

export default function ErfahrungsgradSelector() {
  const erfahrungsgradId = useCharacterStore(s => s.character.erfahrungsgradId);
  const setErfahrungsgrad = useCharacterStore(s => s.setErfahrungsgrad);
  const fatePoints = ERFAHRUNGSGRADE.find(e => e.id === erfahrungsgradId)?.fatePoints;

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">⚔</span> Schritt 1: Erfahrungsgrad wählen
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Der Erfahrungsgrad legt das AP-Konto fest und begrenzt während der Heldenerschaffung die Höchstwerte von
        Eigenschaften, Fertigkeiten und Kampftechniken, die Eigenschaftssumme sowie die Zahl der Zauber und Liturgien.
        Nach der Erschaffung gelten diese Höchstwerte nicht mehr.
      </p>

      <div role="radiogroup" aria-label="Erfahrungsgrad" className="grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-3 mb-4">
        {ERFAHRUNGSGRADE.map(eg => {
          const isActive = erfahrungsgradId === eg.id;
          const limits: [string, number][] = [
            ['Eigenschaft', eg.maxProperty],
            ['Fertigkeit', eg.maxSkill],
            ['Kampftechnik', eg.maxCombatTechnique],
            ['Eigenschaftssumme', eg.maxPropertySum],
            ['Zauber / Liturgien', eg.maxSpells],
            ['davon Fremdzauber', eg.maxForeignSpells],
          ];
          return (
            <div
              key={eg.id}
              role="radio"
              aria-checked={isActive}
              tabIndex={0}
              onClick={() => setErfahrungsgrad(eg.id)}
              onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setErfahrungsgrad(eg.id); } }}
              className={isActive ? 'selection-card-active' : 'selection-card'}
            >
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
                <div className="flex items-center gap-2">
                  <div className={`w-3 h-3 shrink-0 rounded-full border-2 ${isActive ? 'bg-gold-400 border-gold-400' : 'border-gold-500/50'}`} />
                  <span className="font-cinzel font-bold text-gold-300">{eg.name}</span>
                </div>
                <span className="ap-badge shrink-0 whitespace-nowrap">{eg.ap.toLocaleString('de-DE')} AP</span>
              </div>
              <div className="text-xs text-abyss-300 mb-1">Höchstwerte bei der Erschaffung:</div>
              <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-xs text-abyss-100">
                {limits.map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt>{label}</dt>
                    <dd className="text-right text-gold-400 whitespace-nowrap">{value}</dd>
                  </div>
                ))}
              </dl>
            </div>
          );
        })}
      </div>

      <div className="p-3 rounded-lg bg-abyss-700/30 border border-gold-500/10 text-xs text-abyss-200 space-y-1">
        <div className="font-cinzel text-gold-400">Für alle Erfahrungsgrade gilt:</div>
        <div>Jeder Held startet mit <span className="text-gold-400">{fatePoints} Schicksalspunkten</span> (Vor- und Nachteile können das ändern).</div>
        <div>Höchstens <span className="text-gold-400">{MAX_ADVANTAGE_AP} AP</span> für Vorteile und höchstens <span className="text-gold-400">{MAX_DISADVANTAGE_AP} AP</span> aus Nachteilen.</div>
        <div>Das AP-Konto darf während der Erschaffung ins Minus gehen, muss am Ende aber bei 0 oder darüber liegen. Bis zu <span className="text-gold-400">{MAX_UNSPENT_AP} AP</span> dürfen übrig bleiben.</div>
      </div>
    </div>
  );
}

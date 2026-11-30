import { useCharacterStore } from '../store/characterStore';
import { MAX_ADVANTAGE_AP, MAX_DISADVANTAGE_AP } from '../data/erfahrungsgrade';
import { calculateAPBreakdown } from '../utils/apCalculator';
import TraitSection from './TraitSection';

export default function VorNachteile() {
  const character = useCharacterStore(s => s.character);
  const breakdown = calculateAPBreakdown(character);

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">⚖</span> Schritt 10: Vor- & Nachteile
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Höchstens <span className="text-gold-400">{MAX_ADVANTAGE_AP} AP</span> für Vorteile (gewählt: {breakdown.advantages} AP) und höchstens{' '}
        <span className="text-gold-400">{MAX_DISADVANTAGE_AP} AP</span> aus Nachteilen (gewählt: {breakdown.disadvantages} AP).
        Empfohlen sind die typischen Vor- und Nachteile der Kultur und die empfohlenen der Profession; prüfbare Voraussetzungen werden automatisch kontrolliert.
      </p>
      <TraitSection kind="vorteil" title="Vorteile" />
      <TraitSection kind="nachteil" title="Nachteile" />
    </div>
  );
}

import { useCharacterStore } from '../store/characterStore';
import { getProfessionPackage } from '../utils/apCalculator';
import ProfessionChoice from './ProfessionChoice';
import TraitSection from './TraitSection';

export default function Sonderfertigkeiten() {
  const pkg = getProfessionPackage(useCharacterStore(s => s.character));
  const profession = pkg?.profession;
  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">✦</span> Schritt 11: Sonderfertigkeiten
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Alle Sonderfertigkeiten aus dem Regel-Wiki, nach Bereichen getrennt. Empfohlen sind die Sonderfertigkeiten der gewählten Profession; die Paket-SF der Profession sind bereits eingetragen.
      </p>
      {profession?.specChoice && (
        <div className="mb-4">
          <ProfessionChoice choiceKey="spec" count={1} value={null} options={profession.specChoice.map(name => ({ name }))} label={`${profession.name}: Fertigkeitsspezialisierung`} />
        </div>
      )}
      {!!pkg?.traitChoice.length && (
        <div className="mb-4">
          <ProfessionChoice choiceKey="trait" count={1} value={null} options={pkg.traitChoice} label={`${pkg.profession.name}: Sonderfertigkeit`} />
          {pkg.profession.id === 'haremswaechter' && <p className="mt-1 text-xs text-abyss-300">Finte I verlangt GE 13, Wuchtschlag I KK 13; die Wahl hebt den Wert an, falls er niedriger ist.</p>}
        </div>
      )}
      <TraitSection kind="allgemein" title="Allgemeine Sonderfertigkeiten" />
      <TraitSection kind="kampf" title="Kampfsonderfertigkeiten" />
      <TraitSection kind="magisch" title="Magische Sonderfertigkeiten" />
      <TraitSection kind="karmal" title="Klerikale Sonderfertigkeiten" />
    </div>
  );
}

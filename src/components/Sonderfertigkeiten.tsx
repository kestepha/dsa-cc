import TraitSection from './TraitSection';

export default function Sonderfertigkeiten() {
  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">✦</span> Schritt 11: Sonderfertigkeiten
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Alle Sonderfertigkeiten aus dem Regel-Wiki, nach Bereichen getrennt. Empfohlen sind die Sonderfertigkeiten der gewählten Profession; die Paket-SF der Profession sind bereits eingetragen.
      </p>
      <TraitSection kind="allgemein" title="Allgemeine Sonderfertigkeiten" />
      <TraitSection kind="kampf" title="Kampfsonderfertigkeiten" />
      <TraitSection kind="magisch" title="Magische Sonderfertigkeiten" />
      <TraitSection kind="karmal" title="Klerikale Sonderfertigkeiten" />
    </div>
  );
}

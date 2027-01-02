import { useRef, useState } from 'react';
import { useCharacterStore } from './store/characterStore';
import ErfahrungsgradSelector from './components/ErfahrungsgradSelector';
import SpeciesSelector from './components/SpeciesSelector';
import CultureSelector from './components/CultureSelector';
import ProfessionSelector from './components/ProfessionSelector';
import PropertyEditor from './components/PropertyEditor';
import PropertyBar from './components/PropertyBar';
import APCostSummary from './components/APCostSummary';
import TalentList from './components/TalentList';
import DerivedValues from './components/DerivedValues';
import VorNachteile from './components/VorNachteile';
import Sonderfertigkeiten from './components/Sonderfertigkeiten';
import CombatTechniques from './components/CombatTechniques';
import Spells from './components/Spells';
import Languages from './components/Languages';
import { exportCharacter, getSpellsTitle, isValidCharacter, migrateCharacter } from './utils/apCalculator';

const STEPS = [
  { title: 'Erfahrungsgrad', icon: '⚔' },
  { title: 'Spezies', icon: '🐉' },
  { title: 'Kultur', icon: '🏰' },
  { title: 'Profession', icon: '⚒' },
  { title: 'Eigenschaften', icon: '📊' },
  { title: 'Talente', icon: '📜' },
  { title: 'Kampftechniken', icon: '🗡' },
  { title: '', icon: '✧' }, // Name je nach Held: getSpellsTitle
  { title: 'Sprachen & Schriften', icon: '✒' },
  { title: 'Vor- & Nachteile', icon: '⚖' },
  { title: 'Sonderfertigkeiten', icon: '✦' },
];

const SPELLS_STEP = 7;

// Knöpfe im Kopfbereich: bis `lg` nur das Symbol (44 px Tippfläche), darüber mit Text
const HEADER_BTN = 'flex items-center justify-center w-11 h-11 !p-0 text-lg lg:w-auto lg:h-auto lg:!px-6 lg:!py-2.5 lg:text-xs';

function App() {
  const currentStep = useCharacterStore(s => s.currentStep);
  const setStep = useCharacterStore(s => s.setStep);
  const character = useCharacterStore(s => s.character);
  const setName = useCharacterStore(s => s.setName);
  const resetCharacter = useCharacterStore(s => s.resetCharacter);
  const loadCharacter = useCharacterStore(s => s.loadCharacter);
  const getAPBreakdown = useCharacterStore(s => s.getAPBreakdown);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showAPSummary, setShowAPSummary] = useState(false);
  const [showSidebar, setShowSidebar] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);

  const breakdown = getAPBreakdown();
  const spellsTitle = getSpellsTitle(character);
  const visibleSteps = STEPS.map((_, i) => i).filter(i => i !== SPELLS_STEP || spellsTitle);
  const previousStep = visibleSteps.filter(i => i < currentStep).pop();
  const nextStep = visibleSteps.find(i => i > currentStep);

  const handleReset = () => {
    if (window.confirm('Neuen Helden beginnen? Nicht gespeicherte Änderungen gehen verloren.')) resetCharacter();
  };

  const handleExport = () => {
    const data = exportCharacter(character);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${character.name || 'held'}_dsa_character.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);

    const reader = new FileReader();
    reader.onload = (evt) => {
      try {
        const data = migrateCharacter(JSON.parse(evt.target?.result as string));
        if (!isValidCharacter(data)) {
          throw new Error('Ungültiges Character-Format');
        }
        loadCharacter(data);
        setStep(0);
      } catch (err) {
        setImportError(err instanceof Error ? err.message : 'Fehler beim Laden der Datei');
      }
    };
    reader.readAsText(file);
    // Reset input so same file can be re-imported
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div className="min-h-screen bg-dark-gradient">
      {/* Header */}
      <header className="bg-abyss-900/80 backdrop-blur-md border-b-2 border-gold-500/30 sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-3 min-w-0">
              <div className="hidden sm:block text-3xl animate-shimmer">⚜</div>
              <div>
                <h1 className="font-decorative text-[clamp(0.75rem,3.75vw,1rem)] sm:text-2xl md:text-3xl text-gold-400 sm:tracking-wider">
                  Heldenerschaffung
                </h1>
                <p className="hidden sm:block font-lora text-xs text-abyss-200 tracking-wide">
                  Das Schwarze Auge — Charaktererschaffungstool
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 sm:gap-2 flex-shrink-0">
              <button onClick={() => setShowExportModal(true)} aria-label="Speichern" title="Held speichern" className={`fantasy-btn ${HEADER_BTN}`}>
                <span aria-hidden="true">💾</span><span className="hidden lg:inline lg:ml-1.5">Speichern</span>
              </button>
              <button onClick={() => fileInputRef.current?.click()} aria-label="Laden" title="Held laden" className={`fantasy-btn-outline ${HEADER_BTN}`}>
                <span aria-hidden="true">📂</span><span className="hidden lg:inline lg:ml-1.5">Laden</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleImport}
                className="hidden"
              />
              <button onClick={handleReset} aria-label="Neu" title="Neuen Helden beginnen" className={`fantasy-btn-danger ${HEADER_BTN}`}>
                <span aria-hidden="true">🗑</span><span className="hidden lg:inline lg:ml-1.5">Neu</span>
              </button>
            </div>
          </div>
          <div className="relative flex flex-col sm:flex-row gap-1.5 mt-3">
            <PropertyBar />
            <button
              onClick={() => setShowAPSummary(!showAPSummary)}
              aria-expanded={showAPSummary}
              aria-controls="ap-bilanz"
              title={showAPSummary ? 'AP-Bilanz ausblenden' : 'AP-Bilanz anzeigen'}
              className={`flex items-center justify-center gap-2 rounded border border-gold-500/50 px-3 py-1 font-cinzel text-sm font-semibold whitespace-nowrap hover:bg-gold-500/10 hover:border-gold-400 ${
                breakdown.remaining < 0 ? 'text-red-400' : 'text-gold-400'
              }`}
            >
              AP {breakdown.total}/{breakdown.maxAP}
              <span aria-hidden="true" className={`transition-transform ${showAPSummary ? 'rotate-180' : ''}`}>▾</span>
            </button>
            <div
              id="ap-bilanz"
              hidden={!showAPSummary}
              className="absolute right-0 top-full mt-5 w-80 max-w-full max-h-[calc(100vh-15rem)] sm:max-h-[calc(100vh-10rem)] overflow-y-auto rounded-lg bg-abyss-800"
            >
              <APCostSummary />
            </div>
          </div>
        </div>
      </header>

      <div className="max-w-7xl mx-auto px-4 py-4">
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Sidebar: left on large screens, toggleable on small ones */}
          <div className="w-full lg:w-72 flex-shrink-0">
            <div className="lg:sticky lg:top-36 lg:max-h-[calc(100vh-10rem)] lg:overflow-y-auto space-y-4">
              <div className="dark-panel">
                <label htmlFor="held-name" className="subsection-title block">Name des Helden</label>
                <input
                  id="held-name"
                  type="text"
                  value={character.name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Name eingeben..."
                  className="w-full bg-abyss-900/50 border border-gold-500/30 rounded px-4 py-2 text-parchment-100 font-lora placeholder-abyss-300 focus:outline-none focus:border-gold-400 focus:shadow-gold transition-all"
                />
              </div>
              <button
                onClick={() => setShowSidebar(!showSidebar)}
                aria-expanded={showSidebar}
                aria-controls="sidebar"
                className="lg:hidden fantasy-btn-outline w-full"
              >
                Basiswerte <span aria-hidden="true" className={`inline-block transition-transform ${showSidebar ? 'rotate-180' : ''}`}>▾</span>
              </button>
              <div
                id="sidebar"
                className={`${showSidebar ? '' : 'hidden'} lg:block`}
              >
                <DerivedValues />
              </div>
            </div>
          </div>

          {/* Main Content */}
          <div className="flex-1 min-w-0">
            {/* Import Error */}
            {importError && (
              <div className="p-3 mb-4 rounded-lg bg-red-900/20 border border-red-500/30 text-red-300 text-sm">
                ⚠ Fehler beim Import: {importError}
              </div>
            )}

            {/* Step Navigation */}
            <div className="flex flex-wrap gap-2 mb-6">
              {STEPS.map((step, i) => visibleSteps.includes(i) && (
                <button
                  key={i}
                  onClick={() => setStep(i)}
                  className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm font-cinzel transition-all ${
                    currentStep === i
                      ? 'bg-gold-500/20 text-gold-300 border border-gold-400 shadow-gold'
                      : i < currentStep
                      ? 'bg-abyss-700/50 text-gold-400/70 border border-gold-500/20 hover:border-gold-500/40'
                      : 'bg-abyss-800/30 text-abyss-300 border border-abyss-500/20 hover:border-gold-500/20'
                  }`}
                >
                  <span>{step.icon}</span>
                  <span className="hidden sm:inline">{i === SPELLS_STEP ? spellsTitle : step.title}</span>
                  <span className="sm:hidden">{i + 1}</span>
                </button>
              ))}
            </div>

            {/* Step Content */}
            <div>
              {currentStep === 0 && <ErfahrungsgradSelector />}
              {currentStep === 1 && <SpeciesSelector />}
              {currentStep === 2 && <CultureSelector />}
              {currentStep === 3 && <ProfessionSelector />}
              {currentStep === 4 && <PropertyEditor />}
              {currentStep === 5 && <TalentList />}
              {currentStep === 6 && <CombatTechniques />}
              {currentStep === SPELLS_STEP && <Spells />}
              {currentStep === 8 && <Languages />}
              {currentStep === 9 && <VorNachteile />}
              {currentStep === 10 && <Sonderfertigkeiten />}
            </div>

            {/* Navigation Buttons */}
            <div className="flex justify-between mt-6">
              <button
                onClick={() => previousStep !== undefined && setStep(previousStep)}
                disabled={previousStep === undefined}
                className={`fantasy-btn-outline ${previousStep === undefined ? 'opacity-30 cursor-not-allowed' : ''}`}
              >
                ← Zurück
              </button>
              <button
                onClick={() => nextStep !== undefined && setStep(nextStep)}
                disabled={nextStep === undefined}
                className={`fantasy-btn ${nextStep === undefined ? 'opacity-30 cursor-not-allowed' : ''}`}
              >
                Weiter →
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Export Modal */}
      {showExportModal && (
        <div className="fixed inset-0 bg-abyss-950/80 backdrop-blur-sm z-50 flex items-center justify-center p-4" onClick={() => setShowExportModal(false)}>
          <div className="dark-panel max-w-lg w-full" onClick={e => e.stopPropagation()}>
            <h3 className="section-title">Charakter exportieren</h3>
            <p className="text-abyss-200 text-sm mb-4">
              Exportiere deinen Charakter als JSON-Datei, um ihn später wieder zu laden.
            </p>
            <pre className="bg-abyss-900 rounded-lg p-4 text-xs text-abyss-100 overflow-auto max-h-60 border border-abyss-600/30 mb-4">
              {exportCharacter(character)}
            </pre>
            <div className="flex flex-wrap gap-3">
              <button onClick={handleExport} className="fantasy-btn">
                ⬇ Als JSON-Datei herunterladen
              </button>
              <button onClick={() => setShowExportModal(false)} className="fantasy-btn-outline">
                Schließen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-gold-500/20 mt-8 py-4 text-center text-xs text-abyss-300">
        <p className="font-cinzel">DSA Heldenerschaffungstool — Das Schwarze Auge</p>
        <p className="font-lora mt-1">Basiert auf den Regeln des Regelwerks von Ulisses Spiele</p>
      </footer>
    </div>
  );
}

export default App;

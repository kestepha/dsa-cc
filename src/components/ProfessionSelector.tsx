import { useEffect, useMemo, useState } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { PROFESSIONS, PROFESSION_BY_ID } from '../data/professions';
import type { ProfessionCategory } from '../types/character';
import { canSelectProfession, canSelectVariant, getGradeVariant, getProfessionPackage, getUsualProfessions, isGraded, type ProfessionUsage } from '../utils/apCalculator';
import ProfessionDetails from './ProfessionDetails';

const CATEGORY_LABELS: Record<ProfessionCategory, { label: string; icon: string }> = {
  kämpfer: { label: 'Kämpfer', icon: '⚔' },
  ordensleute: { label: 'Ordensleute', icon: '✠' },
  profane: { label: 'Profane', icon: '⚒' },
  zauberer: { label: 'Zauberer', icon: '✦' },
  geweihte: { label: 'Geweihte', icon: '☀' },
};
const CATEGORIES: (ProfessionCategory | 'all')[] = ['all', 'kämpfer', 'ordensleute', 'profane', 'zauberer', 'geweihte'];

const USAGE_ORDER: (ProfessionUsage | undefined)[] = ['üblich', 'selten', 'sehr selten', undefined];
const usageClass = (usage: ProfessionUsage) => `border rounded px-1.5 py-0.5 ${usage === 'üblich' ? 'text-green-400/70 border-green-400/20' : 'text-abyss-200 border-abyss-400/30'}`;

export default function ProfessionSelector() {
  const character = useCharacterStore(s => s.character);
  const setProfession = useCharacterStore(s => s.setProfession);
  const setProfessionVariant = useCharacterStore(s => s.setProfessionVariant);
  const [category, setCategory] = useState<ProfessionCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [previewId, setPreviewId] = useState('');

  const usual = useMemo(() => getUsualProfessions(character.cultureId), [character.cultureId]);
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return PROFESSIONS.filter(p => (category === 'all' || p.category === category) && (!q || p.name.toLowerCase().includes(q)))
      .map(p => ({ p, check: canSelectProfession(character, p.id) }))
      .sort((a, b) => Number(b.check.allowed) - Number(a.check.allowed)
        || USAGE_ORDER.indexOf(usual.get(a.p.id)) - USAGE_ORDER.indexOf(usual.get(b.p.id)) || a.p.name.localeCompare(b.p.name, 'de'));
  }, [category, query, character, usual]);

  useEffect(() => {
    document.getElementById(`profession-${previewId}`)?.scrollIntoView({ block: 'nearest' });
  }, [previewId]);

  if (!character.speciesChoice.speciesId || !character.cultureId) {
    return (
      <div className="dark-panel opacity-60">
        <h3 className="section-title flex items-center gap-2">
          <span className="text-gold-400">⚒</span> Schritt 4: Profession wählen
        </h3>
        <p className="text-abyss-300 text-sm italic">Bitte zuerst Spezies und Kultur wählen.</p>
      </div>
    );
  }

  const pkg = getProfessionPackage(character);
  const preview = PROFESSION_BY_ID.get(previewId) ?? pkg?.profession;
  const graded = !!preview && isGraded(preview);
  const variant = graded ? getGradeVariant(character, preview) : undefined;
  const previewUsage = preview && usual.get(preview.id);
  const showsSelected = !!pkg && preview?.id === pkg.profession.id;
  const move = (e: React.KeyboardEvent) => {
    const i = list.findIndex(x => x.p.id === previewId);
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const next = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (next) setPreviewId(next.p.id);
    } else if (e.key === 'Enter' && previewId) {
      e.preventDefault();
      setProfession(previewId);
    }
  };

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">⚒</span> Schritt 4: Profession wählen
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Alle {PROFESSIONS.length} Professionen aus dem Regel-Wiki. Das Paket (Talente, Kampftechniken, Sonderfertigkeiten, Zauber/Liturgien, Sprachen-Budget)
        wird beim Wählen eingerechnet; Mindestwerte der Eigenschaften werden angehoben, Voraussetzungen als Vor-/Nachteile bzw. SF eingetragen.
        Beim Wechsel der Profession werden gekaufte Eigenschaftspunkte zurückgesetzt.
        {usual.size > 0 && ' Was in deiner Kultur üblich ist, steht oben.'}
      </p>

      <div className="flex flex-wrap gap-2 mb-3">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setCategory(cat)}
            className={`px-3 py-1.5 rounded text-sm font-cinzel transition-all ${
              category === cat ? 'bg-gold-500/20 text-gold-300 border border-gold-400' : 'bg-abyss-700/50 text-abyss-200 border border-abyss-400/30 hover:border-gold-500/50'
            }`}
          >
            {cat === 'all' ? 'Alle' : `${CATEGORY_LABELS[cat].icon} ${CATEGORY_LABELS[cat].label}`}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        <div>
          <input
            type="text"
            placeholder="Profession suchen …"
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={move}
            aria-controls="profession-list"
            className="w-full mb-2 bg-abyss-900/50 border border-gold-500/30 rounded px-4 py-2 text-parchment-100 font-lora placeholder-abyss-300 focus:outline-none focus:border-gold-400"
          />
          <ul id="profession-list" role="listbox" aria-label="Profession" tabIndex={0} onKeyDown={move}
            className="max-h-[28rem] overflow-y-auto rounded border border-gold-500/30 bg-abyss-800/60 focus:outline-none focus:border-gold-400">
            {list.length === 0 && <li className="px-3 py-2 text-sm text-abyss-300 italic">Keine Treffer.</li>}
            {list.map(({ p, check }) => {
              const selected = p.id === character.professionId;
              const usage = usual.get(p.id);
              return (
                <li
                  key={p.id}
                  id={`profession-${p.id}`}
                  role="option"
                  aria-selected={selected}
                  aria-disabled={!check.allowed}
                  onMouseEnter={() => setPreviewId(p.id)}
                  onClick={() => check.allowed && setProfession(p.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-1.5 text-sm ${check.allowed ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'} ${
                    p.id === previewId ? 'bg-gold-500/20 text-gold-300' : selected ? 'text-gold-300' : 'text-abyss-100'
                  }`}
                >
                  <span className="min-w-0">
                    {selected ? '✓ ' : ''}{p.name}
                    <span className="ml-1.5 text-[10px] text-abyss-300">{CATEGORY_LABELS[p.category].icon}</span>
                    {usage && <span className={`ml-1.5 text-[10px] ${usageClass(usage)}`}>{usage}</span>}
                    {!check.allowed && <span className="block text-[11px] text-abyss-300">{check.reason}</span>}
                  </span>
                  <span className="text-xs text-gold-400/80 whitespace-nowrap">{(isGraded(p) && getGradeVariant(character, p)?.apCost) || p.apCost} AP</span>
                </li>
              );
            })}
          </ul>
        </div>

        {preview ? (
          <div className={showsSelected ? 'selection-card-active cursor-default' : 'selection-card cursor-default'} aria-live="polite">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
              <span className="font-cinzel font-bold text-gold-300">{preview.name}</span>
              <span className="ap-badge whitespace-nowrap">{showsSelected ? pkg.apCost : variant?.apCost ?? preview.apCost} AP</span>
            </div>
            {graded && (
              <p className="mb-2 text-xs text-abyss-200">
                Paket: <span className="text-gold-400">{variant?.name ?? 'Erfahren'}</span> – richtet sich nach dem Erfahrungsgrad
                ({[`Erfahren ${preview.apCost}`, ...preview.variants!.map(v => `${v.name} ${v.apCost}`)].join(', ')} AP).
              </p>
            )}
            {showsSelected && preview.variants && !graded && (
              <label className="flex flex-wrap items-center gap-2 mb-2 text-xs text-abyss-200">
                Variante
                <select value={character.professionVariant} onChange={e => setProfessionVariant(e.target.value)}
                  className="bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100">
                  <option value="">Grundprofession ({preview.apCost} AP)</option>
                  {preview.variants.map(v => {
                    const check = canSelectVariant(character, v);
                    return <option key={v.id} value={v.id} disabled={!check.allowed}>{v.name} ({v.apCost} AP){check.reason ? ` – ${check.reason}` : ''}</option>;
                  })}
                </select>
              </label>
            )}
            <ProfessionDetails profession={preview} variant={showsSelected ? pkg.variant : variant} />
            <div className="flex flex-wrap gap-2 mt-2 text-xs">
              {previewUsage && <span className={usageClass(previewUsage)}>{previewUsage === 'üblich' ? 'Übliche Profession der Kultur' : `In der Kultur ${previewUsage}`}</span>}
              {showsSelected
                ? <span className="text-gold-400 border border-gold-500/30 rounded px-1.5 py-0.5">Ausgewählt</span>
                : <span className="text-abyss-300 italic">Vorschau – klicken oder Enter zum Auswählen</span>}
            </div>
          </div>
        ) : (
          <p className="text-abyss-300 text-sm italic">Fahre über eine Profession, um ihr Paket zu sehen.</p>
        )}
      </div>
    </div>
  );
}

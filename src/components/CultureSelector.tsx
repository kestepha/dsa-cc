import { useEffect, useRef, useState } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { CULTURES } from '../data/cultures';
import { SPECIES } from '../data/species';
import { CULTURE_DETAILS } from '../data/cultureDetails';

export default function CultureSelector() {
  const character = useCharacterStore(s => s.character);
  const setCultura = useCharacterStore(s => s.setCultura);
  const [open, setOpen] = useState(false);
  const [previewId, setPreviewId] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const close = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  useEffect(() => {
    if (open) document.getElementById(`kultur-${previewId}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, previewId]);

  const speciesId = character.speciesChoice.speciesId;
  const species = SPECIES.find(s => s.id === speciesId);

  if (!speciesId) {
    return (
      <div className="dark-panel opacity-60">
        <h3 className="section-title flex items-center gap-2">
          <span className="text-gold-400">🏰</span> Schritt 3: Kultur wählen
        </h3>
        <p className="text-abyss-300 text-sm italic">Bitte zuerst eine Spezies wählen.</p>
      </div>
    );
  }

  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, 'de');
  const available = CULTURES.filter(c => c.speciesIds.includes(speciesId));
  const isUsual = (id: string) => !!species?.usualCultures.includes(id);
  const groups = [
    { label: 'Übliche Kulturen', items: available.filter(c => isUsual(c.id)).sort(byName) },
    { label: 'Weitere Kulturen', items: available.filter(c => !isUsual(c.id)).sort(byName) },
  ].filter(g => g.items.length > 0);
  const ordered = groups.flatMap(g => g.items);

  const selected = available.find(c => c.id === character.cultureId);
  const preview = (open && available.find(c => c.id === previewId)) || selected;

  const openList = () => { setPreviewId(character.cultureId || ordered[0]?.id || ''); setOpen(true); };
  const close = () => { setOpen(false); buttonRef.current?.focus(); };
  const choose = (id: string) => { setCultura(id); close(); };

  const onListKeyDown = (e: React.KeyboardEvent) => {
    const i = ordered.findIndex(c => c.id === previewId);
    const move = (to: number) => { e.preventDefault(); setPreviewId(ordered[Math.max(0, Math.min(ordered.length - 1, to))].id); };
    if (e.key === 'ArrowDown') move(i + 1);
    else if (e.key === 'ArrowUp') move(i - 1);
    else if (e.key === 'Home') move(0);
    else if (e.key === 'End') move(ordered.length - 1);
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (previewId) choose(previewId); }
    else if (e.key === 'Escape') close();
    else if (e.key === 'Tab') setOpen(false);
  };

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">🏰</span> Schritt 3: Kultur wählen
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Die Kultur bestimmt die gesellschaftliche Herkunft des Helden. Für <span className="text-gold-400">{species?.name}</span> stehen{' '}
        {available.length} Kulturen zur Wahl; übliche Kulturen stehen oben.
      </p>

      {available.length === 0 ? (
        <p className="text-abyss-300 text-sm italic">Keine Kulturen für diese Spezies verfügbar.</p>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
          <div ref={rootRef} className="relative">
            <button
              ref={buttonRef}
              type="button"
              aria-haspopup="listbox"
              aria-expanded={open}
              onClick={() => (open ? setOpen(false) : openList())}
              onKeyDown={e => { if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); openList(); } }}
              className="w-full flex items-center justify-between gap-2 bg-abyss-900/50 border border-gold-500/30 rounded px-4 py-2 text-left font-cinzel text-parchment-100 hover:border-gold-500/60 focus:outline-none focus:border-gold-400 transition-all"
            >
              <span className={selected ? '' : 'text-abyss-400'}>{selected?.name ?? 'Kultur auswählen …'}</span>
              <span className={`text-gold-400 transition-transform ${open ? 'rotate-180' : ''}`}>▾</span>
            </button>

            {open && (
              <ul
                ref={listRef}
                role="listbox"
                tabIndex={-1}
                aria-label="Kultur"
                aria-activedescendant={previewId ? `kultur-${previewId}` : undefined}
                onKeyDown={onListKeyDown}
                className="absolute z-20 mt-1 w-full max-h-80 overflow-y-auto rounded border border-gold-500/40 bg-abyss-800 shadow-gold focus:outline-none"
              >
                {groups.map(g => (
                  <li key={g.label} role="presentation">
                    <div className="sticky top-0 bg-abyss-800 px-3 py-1 text-xs font-cinzel text-gold-400 border-b border-gold-500/20">{g.label}</div>
                    <ul role="presentation">
                      {g.items.map(c => (
                        <li
                          key={c.id}
                          id={`kultur-${c.id}`}
                          role="option"
                          aria-selected={c.id === character.cultureId}
                          onMouseEnter={() => setPreviewId(c.id)}
                          onClick={() => choose(c.id)}
                          className={`flex items-center justify-between gap-2 px-3 py-1.5 text-sm cursor-pointer ${
                            c.id === previewId ? 'bg-gold-500/20 text-gold-300' : 'text-abyss-100'
                          }`}
                        >
                          <span>{c.id === character.cultureId ? '✓ ' : ''}{c.name}</span>
                          <span className="text-xs text-gold-400/80 whitespace-nowrap">{c.apCost} AP</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {preview ? (
            <div className={preview.id === character.cultureId ? 'selection-card-active cursor-default' : 'selection-card cursor-default'} aria-live="polite">
              <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 mb-2">
                <span className="font-cinzel font-bold text-gold-300">{preview.name}</span>
                <span className="ap-badge whitespace-nowrap">{preview.apCost} AP</span>
              </div>
              <p className="text-xs text-abyss-200 mb-1">{preview.description}</p>
              <CultureInfo cultureId={preview.id} />
              <div className="flex flex-wrap gap-2 mt-2 text-xs">
                {isUsual(preview.id) && (
                  <span className="text-green-400/70 border border-green-400/20 rounded px-1.5 py-0.5">Übliche Kultur</span>
                )}
                {preview.id === character.cultureId
                  ? <span className="text-gold-400 border border-gold-500/30 rounded px-1.5 py-0.5">Ausgewählt</span>
                  : <span className="text-abyss-300 italic">Vorschau – klicken zum Auswählen</span>}
              </div>
            </div>
          ) : (
            <p className="text-abyss-300 text-sm italic">Öffne die Liste und fahre über eine Kultur, um eine Vorschau zu sehen.</p>
          )}
        </div>
      )}
    </div>
  );
}

function CultureInfo({ cultureId }: { cultureId: string }) {
  const info = CULTURE_DETAILS[cultureId];
  if (!info) return <p className="text-xs text-abyss-300 italic mt-2">Für diese Kultur gibt es keine Seite im Regel-Wiki.</p>;
  const pkg = Object.entries(info.packageTalents);

  return (
    <div className="mt-3 space-y-3 text-xs">
      {info.details.length > 0 && (
        <dl className="space-y-1.5">
          {info.details.map(d => (
            <div key={d.label}>
              <dt className="font-cinzel text-gold-400 inline">{d.label}: </dt>
              <dd className="inline text-abyss-100">{d.value}</dd>
              {d.items && (
                <ul className="ml-3 mt-0.5 space-y-0.5">
                  {d.items.map(i => (
                    <li key={i.label} className="text-abyss-100"><span className="italic text-abyss-200">{i.label}:</span> {i.value}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </dl>
      )}
      {pkg.length > 0 && (
        <div className="p-2 rounded bg-abyss-700/40 border border-gold-500/20">
          <div className="font-cinzel text-gold-400 mb-1">Kulturpaket (in den Talenten eingerechnet)</div>
          <div className="flex flex-wrap gap-1">
            {pkg.map(([talent, bonus]) => (
              <span key={talent} className="px-1.5 py-0.5 rounded bg-abyss-600/40 text-abyss-100 whitespace-nowrap">{talent} +{bonus}</span>
            ))}
          </div>
        </div>
      )}
      <a href={info.url} target="_blank" rel="noreferrer" className="inline-block text-gold-400 underline hover:text-gold-300">
        Im Regel-Wiki ansehen ↗
      </a>
      {info.source && <span className="text-abyss-300 ml-2">({info.source})</span>}
    </div>
  );
}

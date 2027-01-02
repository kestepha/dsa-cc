import { useEffect, useMemo, useRef, useState } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { TALENTS } from '../data/talents';
import { isCompanionTrait, TRAITS, TRAIT_BY_ID } from '../data/traits';
import { canAddTrait, getBoughtBackAsp, getPermanentAsp, getOwnTrait, getGivenTraits, getKnowledgeThemes, getThemeLabel, getTraitCost, getTraitKindAP, getTraitOptionProblems, getTraitRecommendation, getUnmetPrerequisites } from '../utils/apCalculator';
import type { ChosenTrait, Trait, TraitKind, TraitOption } from '../types/character';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];

function costSummary(t: Trait): string {
  if (t.costs) return t.costs.every(c => c === t.costs![0]) ? `${t.costs[0]} AP${t.maxLevel > 1 ? ' / Stufe' : ''}` : `${t.costs.join('/')} AP`;
  if (t.apRange) return `${t.apRange.min}–${t.apRange.max} AP`;
  if (t.options) {
    const costs = t.options.filter(o => !o.manual).map(o => o.cost);
    return `${Math.min(...costs)}–${Math.max(...costs) * (t.rankedOptions ? 3 : t.perLevel ? t.maxLevel : 1)} AP`;
  }
  return 'AP siehe Wiki';
}

// Ein Abschnitt (z. B. Vorteile oder Kampfsonderfertigkeiten): Auswahlliste mit Empfehlungen oben, darunter die gewählten Einträge
export default function TraitSection({ kind, title }: { kind: TraitKind; title: string }) {
  const character = useCharacterStore(s => s.character);
  const given = getGivenTraits(character).filter(c => TRAIT_BY_ID.get(c.id)?.kind === kind);
  const chosen = character.traits.filter(c => TRAIT_BY_ID.get(c.id)?.kind === kind)
    .flatMap(own => { const c = getOwnTrait(own, given); return c ? [{ c, index: character.traits.indexOf(own) }] : []; });
  const sum = getTraitKindAP([...given, ...chosen.map(x => x.c)], [kind]);

  return (
    <section className="mb-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 mb-2">
        <h4 className="subsection-title mb-0">{title}</h4>
        <span className="ap-badge whitespace-nowrap">{kind === 'nachteil' ? '+' : ''}{sum} AP</span>
      </div>
      <TraitPicker kind={kind} />
      {chosen.length + given.length === 0 ? (
        <p className="text-abyss-300 text-sm italic mt-2">Noch nichts gewählt.</p>
      ) : (
        <ul className="mt-3 space-y-2">
          {given.map((c, i) => <GivenRow key={`p${i}`} c={c} />)}
          {chosen.map(x => <ChosenRow key={x.index} index={x.index} cost={getTraitCost(x.c, [...given, ...chosen.map(y => y.c)])} />)}
        </ul>
      )}
      <datalist id={`talents-${kind}`}>{TALENTS.map(t => <option key={t.name} value={t.name} />)}</datalist>
    </section>
  );
}

function TraitPicker({ kind }: { kind: TraitKind }) {
  const character = useCharacterStore(s => s.character);
  const addTrait = useCharacterStore(s => s.addTrait);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = `trait-list-${kind}`;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (!rootRef.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  // Gruppen: Empfohlen (Kultur/Profession) → Wiki-Kategorien → untypisch/ungeeignet
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const items = TRAITS.filter(t => t.kind === kind && !isCompanionTrait(t) && (!q || t.name.toLowerCase().includes(q)))
      .map(t => ({ t, rec: getTraitRecommendation(character, t.id), check: canAddTrait(character, t.id) }))
      .sort((a, b) => a.t.name.localeCompare(b.t.name, 'de'));
    const recommended = items.filter(i => i.rec.recommended.length && !i.rec.unsuitable.length);
    const unsuitable = items.filter(i => i.rec.unsuitable.length);
    const rest = items.filter(i => !recommended.includes(i) && !unsuitable.includes(i));
    const byCategory = new Map<string, typeof items>();
    for (const i of rest) byCategory.set(i.t.category, [...(byCategory.get(i.t.category) ?? []), i]);
    return [
      { label: 'Empfohlen', items: recommended },
      ...[...byCategory].sort(([a], [b]) => a.localeCompare(b, 'de')).map(([label, its]) => ({ label, items: its })),
      { label: 'Untypisch / ungeeignet', items: unsuitable },
    ].filter(g => g.items.length);
  }, [character, kind, query]);
  const flat = groups.flatMap(g => g.items);

  useEffect(() => { setActive(0); }, [query]);
  useEffect(() => {
    if (open) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' });
  }, [open, active, listId]);

  const choose = (i: number) => {
    const item = flat[i];
    if (!item?.check.allowed) return;
    addTrait(item.t.id);
    setQuery('');
    setOpen(false);
  };
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setActive(a => Math.min(flat.length - 1, a + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(a => Math.max(0, a - 1)); }
    else if (e.key === 'Enter' && open) { e.preventDefault(); choose(active); }
    else if (e.key === 'Escape') setOpen(false);
  };

  let n = -1;
  return (
    <div ref={rootRef} className="relative">
      <input
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && flat.length ? `${listId}-${active}` : undefined}
        aria-autocomplete="list"
        placeholder="Suchen und hinzufügen …"
        value={query}
        onChange={e => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)}
        onKeyDown={onKeyDown}
        className="w-full bg-abyss-900/50 border border-gold-500/30 rounded px-4 py-2 text-parchment-100 font-lora placeholder-abyss-300 focus:outline-none focus:border-gold-400 transition-all"
      />
      {open && (
        <ul id={listId} role="listbox" className="absolute z-20 mt-1 w-full max-h-80 overflow-y-auto rounded border border-gold-500/40 bg-abyss-800 shadow-gold">
          {flat.length === 0 && <li className="px-3 py-2 text-sm text-abyss-300 italic">Keine Treffer.</li>}
          {groups.map(g => (
            <li key={g.label} role="presentation">
              <div className="sticky top-0 bg-abyss-800 px-3 py-1 text-xs font-cinzel text-gold-400 border-b border-gold-500/20">{g.label}</div>
              <ul role="presentation">
                {g.items.map(({ t, rec, check }) => {
                  const i = ++n;
                  return (
                    <li
                      key={t.id}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={i === active}
                      aria-disabled={!check.allowed}
                      title={check.reason}
                      onMouseEnter={() => setActive(i)}
                      onMouseDown={e => e.preventDefault()}
                      onClick={() => choose(i)}
                      className={`flex items-center justify-between gap-2 px-3 py-1.5 text-sm ${
                        check.allowed ? 'cursor-pointer' : 'cursor-not-allowed'
                      } ${i === active ? 'bg-gold-500/20 text-gold-300' : 'text-abyss-100'}`}
                    >
                      <span className="min-w-0">
                        <span className={check.allowed ? '' : 'opacity-60'}>{t.name}{t.maxLevel > 1 ? ` I–${ROMAN[t.maxLevel - 1]}` : ''}</span>
                        {rec.recommended.map(s => <span key={s} className="ml-1.5 text-[10px] text-green-400/80 border border-green-400/20 rounded px-1">{s}</span>)}
                        {rec.unsuitable.map(s => <span key={s} className="ml-1.5 text-[10px] text-red-400/80 border border-red-400/20 rounded px-1">{s}</span>)}
                        {!check.allowed && <span className="block text-[11px] text-abyss-300">{check.reason}</span>}
                      </span>
                      <span className={`text-xs text-gold-400/80 whitespace-nowrap ${check.allowed ? '' : 'opacity-60'}`}>{costSummary(t)}</span>
                    </li>
                  );
                })}
              </ul>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// Aus der Spezies oder der Profession (Voraussetzung oder Paket): fest, nicht entfernbar
function GivenRow({ c }: { c: ChosenTrait }) {
  const t = TRAIT_BY_ID.get(c.id)!;
  return (
    <li className="p-3 rounded-lg bg-abyss-700/20 border border-gold-500/30 border-dashed">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <a href={t.url} target="_blank" rel="noreferrer" className="font-cinzel font-semibold text-gold-300 hover:text-gold-200 underline decoration-gold-500/40">
            {t.name}{t.maxLevel > 1 ? ` ${ROMAN[c.level - 1]}` : ''}{c.spec ? ` (${c.spec})` : ''} ↗
          </a>
          <span className="text-[10px] text-gold-400 border border-gold-500/30 rounded px-1">{c.source === 'species' ? 'Spezies' : c.free ? 'Professionspaket' : 'Voraussetzung der Profession'}</span>
        </span>
        <span className="ap-badge whitespace-nowrap">{c.free ? 'enthalten' : `${t.kind === 'nachteil' ? '+' : ''}${getTraitCost(c)} AP`}</span>
      </div>
    </li>
  );
}

// Merkmals-/Aspektkenntnis: Auswahl statt Freitext, noch nicht erfüllte Merkmale sind gesperrt
function ThemeSelect({ index }: { index: number }) {
  const character = useCharacterStore(s => s.character);
  const updateTrait = useCharacterStore(s => s.updateTrait);
  const { id, spec } = character.traits[index];
  const themes = getKnowledgeThemes(character, id).filter(t => !t.taken || t.theme === spec);
  return (
    <label className="flex items-center gap-1 text-abyss-200">
      {getThemeLabel(id)}
      <select
        value={themes.some(t => t.theme === spec) ? spec : ''}
        onChange={e => updateTrait(index, { spec: e.target.value })}
        className="bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100"
      >
        <option value="" disabled>bitte wählen</option>
        {themes.map(t => <option key={t.theme} value={t.theme} disabled={!t.ready && t.theme !== spec}>{t.theme} ({t.count} auf FW 10)</option>)}
      </select>
    </label>
  );
}

// Unterauswahl, z. B. Vorurteile gegen Elfen; eigene Angaben über „Andere …“ (dann ist `spec` ein Freitext, auch leer)
function SpecSelect({ index, option }: { index: number; option: TraitOption }) {
  const traits = useCharacterStore(s => s.character.traits);
  const updateTrait = useCharacterStore(s => s.updateTrait);
  const { id, spec } = traits[index];
  const taken = traits.filter((c, i) => i !== index && c.id === id && c.option === option.label).map(c => c.spec);
  const isCustom = spec !== undefined && !option.specs!.includes(spec);
  return (
    <>
      <label className="flex items-center gap-1 text-abyss-200">
        {option.specLabel}
        <select
          value={spec === undefined ? '' : isCustom ? 'custom' : spec}
          onChange={e => updateTrait(index, { spec: e.target.value === 'custom' ? '' : e.target.value })}
          className="bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100"
        >
          <option value="" disabled>bitte wählen</option>
          {option.specs!.map(s => <option key={s} value={s} disabled={taken.includes(s)}>{s}</option>)}
          <option value="custom">Andere …</option>
        </select>
      </label>
      {isCustom && (
        <input
          type="text"
          placeholder="Eigene Angabe"
          value={spec}
          onChange={e => updateTrait(index, { spec: e.target.value })}
          aria-label={`${option.label}: eigene Angabe`}
          className="flex-1 min-w-[10rem] bg-abyss-900/60 border border-gold-500/30 rounded px-2 py-0.5 text-parchment-100 placeholder-abyss-300"
        />
      )}
    </>
  );
}

function ChosenRow({ index, cost }: { index: number; cost: number }) {
  const character = useCharacterStore(s => s.character);
  const updateTrait = useCharacterStore(s => s.updateTrait);
  const removeTrait = useCharacterStore(s => s.removeTrait);
  const c = character.traits[index];
  const t = TRAIT_BY_ID.get(c.id)!;
  const unmet = getUnmetPrerequisites(character, c.id, c.level, index);
  const rec = getTraitRecommendation(character, c.id);
  const permanentAsp = getPermanentAsp(c);
  const option = t.options?.find(o => o.label === c.option);
  const optionProblems = getTraitOptionProblems(character, c.id, index);
  const optionGroups = [...new Set(t.options?.map(o => o.group))];
  // Begabung, Unfähig, Weg der Gelehrten …: die Voraussetzungen vergleichen den Talentnamen
  const namesTalent = t.options?.some(o => /^A-/.test(o.label)) || t.checks?.some(x => x.type === 'talent' && !x.name);
  const isManual = option ? option.manual : !t.costs && !t.options;
  const selectOption = (label: string) => {
    const next = t.options!.find(o => o.label === label);
    updateTrait(index, { option: label, ...(option?.specs || next?.specs ? { spec: undefined } : {}) });
  };
  const renderOption = (o: TraitOption) => (
    <option key={o.label} value={o.label} disabled={o !== option && optionProblems.has(o.label)}>
      {o.label}{o.manual ? '' : ` (${o.cost} AP${t.perLevel ? ' / Stufe' : ''})`}{optionProblems.has(o.label) ? ` – ${optionProblems.get(o.label)}` : ''}
    </option>
  );

  return (
    <li className="p-3 rounded-lg bg-abyss-700/40 border border-gold-500/20">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
          <a href={t.url} target="_blank" rel="noreferrer" className="font-cinzel font-semibold text-gold-300 hover:text-gold-200 underline decoration-gold-500/40">
            {t.name}{t.maxLevel > 1 ? ` ${ROMAN[c.level - 1]}` : ''} ↗
          </a>
          {rec.recommended.map(s => <span key={s} className="text-[10px] text-green-400/80 border border-green-400/20 rounded px-1">empfohlen ({s})</span>)}
          {rec.unsuitable.map(s => <span key={s} className="text-[10px] text-red-400/80 border border-red-400/20 rounded px-1">ungeeignet ({s})</span>)}
        </span>
        <span className="flex items-center gap-2">
          <span className="ap-badge whitespace-nowrap">{t.kind === 'nachteil' ? '+' : ''}{cost} AP</span>
          <button type="button" onClick={() => removeTrait(index)} aria-label={`${t.name} entfernen`} className="text-abyss-300 hover:text-red-400 px-1">✕</button>
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2 mt-2 text-xs">
        {t.maxLevel > 1 && (t.costs || t.perLevel) && (
          <label className="flex items-center gap-1 text-abyss-200">
            Stufe
            <select value={c.level} onChange={e => updateTrait(index, { level: Number(e.target.value) })} className="bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100">
              {Array.from({ length: t.maxLevel }, (_, i) => <option key={i} value={i + 1}>{ROMAN[i]}</option>)}
            </select>
          </label>
        )}
        {t.options && (
          <label className="flex items-center gap-1 text-abyss-200">
            Variante
            <select value={option?.label ?? ''} onChange={e => selectOption(e.target.value)} className="max-w-[16rem] bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100">
              {!option && <option value="" disabled>bitte wählen</option>}
              {optionGroups.map(g => g ? <optgroup key={g} label={g}>{t.options!.filter(o => o.group === g).map(renderOption)}</optgroup> : t.options!.filter(o => !o.group).map(renderOption))}
            </select>
          </label>
        )}
        {permanentAsp > 0 && (
          <label className="flex items-center gap-1 text-abyss-200" title={`Kostet ${permanentAsp} permanente AsP; Rückkauf für 2 AP je AsP`}>
            AsP zurückgekauft
            <select value={getBoughtBackAsp(c)} onChange={e => updateTrait(index, { boughtBack: Number(e.target.value) })} className="bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100">
              {Array.from({ length: permanentAsp + 1 }, (_, n) => <option key={n} value={n}>{n} von {permanentAsp} (+{2 * n} AP)</option>)}
            </select>
          </label>
        )}
        {isManual && (
          <label className="flex items-center gap-1 text-abyss-200" title={t.apText}>
            AP
            <input type="number" min={t.apRange?.min ?? 0} max={t.apRange?.max} value={c.ap ?? t.apRange?.default ?? ''} onChange={e => updateTrait(index, { ap: Math.max(0, Number(e.target.value) || 0) })} className="w-16 bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-parchment-100" />
          </label>
        )}
        {t.ranked ? <ThemeSelect index={index} /> : option?.specs ? <SpecSelect index={index} option={option} /> : <input
          type="text"
          placeholder={namesTalent ? 'Talent' : 'Spezifikation (optional)'}
          list={namesTalent ? `talents-${t.kind}` : undefined}
          value={c.spec ?? ''}
          onChange={e => updateTrait(index, { spec: e.target.value || undefined })}
          aria-label={`${t.name}: Spezifikation`}
          className="flex-1 min-w-[10rem] bg-abyss-900/60 border border-gold-500/30 rounded px-2 py-0.5 text-parchment-100 placeholder-abyss-300"
        />}
      </div>

      {!t.costs && !t.options && <p className="mt-1 text-xs text-abyss-300">Wiki: {t.apText || 'keine AP-Angabe'}</p>}
      {option && optionProblems.has(option.label) && <p className="mt-1 text-xs text-red-400">{option.label}: {optionProblems.get(option.label)}</p>}
      {option?.prerequisites && <p className="mt-1 text-xs text-abyss-300">Voraussetzungen für {option.label}: {option.prerequisites}</p>}
      {unmet.length > 0 && <p className="mt-1 text-xs text-red-400">Voraussetzung fehlt: {unmet.join(', ')}</p>}
      {t.prerequisites && !/^(keine|–|-)\.?$/i.test(t.prerequisites.trim()) && <p className="mt-1 text-xs text-abyss-300">Voraussetzungen laut Wiki: {t.prerequisites}</p>}
    </li>
  );
}

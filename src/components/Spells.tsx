import { useState } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { SPELLS } from '../data/reference';
import type { Spell, SpellKind } from '../types/character';
import {
  MAX_SPELL_FW, type SpellSort, canLearnSpell, compareSpells, getCalling, canRaiseSpell, getCurseAP, getPatronAnimal, getProfessionPackage, getSpellCounts, getSpellCredit, getSpellEntries, getSpellKinds,
  getSpellLearnCost, getSpellTags, getSpellsTitle, getTalentMax, getStepCost, getTraditions, isLearnableAction, isMandatorySpell, isOwnSpell,
} from '../utils/apCalculator';
import ProfessionChoice from './ProfessionChoice';

const PAGE = 24;
// Magische Handlungen und Segnungen anderer Traditionen sind nicht lernbar und werden nicht gezeigt
const ownOnlyKinds: SpellKind[] = ['Magische Handlung', 'Segnung'];

// Einträge je Tierart teilen sich eine Karte mit Auswahl
const cardName = (s: Spell) => s.animal ? s.name.replace(`(${s.animal})`, '(Tierart)') : s.name;

// Zauberbuch bzw. Vademecum (was der Held kann) und Bibliothek (alles Lernbare, mit Suche und Filtern statt einer langen Liste)
export default function Spells() {
  const character = useCharacterStore(s => s.character);
  const learnSpell = useCharacterStore(s => s.learnSpell);
  const changeSpell = useCharacterStore(s => s.changeSpell);
  const removeSpell = useCharacterStore(s => s.removeSpell);
  const resetSpell = useCharacterStore(s => s.resetSpell);
  const resetSpells = useCharacterStore(s => s.resetSpells);
  const pkg = getProfessionPackage(character);
  const kinds = getSpellKinds(character);
  const title = getSpellsTitle(character);
  const { magic, karma } = getCalling(character);
  const book = [magic && 'Zauberbuch', karma && 'Vademecum'].filter(Boolean).join(' & ');
  const tagLabel = magic && karma ? 'Merkmal/Gottheit' : karma ? 'Gottheit' : 'Merkmal';
  const flat = [kinds.includes('Zaubertrick') && 'Zaubertricks', kinds.includes('Segnung') && 'Segnungen'].filter(Boolean).join(' und ');
  const traditions = getTraditions(character);
  const missing = [magic && !getTraditions(character, 'magisch').length && 'magische', karma && !getTraditions(character, 'karmal').length && 'karmale'].filter(Boolean).join(' und keine ');
  const entries = getSpellEntries(character);
  const counts = getSpellCounts(character);
  const curses = getCurseAP(character);
  const credit = getSpellCredit(character);
  const max = getTalentMax(character);

  const [query, setQuery] = useState('');
  const [kind, setKind] = useState<SpellKind | ''>('');
  const [feature, setFeature] = useState('');
  const [ownOnly, setOwnOnly] = useState(traditions.length > 0);
  const [sort, setSort] = useState<SpellSort>('name');
  const [limit, setLimit] = useState(PAGE);
  const [animal, setAnimal] = useState(''); // gilt für alle Karten: der Held hat nur einen primären Tierpatron
  const filter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setLimit(PAGE); };

  const bought = Object.keys(character.spells).length;
  const reset = () => {
    if (bought === 0 || window.confirm(`Auf das Paket zurücksetzen? Selbst Gelerntes und gekaufte Punkte (${bought} ${bought === 1 ? 'Eintrag' : 'Einträge'}) gehen verloren.`)) resetSpells();
  };

  const known = new Set(entries.map(e => e.name));
  const pool = SPELLS.filter(s => kinds.includes(s.kind) && !known.has(s.name) && (!kind || s.kind === kind)
    && (!ownOnlyKinds.includes(s.kind) || isLearnableAction(character, s)));
  const featureOptions = [...new Set(pool.flatMap(getSpellTags))].sort((a, b) => a.localeCompare(b, 'de'));
  const q = query.trim().toLowerCase();
  const hits = pool.filter(s => (!feature || getSpellTags(s).includes(feature))
    && (!ownOnly || ownOnlyKinds.includes(s.kind) || isOwnSpell(s, traditions))
    && (!q || s.name.toLowerCase().includes(q) || (s.spread ?? '').toLowerCase().includes(q)));

  const patron = animal || getPatronAnimal(entries);
  const cards = [...hits.reduce((map, s) => map.set(cardName(s), [...(map.get(cardName(s)) ?? []), s]), new Map<string, Spell[]>())]
    .map(([card, variants]) => ({ card, variants, s: variants.find(v => v.animal === patron) ?? variants[0] }))
    .sort((a, b) => compareSpells(a.s, b.s, sort));

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">✧</span> Schritt 8: {title}
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Was zum Paket gehört, ist im AP-Wert der Profession enthalten; senkst oder entfernst du es, bekommst du die AP zurück. Alles Neue kostet zum Aktivieren 1× seinen Steigerungsfaktor
        und steigt dann nach der Kostentabelle{flat && `; ${flat} kosten 1 AP`}. Höchstwert {max} (Erfahrungsgrad){max > MAX_SPELL_FW && `, über ${MAX_SPELL_FW} nur mit passender ${[magic && 'Merkmalskenntnis', karma && 'Aspektkenntnis'].filter(Boolean).join(' bzw. ')} (Sonderfertigkeit)`}.
      </p>

      <div className="flex flex-wrap gap-2 mb-4 text-xs">
        <span className={counts.active > counts.maxActive ? 'ap-badge-danger' : 'ap-badge'}>{title} {counts.active} / {counts.maxActive}</span>
        {kinds.includes('Zauber') && <span className={counts.foreign > counts.maxForeign ? 'ap-badge-danger' : 'ap-badge'}>Fremdzauber {counts.foreign} / {counts.maxForeign}</span>}
        {curses.budget > 0 && <span className="ap-badge" title="So viele AP für Hexenflüche sind im Professionspaket enthalten">Flüche aus dem Paket {Math.min(curses.spent, curses.budget)} / {curses.budget} AP</span>}
        {credit.budget > 0 && (
          <span className="ap-badge" title={`Im Professionspaket enthalten: ${Object.entries(pkg!.spellCredit).map(([n, ap]) => `${n} ${ap} AP`).join(', ')}. Was der Höchstwert ${max} noch nicht zulässt, bleibt für später aufgespart.`}>
            Guthaben aus dem Paket {credit.spent} / {credit.budget} AP
          </span>
        )}
        {traditions.length > 0 && <span className="ap-badge">Tradition: {traditions.join(', ')}</span>}
      </div>
      {missing && (
        <p className="p-3 mb-4 rounded-lg bg-gold-500/10 border border-gold-500/30 text-gold-300 text-sm">
          Noch keine {missing} Tradition: Wähle eine unter Sonderfertigkeiten. Bis dahin gilt nur „Allgemein“ als eigene Tradition.
        </p>
      )}

      {pkg && pkg.spellChoices.length > 0 && (
        <div className="space-y-2 mb-4">
          {pkg.spellChoices.map((c, i) => (
            <ProfessionChoice key={i} choiceKey={`spell:${i}`} count={c.count} value={c.value} options={c.options} label={pkg.profession.name} />
          ))}
        </div>
      )}

      <section className="mb-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="subsection-title">📖 Mein {book}</h4>
          <button
            onClick={reset}
            disabled={Object.keys({ ...character.spells, ...character.spellCuts }).length === 0}
            title="Alles selbst Gelernte vergessen und das Paket auf seine Paketwerte setzen"
            className="fantasy-btn-outline !px-3 !py-1 !text-xs disabled:opacity-30 disabled:cursor-not-allowed"
          >
            ↺ Auf Paket zurücksetzen
          </button>
        </div>
        {entries.length === 0 ? (
          <p className="text-abyss-300 text-sm italic">Noch leer. Lerne unten aus der Bibliothek.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-abyss-100">
              <thead>
                <tr className="font-cinzel text-xs text-gold-400 text-left border-b border-gold-500/30">
                  <th className="px-1 sm:px-2 py-2">Name</th><th className="hidden sm:table-cell p-2">Art</th><th className="hidden sm:table-cell p-2">Probe</th><th className="hidden sm:table-cell p-2 text-center">SF</th>
                  <th className="px-1 sm:px-2 py-2 text-center">FW</th><th className="hidden sm:table-cell p-2 text-right">AP</th><th className="px-1 sm:px-2 py-2"><span className="sr-only">Entfernen</span></th>
                </tr>
              </thead>
              <tbody>
                {entries.map(e => {
                  const raise = canRaiseSpell(character, e);
                  const removable = (e.value ?? 0) === 0; // − entfernt den Eintrag
                  const lower = e.base === null || (e.value !== null && !!e.spell?.sf);
                  const changed = e.base !== null && (e.ap !== 0 || e.name in character.spellCuts);
                  const mandatory = isMandatorySpell(e.name, traditions);
                  // Was das Entfernen gegenüber jetzt gutschreibt
                  let refund = e.spell ? getSpellLearnCost(e.spell) : 0;
                  for (let v = 1; e.spell?.sf && v <= (e.value ?? 0); v++) refund += getStepCost(e.spell.sf, v);
                  const refundText = e.spell ? `gibt ${refund} AP` : 'keine Gutschrift: AP im Wiki nicht gefunden';
                  return (
                    <tr key={e.name} className={`border-b border-gold-500/10 ${e.removed ? 'opacity-60' : ''}`}>
                      <td className="px-1 sm:px-2 py-2">
                        {e.spell ? <a href={e.spell.url} target="_blank" rel="noreferrer" className="text-gold-300 underline decoration-gold-500/30">{e.name}</a> : e.name}
                        {e.base !== null && <span className="ml-1.5 text-[10px] text-abyss-300">Paket</span>}
                        {e.removed && <span className="ml-1.5 text-[10px] text-red-400">entfernt</span>}
                        {e.foreign && !e.removed && !ownOnlyKinds.includes(e.kind as SpellKind) && <span className="ml-1.5 text-[10px] text-red-400">Fremd</span>}
                        {e.problem && <span className="block text-[10px] text-red-400">⚠ {e.problem}</span>}
                        <span className="block sm:hidden text-[10px] text-abyss-300">
                          {[e.kind, e.spell?.probe?.join('/'), e.spell?.sf && `SF\u00a0${e.spell.sf}`, e.ap !== 0 && `${e.ap}\u00a0AP`].filter(Boolean).join(' · ')}
                        </span>
                      </td>
                      <td className="hidden sm:table-cell p-2 text-abyss-300">{e.kind ?? '–'}</td>
                      <td className="hidden sm:table-cell p-2 text-abyss-300 whitespace-nowrap">{e.spell?.probe?.join('/') ?? '–'}</td>
                      <td className="hidden sm:table-cell p-2 text-center text-abyss-300">{e.spell?.sf ?? '–'}</td>
                      <td className="px-1 sm:px-2 py-2">
                        <div className="flex items-center justify-center gap-1 sm:gap-2">
                          <button
                            onClick={() => changeSpell(e.name, -1)}
                            disabled={!lower}
                            aria-label={removable ? `${e.name} entfernen` : `${e.name} senken`}
                            title={!lower ? e.removed ? 'Entfernt' : 'Ohne Fertigkeitswert bzw. Steigerungsfaktor' : removable ? `Entfernen (${refundText})` : `Senken (gibt ${getStepCost(e.spell!.sf!, e.value!)} AP)`}
                            className="property-btn-decrease !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            −
                          </button>
                          <span className="w-6 text-center font-semibold text-gold-400">{e.removed ? '–' : e.value ?? '✓'}</span>
                          <button
                            onClick={() => changeSpell(e.name, 1)}
                            disabled={!raise.allowed}
                            aria-label={`${e.name} steigern`}
                            title={raise.reason ?? `Steigern (kostet ${getStepCost(e.spell!.sf!, e.value! + 1)} AP)`}
                            className="property-btn-increase !w-6 !h-6 !text-sm disabled:opacity-30 disabled:cursor-not-allowed"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="hidden sm:table-cell p-2 text-right text-xs text-abyss-300 whitespace-nowrap">{e.ap !== 0 && `${e.ap} AP`}</td>
                      <td className="px-1 sm:px-2 py-2 text-center">
                        <div className="flex flex-col sm:flex-row items-end sm:justify-end gap-1">
                          {changed && (
                            <button
                              onClick={() => resetSpell(e.name)}
                              aria-label={`${e.name} auf Paketwert zurücksetzen`}
                              title={`Zurück auf den Paketwert${e.base ? ` ${e.base}` : ''} (${e.ap < 0 ? `kostet ${-e.ap}` : `gibt ${e.ap}`} AP)`}
                              className="text-abyss-300 hover:text-gold-300 px-1"
                            >
                              ↺
                            </button>
                          )}
                          {!e.removed && (
                            <button
                              onClick={() => removeSpell(e.name)}
                              disabled={mandatory}
                              aria-label={`${e.name} entfernen`}
                              title={mandatory ? 'Geweihte der Zwölfgötter müssen die Zwölf Segnungen beherrschen' : `Entfernen (${refundText})`}
                              className="text-abyss-300 hover:text-red-400 px-1 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section>
        <h4 className="subsection-title">🏛 Bibliothek</h4>
        <div className="flex flex-col gap-3 mb-4">
          <input
            type="search"
            value={query}
            onChange={e => filter(setQuery)(e.target.value)}
            placeholder={`Name oder Verbreitung suchen, z. B. ${magic ? '„Flim“ oder „Hexen“' : '„Bann“ oder „Boron“'} …`}
            aria-label={`${title} durchsuchen`}
            className="w-full bg-abyss-900/50 border border-gold-500/30 rounded px-4 py-2 text-parchment-100 font-lora placeholder-abyss-400 focus:outline-none focus:border-gold-400"
          />
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Art">
            {(['', ...kinds] as const).map(k => (
              <button
                key={k || 'alle'}
                onClick={() => { filter(setKind)(k); setFeature(''); }}
                aria-pressed={kind === k}
                className={`px-3 py-1 rounded-full text-xs font-cinzel border transition-all ${kind === k ? 'bg-gold-500/20 text-gold-300 border-gold-400' : 'text-abyss-200 border-gold-500/20 hover:border-gold-500/50'}`}
              >
                {k || 'Alle'}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2 text-abyss-200">
              {tagLabel}
              <select
                value={feature}
                onChange={e => filter(setFeature)(e.target.value)}
                className="bg-abyss-900/50 border border-gold-500/30 rounded px-2 py-1 text-parchment-100"
              >
                <option value="">alle</option>
                {featureOptions.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="flex items-center gap-2 text-abyss-200">
              Sortieren nach
              <select
                value={sort}
                onChange={e => filter(setSort)(e.target.value as SpellSort)}
                className="bg-abyss-900/50 border border-gold-500/30 rounded px-2 py-1 text-parchment-100"
              >
                <option value="name">Name</option>
                <option value="sf">Faktor</option>
                <option value="feature">{tagLabel}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 text-abyss-200 cursor-pointer">
              <input type="checkbox" checked={ownOnly} onChange={e => filter(setOwnOnly)(e.target.checked)} className="accent-gold-500" />
              nur eigene Tradition
            </label>
            <span className="text-abyss-300 text-xs ml-auto">{cards.length} Treffer</span>
          </div>
        </div>

        {kinds.length === 0 ? (
          <p className="text-abyss-300 text-sm italic">Diese Tradition lernt keine Zauber und keine Zaubertricks.</p>
        ) : cards.length === 0 ? (
          <p className="text-abyss-300 text-sm italic">Keine Treffer. Lockere die Filter, z. B. „nur eigene Tradition“.</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
            {cards.slice(0, limit).map(({ card, variants, s }) => {
              const learn = canLearnSpell(character, s);
              const own = ownOnlyKinds.includes(s.kind) || isOwnSpell(s, traditions);
              return (
                <article key={card} className="flex flex-col gap-1.5 p-3 rounded-lg bg-abyss-700/40 border border-gold-500/20 hover:border-gold-500/50 transition-all">
                  <div className="flex items-start justify-between gap-2">
                    <a href={s.url} target="_blank" rel="noreferrer" className="font-cinzel font-bold text-gold-300 underline decoration-gold-500/30">{card}</a>
                    {!own && <span className="text-[10px] text-red-400 whitespace-nowrap">Fremd</span>}
                  </div>
                  <div className="text-xs text-abyss-200">
                    {s.kind}{s.feature && ` · ${s.feature}`}
                  </div>
                  <div className="text-xs text-abyss-300">
                    {s.probe ? `Probe ${s.probe.join('/')}` : 'ohne Probe'}{s.sf && ` · SF ${s.sf}`}
                  </div>
                  {s.effect && <p className="text-xs text-abyss-100">{s.effect}</p>}
                  {s.animal && (
                    <select
                      value={s.animal}
                      onChange={e => setAnimal(e.target.value)}
                      aria-label={`${card}: Tierart`}
                      className="w-full bg-abyss-900/60 border border-gold-500/30 rounded px-1 py-0.5 text-xs text-parchment-100"
                    >
                      {variants.map(v => <option key={v.name} value={v.animal}>{v.animal} · SF {v.sf} · {v.asp}</option>)}
                    </select>
                  )}
                  {s.needs && <div className="text-xs text-abyss-300">Voraussetzung: {s.needs} FW 10</div>}
                  {s.spread && <div className="text-xs text-abyss-400 line-clamp-2" title={s.spread}>{s.spread}</div>}
                  <button
                    onClick={() => learnSpell(s)}
                    disabled={!learn.allowed}
                    title={learn.reason}
                    className="mt-auto fantasy-btn-outline !px-3 !py-1 !text-xs disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    Lernen · {getSpellLearnCost(s)} AP
                  </button>
                  {!learn.allowed && <span className="text-[10px] text-abyss-400">{learn.reason}</span>}
                </article>
              );
            })}
          </div>
        )}
        {cards.length > limit && (
          <button onClick={() => setLimit(limit + PAGE)} className="fantasy-btn-outline w-full mt-4">
            Mehr anzeigen ({cards.length - limit} weitere)
          </button>
        )}
      </section>
    </div>
  );
}

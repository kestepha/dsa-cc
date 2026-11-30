import { useState } from 'react';
import { useCharacterStore } from '../store/characterStore';
import { LANGUAGES, SCRIPTS } from '../data/reference';
import { CULTURE_DETAILS } from '../data/cultureDetails';
import { getLanguageAP, getMotherTongue, getProfessionPackage } from '../utils/apCalculator';

const ROMAN = ['I', 'II', 'III'];
const inputClass = 'bg-abyss-900/60 border border-gold-500/30 rounded px-2 py-1 text-parchment-100 text-sm';

export default function Languages() {
  const character = useCharacterStore(s => s.character);
  const setLanguage = useCharacterStore(s => s.setLanguage);
  const toggleScript = useCharacterStore(s => s.toggleScript);
  const [newLanguage, setNewLanguage] = useState('');
  const [newScript, setNewScript] = useState('');
  const mother = getMotherTongue(character);
  const ap = getLanguageAP(character);
  const pkg = getProfessionPackage(character)?.languageAP;
  const details = CULTURE_DETAILS[character.cultureId]?.details ?? [];
  const cultureText = (label: string) => details.find(d => d.label === label)?.value;
  const own = character.languages.filter(l => l.name !== mother);

  return (
    <div className="dark-panel">
      <h3 className="section-title flex items-center gap-2">
        <span className="text-gold-400">✒</span> Schritt 9: Sprachen & Schriften
      </h3>
      <p className="text-abyss-200 text-sm mb-4">
        Sprachen kosten 2 AP je Stufe (I–III), Schriften je nach Komplexität 2–8 AP. Die Muttersprache der Kultur beherrscht der Held kostenlos auf Stufe III.
        {pkg ? <> Das Professionspaket deckt <span className="text-gold-400">{pkg.ap} AP</span> für {pkg.scripts ? 'Sprachen und Schriften' : 'Sprachen'}; darüber hinaus kostet es AP.</> : ''}
      </p>

      <div className="flex flex-wrap gap-2 mb-4 text-xs">
        <span className="ap-badge">Sprachen {ap.languages} AP</span>
        <span className="ap-badge">Schriften {ap.scripts} AP</span>
        <span className="ap-badge">Paket-Budget {ap.budget} AP</span>
        <span className={ap.charged > 0 ? 'ap-badge text-red-300' : 'ap-badge'}>Zusätzlich {ap.charged} AP</span>
      </div>

      <h4 className="subsection-title">Sprachen</h4>
      <ul className="space-y-2 mb-3">
        <li className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-abyss-700/20 border border-dashed border-gold-500/30 text-sm">
          <span>{mother ?? 'Muttersprache'} <span className="text-abyss-300 text-xs">({mother ? 'Muttersprache, III' : `aus der Kultur: ${cultureText('Sprache') ?? 'noch keine Kultur'}`})</span></span>
          <span className="ap-badge">frei</span>
        </li>
        {own.map(l => {
          const max = LANGUAGES.find(x => x.name === l.name)?.maxLevel ?? 3;
          return (
            <li key={l.name} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-abyss-700/40 border border-gold-500/20 text-sm">
              <span>{l.name}</span>
              <span className="flex items-center gap-2">
                <select value={l.level} onChange={e => setLanguage(l.name, Number(e.target.value))} className={inputClass} aria-label={`${l.name}: Stufe`}>
                  {ROMAN.slice(0, max).map((r, i) => <option key={r} value={i + 1}>Stufe {r}</option>)}
                </select>
                <span className="ap-badge">{2 * l.level} AP</span>
                <button type="button" onClick={() => setLanguage(l.name, 0)} aria-label={`${l.name} entfernen`} className="text-abyss-300 hover:text-red-400 px-1">✕</button>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap gap-2 mb-6">
        <select value={newLanguage} onChange={e => setNewLanguage(e.target.value)} className={`${inputClass} flex-1 min-w-[12rem]`} aria-label="Sprache hinzufügen">
          <option value="">Sprache hinzufügen …</option>
          {['Aventurien', 'Uthuria', 'Myranor'].map(region => (
            <optgroup key={region} label={region}>
              {LANGUAGES.filter(l => l.region === region && l.name !== mother && !own.some(o => o.name === l.name)).map(l => <option key={l.name} value={l.name}>{l.name}</option>)}
            </optgroup>
          ))}
        </select>
        <button type="button" disabled={!newLanguage} onClick={() => { setLanguage(newLanguage, 1); setNewLanguage(''); }} className="fantasy-btn-outline text-xs disabled:opacity-40">Hinzufügen</button>
      </div>

      <h4 className="subsection-title">Schriften</h4>
      {cultureText('Schrift') && <p className="text-xs text-abyss-300 mb-2">Typisch für die Kultur: {cultureText('Schrift')}</p>}
      <ul className="space-y-2 mb-3">
        {character.scripts.map(n => (
          <li key={n} className="flex flex-wrap items-center justify-between gap-2 p-2 rounded bg-abyss-700/40 border border-gold-500/20 text-sm">
            <span>{n}</span>
            <span className="flex items-center gap-2">
              <span className="ap-badge">{SCRIPTS.find(s => s.name === n)?.cost ?? 0} AP</span>
              <button type="button" onClick={() => toggleScript(n)} aria-label={`${n} entfernen`} className="text-abyss-300 hover:text-red-400 px-1">✕</button>
            </span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-2">
        <select value={newScript} onChange={e => setNewScript(e.target.value)} className={`${inputClass} flex-1 min-w-[12rem]`} aria-label="Schrift hinzufügen">
          <option value="">Schrift hinzufügen …</option>
          {['Aventurien', 'Uthuria', 'Myranor'].map(region => (
            <optgroup key={region} label={region}>
              {SCRIPTS.filter(s => s.region === region && !character.scripts.includes(s.name)).map(s => <option key={s.name} value={s.name}>{s.name} ({s.cost} AP)</option>)}
            </optgroup>
          ))}
        </select>
        <button type="button" disabled={!newScript} onClick={() => { toggleScript(newScript); setNewScript(''); }} className="fantasy-btn-outline text-xs disabled:opacity-40">Hinzufügen</button>
      </div>
    </div>
  );
}

import { TRAIT_BY_ID } from '../data/traits';
import { TALENTS } from '../data/talents';
import { SPECIES } from '../data/species';
import { CULTURES } from '../data/cultures';
import { ERFAHRUNGSGRADE } from '../data/erfahrungsgrade';
import type { PackageTrait, Profession, ProfessionVariant } from '../types/character';
import { getPackageTraits, getTraitCost } from '../utils/apCalculator';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII'];
const GROUP_SHORT: Record<string, string> = {
  Körpertalente: 'Körper', Gesellschaftstalente: 'Gesellschaft', Naturtalente: 'Natur', Wissenstalente: 'Wissen', Handwerkstalente: 'Handwerk',
};

export function traitLabel(t: PackageTrait): string {
  const trait = TRAIT_BY_ID.get(t.id);
  if (!trait) return t.id;
  return `${trait.name}${trait.maxLevel > 1 ? ` ${ROMAN[t.level - 1]}` : ''}${t.spec ? ` (${t.spec})` : ''}`;
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <dt className="font-cinzel text-gold-400 inline">{label}: </dt>
      <dd className="inline text-abyss-100">{children}</dd>
    </div>
  );
}

// Komplettes Professionspaket laut Wiki; mit `variant` werden die Abweichungen der Variante eingerechnet
export default function ProfessionDetails({ profession: p, variant }: { profession: Profession; variant?: ProfessionVariant }) {
  const sf = getPackageTraits(p, variant);
  const combatChoices = variant?.combatChoices ?? p.combatChoices;
  const spellChoices = variant?.spellChoices ?? p.spellChoices;
  const talents = { ...p.talents, ...variant?.talents };
  // eine Variante setzt ersetzte Kampftechniken auf den Startwert 6
  const kt = Object.fromEntries(Object.entries({ ...p.combatTechniques, ...variant?.combatTechniques }).filter(([, v]) => v > 6));
  const required = [...(p.requiredTraits ?? []), ...(variant?.requiredTraits ?? [])];
  const cultureConstraint = variant?.cultureConstraint ?? p.cultureConstraint;
  const languageAP = variant?.languageAP ?? p.languageAP;
  const budget = variant?.talentBudget === null ? undefined : p.talentBudget;
  const notes = [...(p.notes ?? []).filter(n => !variant?.removeNotes?.includes(n)), ...(variant?.notes ?? [])];
  const minProperties = { ...p.minProperties, ...variant?.minProperties };
  const spells = { ...Object.fromEntries((p.spells ?? []).filter(s => !variant?.removeSpells?.includes(s.name)).map(s => [s.name, s.value])), ...variant?.spells };

  return (
    <dl className="space-y-1.5 text-xs">
      {(Object.keys(minProperties).length > 0 || required.length > 0 || p.speciesConstraint || cultureConstraint) ? (
        <Row label="Voraussetzungen">
          {[
            ...(p.erfahrungsgradId ? [`Erfahrungsgrad ${ERFAHRUNGSGRADE.find(e => e.id === p.erfahrungsgradId)?.name}`] : []),
            ...(p.speciesConstraint ?? []).map(id => `Spezies ${SPECIES.find(s => s.id === id)?.name ?? id}`),
            ...(cultureConstraint ?? []).map(id => `Kultur ${CULTURES.find(c => c.id === id)?.name ?? id}`),
            ...Object.entries(minProperties).map(([k, v]) => `${k} ${v}`),
            ...required.map(t => `${traitLabel(t)} (${TRAIT_BY_ID.get(t.id)?.kind === 'nachteil' ? '−' : ''}${getTraitCost(t)} AP)`),
          ].join(', ')}
          {required.length > 0 && <span className="block text-abyss-300">Werden automatisch eingetragen und zusätzlich verrechnet.</span>}
        </Row>
      ) : (
        <Row label="Voraussetzungen">{p.prerequisites || 'keine'}</Row>
      )}
      {(sf.length > 0 || languageAP || p.curseAP || p.specChoice || p.traitChoice) && (
        <Row label="Sonderfertigkeiten">
          {[
            ...(languageAP ? [`${languageAP.scripts ? 'Sprachen und Schriften' : 'Sprachen'} für insgesamt ${languageAP.ap} AP`] : []),
            ...(p.curseAP ? [`Flüche für insgesamt ${p.curseAP} AP`] : []),
            ...sf.map(traitLabel),
            ...(p.traitChoice ? [`eine zur Wahl: ${p.traitChoice.map(t => (t.spec ? traitLabel(t) : t.name)).join(' oder ')}`] : []),
            ...(p.specChoice ? [`Fertigkeitsspezialisierung nach Wahl (${p.specChoice.join(', ')})`] : []),
          ].join(', ')}
        </Row>
      )}
      {(Object.keys(kt).length > 0 || !!combatChoices?.length || p.combatBudget) && (
        <Row label="Kampftechniken">
          {[
            ...Object.entries(kt).map(([n, v]) => `${n} ${v}`),
            ...(combatChoices ?? []).map(c => `${c.count === 1 ? 'eine' : c.count} der folgenden ${c.value ?? ''}: ${c.options.join(', ')}`),
            ...(p.combatBudget ? [`${p.combatBudget.ap} AP frei verteilbar auf ${p.combatBudget.options.join(', ')}`] : []),
          ].join('; ')}
        </Row>
      )}
      {Object.keys(talents).length > 0 && (
        <Row label="Talente">
          {Object.entries(GROUP_SHORT).map(([group, short]) => {
            const list = TALENTS.filter(t => t.group === group && talents[t.name]).map(t => `${t.name} ${talents[t.name]}`);
            return list.length ? <span key={group} className="block"><span className="italic text-abyss-200">{short}:</span> {list.join(', ')}</span> : null;
          })}
          {budget && <span className="block">Dazu {budget.ap} AP für {budget.talents?.join(', ') ?? `${budget.others ? 'andere ' : ''}${budget.group}`}{budget.max && ` (höchstens FW ${budget.max})`}</span>}
        </Row>
      )}
      {(Object.keys(spells).length > 0 || spellChoices) && (
        <Row label="Zauber / Liturgien">
          {[
            ...Object.entries(spells).map(([n, v]) => `${n}${v !== undefined ? ` ${v}` : ''}`),
            ...(spellChoices ?? []).map(c => `${c.count === 1 ? 'eine' : c.count} Auswahl${c.value !== null ? ` auf ${c.value}` : ''}: ${c.options.map(o => o.name).join(', ')}`),
            ...(p.spellCredit && !variant ? [`AP-Guthaben für ${Object.entries(p.spellCredit).map(([n, ap]) => `${n} (${ap} AP)`).join(' und ')}`] : []),
          ].join('; ')}
        </Row>
      )}
      {p.variants && !variant && <Row label="Varianten">{p.variants.map(v => `${v.name} (${v.apCost} AP)`).join(', ')}</Row>}
      {notes.length > 0 && (
        <Row label="Zusätzlich laut Wiki (nicht automatisch)">{notes.join('; ')}</Row>
      )}
      <a href={p.url} target="_blank" rel="noreferrer" className="inline-block text-gold-400 underline hover:text-gold-300">Im Regel-Wiki ansehen ↗</a>
    </dl>
  );
}

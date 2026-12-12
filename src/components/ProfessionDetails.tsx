import { TRAIT_BY_ID } from '../data/traits';
import { TALENTS } from '../data/talents';
import { SPECIES } from '../data/species';
import { CULTURES } from '../data/cultures';
import type { PackageTrait, Profession, ProfessionVariant } from '../types/character';
import { getTraitCost } from '../utils/apCalculator';

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];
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
  const removed = new Set(variant?.removeTraits);
  const sf = [...(p.packageTraits ?? []), ...(variant?.addTraits ?? [])].filter(t => !removed.has(t.id));
  const talents = { ...p.talents, ...variant?.talents };
  const kt = { ...p.combatTechniques, ...variant?.combatTechniques };
  const required = p.requiredTraits ?? [];

  return (
    <dl className="space-y-1.5 text-xs">
      {(p.minProperties || required.length > 0 || p.speciesConstraint || p.cultureConstraint) ? (
        <Row label="Voraussetzungen">
          {[
            ...(p.speciesConstraint ?? []).map(id => `Spezies ${SPECIES.find(s => s.id === id)?.name ?? id}`),
            ...(p.cultureConstraint ?? []).map(id => `Kultur ${CULTURES.find(c => c.id === id)?.name ?? id}`),
            ...Object.entries(p.minProperties ?? {}).map(([k, v]) => `${k} ${v}`),
            ...required.map(t => `${traitLabel(t)} (${TRAIT_BY_ID.get(t.id)?.kind === 'nachteil' ? '−' : ''}${getTraitCost(t)} AP)`),
          ].join(', ')}
          {required.length > 0 && <span className="block text-abyss-300">Werden automatisch eingetragen und zusätzlich verrechnet.</span>}
        </Row>
      ) : (
        <Row label="Voraussetzungen">{p.prerequisites || 'keine'}</Row>
      )}
      {(sf.length > 0 || p.languageAP || p.curseAP) && (
        <Row label="Sonderfertigkeiten">
          {[
            ...(p.languageAP ? [`${p.languageAP.scripts ? 'Sprachen und Schriften' : 'Sprachen'} für insgesamt ${p.languageAP.ap} AP`] : []),
            ...(p.curseAP ? [`Flüche für insgesamt ${p.curseAP} AP`] : []),
            ...sf.map(traitLabel),
          ].join(', ')}
        </Row>
      )}
      {(Object.keys(kt).length > 0 || p.combatChoices) && (
        <Row label="Kampftechniken">
          {[
            ...Object.entries(kt).map(([n, v]) => `${n} ${v}`),
            ...(p.combatChoices ?? []).map(c => `${c.count === 1 ? 'eine' : c.count} der folgenden ${c.value ?? ''}: ${c.options.join(', ')}`),
          ].join('; ')}
        </Row>
      )}
      {Object.keys(talents).length > 0 && (
        <Row label="Talente">
          {Object.entries(GROUP_SHORT).map(([group, short]) => {
            const list = TALENTS.filter(t => t.group === group && talents[t.name]).map(t => `${t.name} ${talents[t.name]}`);
            return list.length ? <span key={group} className="block"><span className="italic text-abyss-200">{short}:</span> {list.join(', ')}</span> : null;
          })}
        </Row>
      )}
      {(p.spells || p.spellChoices) && (
        <Row label="Zauber / Liturgien">
          {[
            ...(p.spells ?? []).map(s => `${s.name}${(variant?.spells?.[s.name] ?? s.value) !== undefined ? ` ${variant?.spells?.[s.name] ?? s.value}` : ''}`),
            ...(p.spellChoices ?? []).map(c => `${c.count === 1 ? 'eine' : c.count} Auswahl${c.value !== null ? ` auf ${c.value}` : ''}: ${c.options.map(o => o.name).join(', ')}`),
          ].join('; ')}
        </Row>
      )}
      {p.variants && !variant && <Row label="Varianten">{p.variants.map(v => `${v.name} (${v.apCost} AP)`).join(', ')}</Row>}
      {[...(p.notes ?? []), ...(variant?.notes ?? [])].length > 0 && (
        <Row label="Zusätzlich laut Wiki (nicht automatisch)">{[...(p.notes ?? []), ...(variant?.notes ?? [])].join('; ')}</Row>
      )}
      <a href={p.url} target="_blank" rel="noreferrer" className="inline-block text-gold-400 underline hover:text-gold-300">Im Regel-Wiki ansehen ↗</a>
    </dl>
  );
}

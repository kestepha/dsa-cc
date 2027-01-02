"""Alle Professionen mit Paket und Varianten aus dem Wiki.

  python3 scripts/wiki/crawl.py professions
  python3 scripts/wiki/gen_professions.py [zielordner]

Braucht traits.json, combatTechniques.json und spells.json (gen_traits.py, gen_reference.py) sowie talents.ts, species.ts und cultures.ts aus src/data/.
Schreibt professions.json und ergänzt in traitRecommendations.json Professionen, die dort fehlen.

professions_index.json legt fest, welche Profession (feste ID, Name) aus welchem Paket welcher Seite kommt (`pack`: Name des Pakets oder Nummer der Ansicht).
`names` ersetzt Kurznamen auf der Seite. `fixes` sind unsere Korrekturen je Feld: `wiki` ist, was die Seite sagte, `app`, was gelten soll (null = Feld entfällt).
Der Bericht (stderr) nennt Korrekturen, unter denen sich die Seite geändert hat, und Pakete im Wiki, die der Index nicht kennt.
"""
import concurrent.futures as cf, json, os, re, sys
from profession_page import SPEC, package, parse_profession, recommendations, requirements, spell, table_rows, view
from wikilib import BASE, CACHE, DATA, clean, fetch, field, page_lines, profession_packs

OUT = sys.argv[1] if len(sys.argv) > 1 else DATA
INDEX = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'professions_index.json')
changes = []  # was nach einem neuen Lauf zu prüfen ist
# Freie Budgets, die die App nicht kennt: nicht im Preis, dafür lernt man die Zauber selbst (Summe bleibt gleich)
FREE = r'^(Vier weitere Zauber|Weitere Liturgien|Zauber der Merkmalskenntnis|Zauberstile und magische SF|\d Zaubertricks|Ein Zaubertrick|Merkmalskenntnis \(nach Spezialgebiet\))$'


def key(t): return (t['id'], t.get('spec') if t['id'] == SPEC else None, t.get('option'))


def highest(ts):
    """Je SF nur die höchste Stufe ('Finte I' und 'Finte II')."""
    out = {}
    for t in ts:
        if key(t) not in out or out[key(t)]['level'] < t['level']: out[key(t)] = t
    return list(out.values())


def read(h, label, ap):
    """Paket einer Seitenansicht; freie Budgets (`FREE`) kennt die App nicht, sie zählen nicht zum Preis."""
    p, unread, _ = package(h, label)
    req = requirements(h, label)
    notes = req.pop('notes', [])
    if 'packageTraits' in p: p['packageTraits'] = highest(p['packageTraits'])
    for n in unread:
        name, cost = re.match(r'(.*?) \([^()]*\) (\d+) AP$', n).groups()
        if name == 'Ein Zaubertrick nach Wahl' and f'{name} aus' in clean(h):  # die Liste steht nur im Text
            text = clean(h).split(f'{name} aus')[1].split('.')[0]
            p['spellChoices'] = [{'count': 1, 'value': None, 'options': [spell(x.strip(), None) for x in text.split(',')]}]
        elif re.match(FREE, name):
            ap -= int(cost)
            notes.append(f'{name}{"" if "Merkmal" in name or "SF" in name else " nach Wahl"} für {cost} AP: nicht im Preis, selbst wählen')
        else: notes.append(f'{name} ({cost} AP)')
    return {'apCost': ap, **req, **p, **({'notes': notes} if notes else {})}


def delta(base, p, label):
    """Unterschiede eines Pakets zum Grundpaket als Variante."""
    v = {'apCost': p['apCost']}
    for k, start in (('talents', 0), ('combatTechniques', 6)):
        a, b = base.get(k, {}), p.get(k, {})
        if d := {n: b.get(n, start) for n in {**a, **b} if a.get(n, start) != b.get(n, start)}: v[k] = d
    a, b = [{s['name']: s.get('value') for s in x.get('spells', [])} for x in (base, p)]
    if d := {n: x for n, x in b.items() if n not in a or a[n] != x}: v['spells'] = d
    if d := [n for n in a if n not in b]: v['removeSpells'] = d
    for k in ('combatChoices', 'spellChoices'):
        if base.get(k, []) != p.get(k, []): v[k] = p.get(k, [])
    if p.get('languageAP') and p['languageAP'] != base.get('languageAP'): v['languageAP'] = p['languageAP']
    a, b = base.get('packageTraits', []), p.get('packageTraits', [])
    for t in b:  # die Tabelle nennt die Waffe nicht immer
        if t['id'] == 'magisch:bindung-des-bannschwerts' and not t.get('spec'): t.update({k: x[k] for x in a if x['id'] == t['id'] for k in ('option',) if k in x})
    if base.get('specChoice'): b = [t for t in b if ' oder ' not in t.get('spec', '')]
    add = [t for t in b if not any(key(t) == key(x) and x['level'] >= t['level'] for x in a)]
    gone = [t for t in a if not any(key(t) == key(x) for x in b)]
    if add: v['addTraits'] = add
    if d := [t['spec'] for t in gone if t.get('spec')]: v['removeSpecs'] = d
    if d := [t['id'] for t in gone if not t.get('spec')]: v['removeTraits'] = d
    if {t['id'] for t in add} & set(v.get('removeTraits', [])): changes.append(f'{label}: SF gleichzeitig neu und entfernt')
    a, b = base.get('requiredTraits', []), p.get('requiredTraits', [])
    if d := [t for t in b if not any(x['id'] == t['id'] for x in a)]: v['requiredTraits'] = d
    if d := [t['id'] for t in a if not any(x['id'] == t['id'] for x in b)]: changes.append(f'{label}: verlangt nicht mehr {d}')
    a, b = base.get('minProperties', {}), p.get('minProperties', {})
    if d := {k: b.get(k, 0) for k in {**a, **b} if a.get(k, 0) != b.get(k, 0)}: v['minProperties'] = d
    if p.get('cultureConstraint') and p['cultureConstraint'] != base.get('cultureConstraint'): v['cultureConstraint'] = p['cultureConstraint']
    a, b = base.get('notes', []), p.get('notes', [])
    if d := [n for n in b if n not in a]: v['notes'] = d
    if d := [n for n in a if n not in b and re.search(r' AP(\)$|:)', n)]: v['removeNotes'] = d
    if base.get('talentBudget') and not p.get('talentBudget'): v['talentBudget'] = None
    for k in ('curseAP', 'combatBudget'):
        if base.get(k) != p.get(k): changes.append(f'{label}: {k} {base.get(k)} -> {p.get(k)}')
    return v



def same(a, b):
    """Gleicher Inhalt; die Reihenfolge zählt nur bei Auswahlen (gespeicherte Helden verweisen mit der Nummer darauf)."""
    def norm(x):
        if isinstance(x, dict): return {k: [norm(c) for c in v] if v and k in ('combatChoices', 'spellChoices') else norm(v) for k, v in sorted(x.items()) if k not in ('url', 'kind')}
        return sorted((norm(y) for y in x), key=lambda y: json.dumps(y, sort_keys=True)) if isinstance(x, list) else x
    return norm(a) == norm(b)


def correct(o, fixes, label):
    for k, f in fixes.items():
        if same({k: o.get(k)}, {k: f['app']}): changes.append(f'{label}: Korrektur {k} nicht mehr nötig')
        elif not same({k: o.get(k)}, {k: f['wiki']}): changes.append(f'{label}: {k} im Wiki geändert, Korrektur prüfen: {json.dumps(o.get(k), ensure_ascii=False)}')
        o.pop(k, None)
        if f['app'] is not None: o[k] = f['app']
    return o


def build(entry):
    """(Profession samt Varianten nach ihrem Eintrag im Index, was daran zu prüfen ist)"""
    changes.clear()
    page = fetch(entry['page'])
    _, packs, _ = profession_packs(page)
    lines = page_lines(page)[1]
    labelled = parse_profession(lines, entry['id']) if 'Detaillierte Berechnung anzeigen' not in page and field(lines, 'AP-Wert') else None

    def load(pack, label):
        i = pack if isinstance(pack, int) else next((i for i, (n, _) in enumerate(packs) if n == pack), None)
        if i is None: changes.append(f'{label}: Paket {pack!r} fehlt auf der Seite'); return {}
        # Seiten mit mehreren Umschaltern (Nummer statt Name) nennen den Preis nur in der Tabelle
        h = view(page, i)
        for short, name in entry.get('names', {}).items(): h = h.replace(short, name)
        rows = table_rows(h)
        return read(h, label, sum(r[2] for r in rows) if rows and isinstance(pack, int) else packs[min(i, len(packs) - 1)][1])

    own = dict(labelled) if labelled else load(entry.get('pack', 0), entry['id'])
    variants = own.pop('variants', [])
    p = {'id': entry['id'], 'name': entry['name'], 'url': BASE + entry['page'], 'category': entry['category'], **correct(own, entry.get('fixes', {}), entry['id'])}
    for e in entry.get('variants', []):
        label = f"{entry['id']} / {e['name']}"
        if 'pack' not in e: v = {}  # nur im Index beschrieben
        elif labelled: v = {k: x for k, x in next((v for v in variants if v['name'] == e['pack']), {}).items() if k not in ('id', 'name')}
        else:
            full = load(e['pack'], label)
            v = delta(p, full, label) if full.get('talents') else {k: full[k] for k in ('apCost',) if k in full}
        p.setdefault('variants', []).append({'id': e['id'], 'name': e['name'], **correct(v, e.get('fixes', {}), label)})
    return p, list(changes)


def unknown(index):
    """Pakete im Wiki, die der Index weder verwendet noch ausdrücklich auslässt."""
    pages = json.load(open(os.path.join(CACHE, 'professions.json'), encoding='utf-8'))
    used = {}
    for e in index['professions']:
        for x in [e, *e.get('variants', [])]: used.setdefault(e['page'], set()).add(x.get('pack', 0))
    for page, info in pages.items():
        names = [n for n, _ in info['packs']]
        skip = index['skip'].get(page, [])
        if page not in used: yield f"{page}: {info['title']} ({len(names)} Pakete)"
        elif not any(isinstance(x, int) and x > 0 for x in used[page]):
            yield from (f'{page}: {n}' for i, n in enumerate(names) if n not in used[page] and i not in used[page] and n not in skip)
    yield from (f'{page}: nicht mehr in den Übersichten' for page in used if page not in pages and page not in index['skip'])


def main():
    index = json.load(open(INDEX, encoding='utf-8'))
    with cf.ProcessPoolExecutor(4) as ex: built = list(ex.map(build, index['professions'], chunksize=10))
    professions = sorted((p for p, _ in built), key=lambda p: p['name'].lower())
    with open(os.path.join(OUT, 'professions.json'), 'w', encoding='utf-8') as f: f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in professions) + '\n]\n')
    path = os.path.join(OUT, 'traitRecommendations.json')
    rec = json.load(open(path if os.path.exists(path) else os.path.join(DATA, 'traitRecommendations.json'), encoding='utf-8'))
    for e in index['professions']:
        if e['id'] not in rec['profession']: rec['profession'][e['id']] = recommendations(view(fetch(e['page']), e['pack'] if isinstance(e.get('pack'), int) else 0))
    with open(path, 'w', encoding='utf-8') as f: f.write(json.dumps(rec, ensure_ascii=False, indent=1) + '\n')
    print('PRÜFEN', *(c for _, cs in built for c in cs), 'NICHT IM INDEX', *unknown(index), sep='\n', file=sys.stderr)
    print(f'{len(professions)} Professionen, {sum(len(p.get("variants", [])) for p in professions)} Varianten', file=sys.stderr)


if __name__ == '__main__':
    main()

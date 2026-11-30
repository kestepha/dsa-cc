"""Alle Professionen mit Paket (Talente, Kampftechniken, SF, Zauber/Liturgien, Sprachen-Budget) und Varianten.

  python3 scripts/wiki/crawl.py professions
  python3 scripts/wiki/gen_professions.py [zielordner]

Braucht traits.json, combatTechniques.json und spells.json (gen_traits.py, gen_reference.py) sowie
talents.ts, species.ts und cultures.ts aus src/data/. Schreibt professions.json (ohne Zielordner nach src/data/).
Nicht auswertbare Teile landen als `notes` in den Daten und als Bericht auf stderr.
"""
import json, os, re, sys
from collections import Counter
from crawl import nav_links
from wikilib import BASE, CACHE, DATA, ROMAN, fetch, field, page_lines, slug, split_top

OUT = sys.argv[1] if len(sys.argv) > 1 else DATA
SF_KINDS = ['allgemein', 'kampf', 'magisch', 'karmal']
PROPS = 'MU|KL|IN|CH|FF|GE|KO|KK'
COUNT = {'ein': 1, 'eine': 1, 'einen': 1, 'einer': 1, 'zwei': 2, 'drei': 3, 'vier': 4, 'fünf': 5}
SUBGROUPS = {'Pro_K%C3%A4mpfer.html': 'kämpfer', 'Pro_Ordensleute.html': 'ordensleute', 'Pro_Profane.html': 'profane',
             'Pro_Zauberer.html': 'zauberer', 'Pro_Geweihte.html': 'geweihte'}
TALENT_FIELDS = ['Körper', 'Gesellschaft', 'Natur', 'Wissen', 'Handwerk']
SPELL_FIELDS = ['Zauber', 'Zauber/Magische Handlungen', 'Zaubersprüche', 'Zaubertänze', 'Animistenkräfte', 'Liturgien', 'Ein Zaubertrick aus folgender Liste']
report = []

traits = json.load(open(os.path.join(DATA, 'traits.json')))
ordered = sorted(traits, key=lambda t: '(*)' in t['name'])  # Varianten mit (*) nur als Ausweichtreffer
talent_names = set(re.findall(r"\{ name: '([^']+)'", open(os.path.join(DATA, 'talents.ts')).read()))
kt_names = [k['name'] for k in json.load(open(os.path.join(DATA, 'combatTechniques.json')))]
spells = {s['name'].lower(): s for s in json.load(open(os.path.join(DATA, 'spells.json')))}
species = {n.lower(): i for i, n in re.findall(r"id: '([^']+)',\s*name: '([^']+)'", open(os.path.join(DATA, 'species.ts')).read())}
cultures = {n.lower(): i for i, n in re.findall(r"id: '([^']+)', name: '([^']+)'", open(os.path.join(DATA, 'cultures.ts')).read())}


def match_trait(text, kinds):
    """'Prinzipientreue II (Boronkirche) (–20 AP)' -> {'id', 'level', 'spec'} oder None."""
    s = re.sub(r'\s*\(\s*[–-]?\s*\d+\s*AP\)\s*$', '', text.strip())
    s = re.sub(r'\s*\[[^\]]*\]', '', s)
    s = re.sub(r'^(Vorteile?|Nachteile?|Sonderfertigkeit(en)?|SF)\s*:?\s+', '', s).strip()
    level = 1
    m = re.search(r'\s(I|II|III|IV|V|VI|VII)(?=\s*(\(|$))', s)
    if m:
        level, s = ROMAN.index(m.group(1)) + 1, (s[:m.start()] + s[m.end():]).strip()
    low = s.lower()
    flat = lambda x: re.sub(r'[\s\-]+', '', x.lower())  # 'Seekrieger- Stil' == 'Seekrieger-Stil'
    cand = [t for t in ordered if t['kind'] in kinds]
    for t in cand:
        if flat(t['name']) == flat(s):
            return {'id': t['id'], 'level': min(level, t['maxLevel'])}
    m = re.match(r'^(.*?)\s*\((.*)\)$', s)
    if m:
        for t in cand:
            if m.group(1).lower() in (t['name'].lower(), re.sub(r'\s*\(.*\)$', '', t['name']).lower()):
                return {'id': t['id'], 'level': min(level, t['maxLevel']), 'spec': m.group(2)}
    best = None  # 'Fertigkeitsspezialisierung Gassenwissen' -> Fertigkeitsspezialisierung (Talente), Spezifikation Gassenwissen
    for t in cand:
        base = re.sub(r'\s*(\(.*\)|…)\s*$', '', t['name']).lower()
        if len(base) >= 5 and low.startswith(base + ' ') and (not best or len(base) > best[0]):
            best = (len(base), t, s[len(base):].strip())
    if best:
        return {'id': best[1]['id'], 'level': min(level, best[1]['maxLevel']), 'spec': best[2]}
    return None


def package_trait(m):
    t = next(x for x in traits if x['id'] == m['id'])
    if t.get('options'):
        m['option'] = t['options'][0]['label']
    return m


def parse_choice(seg, known=None):
    """'eine der folgenden Kampftechniken 12: A, B oder C' -> {'count', 'value', 'options'}"""
    head, _, rest = seg.partition(':')
    m = re.match(r'^(\w+)\b', head.strip())
    count = COUNT.get(m.group(1).lower(), 1) if m else 1
    val = re.search(r'(\d+)\s*$', head.strip())
    if known:  # Kommas fehlen im Wiki manchmal ('Hiebwaffen Kettenwaffen'), daher bekannte Namen suchen
        options = [k for k in known if re.search(r'(?<!\w)' + re.escape(k) + r'(?!\w)', rest)]
    else:
        options = [o.strip(' .') for o in re.split(r',|\boder\b|\bund\b', rest) if o.strip(' .')]
    return {'count': count, 'value': int(val.group(1)) if val else None, 'options': options}


CHOICE = r'(?:^|,\s*)((?:ein|eine|einen|einer|zwei|drei|vier|fünf)\s+(?:der\s+folgenden|Zaubertricks?|aus|weitere)\b.*)$'


def parse_valued(text, known_names, kind_for):
    """Liste 'Name 5, Name 7; eine der folgenden … 5: A, B' -> (fest {name: wert}, Auswahlen, Notizen)."""
    fixed, choices, notes = {}, [], []
    if not text or re.fullmatch(r'\s*(–|-|keine)\s*', text):
        return fixed, choices, notes
    for seg in split_top(text, ';'):
        m = re.search(CHOICE, seg, re.I)
        if m and ':' in m.group(1):
            choices.append(parse_choice(m.group(1), known_names if kind_for == 'kt' else None))
            seg = seg[:m.start()]
        for item in split_top(seg, ','):
            mm = re.match(r'^(.+?)\s+(\d+)(?:\s*/\s*\d+)*$', item)  # 'Gardianum 7 / 10 / 10' (je Erfahrungsgrad) -> erster Wert
            name, val = (mm.group(1).strip(), int(mm.group(2))) if mm else (item.strip(' .'), None)
            if kind_for == 'talent':
                if name in talent_names and val is not None:
                    fixed[name] = val
                else:
                    notes.append(item)
            elif kind_for == 'kt':
                if name in known_names and val is not None:
                    fixed[name] = val
                else:
                    notes.append(item)
            else:
                fixed[name] = val
    return fixed, choices, notes


def spell_entry(name, value):
    s = spells.get(name.lower()) or spells.get(re.sub(r'\s*\(.*\)$', '', name).lower())
    e = {'name': name}
    if value is not None:
        e['value'] = value
    if s:
        e['kind'], e['url'] = s['kind'], s['url']
    return e


def categories(index):
    cat = {}
    for page, label in SUBGROUPS.items():
        frontier, seen = [page], {page}
        for _ in range(3):
            nxt = []
            for p in frontier:
                for h in nav_links(fetch(p)):
                    if h in seen or h in SUBGROUPS:
                        continue
                    seen.add(h)
                    if h in index:
                        cat.setdefault(h, label)
                    if os.path.exists(os.path.join(CACHE, '')) and (h in index or h.lower().startswith('pro')):
                        nxt.append(h)
            frontier = nxt
    return cat


def lookup(table, name):
    """Spezies/Kultur-ID zu einem Wiki-Namen; erlaubt Kurzformen ('Thorwal' -> Thorwaler, 'Zyklopeninseln' -> Zyklopäer)."""
    n = name.lower()
    if n in table:
        return table[n]
    for k, v in table.items():
        common = len(os.path.commonprefix([k, n]))
        if common >= 6 or (common >= 4 and (k.startswith(n) or n.startswith(k))):
            return v
    return None


def parse_prerequisites(text, pid):
    out = {'minProperties': {}, 'requiredTraits': [], 'speciesConstraint': [], 'cultureConstraint': [], 'notes': []}
    ctx = None
    for seg in split_top(text or '', ',;'):
        if re.fullmatch(r'(keine|–|-)\.?', seg, re.I):
            continue
        props = re.findall(rf'\b({PROPS})\s+(\d+)\b', seg)
        if props and re.match(rf'^({PROPS})\s+\d+', seg):
            for k, v in props:
                out['minProperties'][k] = max(int(v), out['minProperties'].get(k, 0))
            continue
        m = re.match(r'^(Spezies|Kultur)\s*:?\s+(.*)$', seg)
        if m:
            table, key = (species, 'speciesConstraint') if m.group(1) == 'Spezies' else (cultures, 'cultureConstraint')
            for n in re.split(r'\boder\b|/', m.group(2)):
                cid = lookup(table, n.strip())
                (out[key].append(cid) if cid else out['notes'].append(f'{m.group(1)} {n.strip()}'))
            continue
        km = re.match(r'^(Vorteile?|Nachteile?|Sonderfertigkeit(?:en)?|SF)\b', seg)
        if km:
            ctx = 'vorteil' if km.group(1).startswith('Vorteil') else 'nachteil' if km.group(1).startswith('Nachteil') else 'sf'
        kinds = ['vorteil'] if ctx == 'vorteil' else ['nachteil'] if ctx == 'nachteil' else SF_KINDS if ctx == 'sf' else ['vorteil', 'nachteil'] + SF_KINDS
        if re.match(r'^(Geschlecht|männlich|weiblich)|Sprachen', seg) or re.match(r'^[A-ZÄÖÜ][\wäöüß& ]+ \d+\b', seg) and seg.split(' (')[0].rsplit(' ', 1)[0] in talent_names:
            out['notes'].append(seg)  # Geschlecht, Talent-Mindestwerte: nur Hinweis
            continue
        hit = match_trait(seg, kinds) or match_trait(seg, ['vorteil', 'nachteil'] + SF_KINDS)
        if hit:
            out['requiredTraits'].append(package_trait(hit))
        else:
            out['notes'].append(seg)
            report.append(f'{pid}: Voraussetzung nicht erkannt: {seg!r}')
    return {k: v for k, v in out.items() if v}


def parse_sf(text, pid):
    traits_, notes, lang = [], [], None
    for seg in split_top(text or '', ','):
        m = re.match(r'^(Sprachen(?: und Schriften)?)\s+für insgesamt\s+(\d+)', seg)
        if m:
            lang = {'ap': int(m.group(2)), 'scripts': 'Schriften' in m.group(1)}
            continue
        hit = match_trait(seg, SF_KINDS)
        if hit:
            traits_.append(package_trait(hit))
        else:
            notes.append(seg)
            report.append(f'{pid}: SF nicht erkannt: {seg!r}')
    return traits_, notes, lang


def parse_variant(line, base, pid):
    m = re.match(r'^#?\s*(.+?)\s*\((\d+)\s*AP\)\s*:\s*(.*)$', line)
    if not m:
        return None
    v = {'id': slug(m.group(1)), 'name': m.group(1), 'apCost': int(m.group(2))}
    talents, kts, spells_, add, remove, notes = {}, {}, {}, [], [], []
    for seg in split_top(m.group(3), ';,'):
        seg = re.sub(r'^SF\s*:\s*', '', seg).strip()
        mm = re.match(r'^(.+?)\s+(\d+)\s+statt\s+(\d+)$', seg)
        if mm:
            name, val = mm.group(1).strip(), int(mm.group(2))
            if name in talent_names: talents[name] = val
            elif name in kt_names: kts[name] = val
            elif any(s['name'] == name for s in base.get('spells', [])): spells_[name] = val
            else: notes.append(seg)
            continue
        mm = re.match(r'^(?:keine?n?|ohne)\s+(.*)$', seg)
        if mm:
            hit = match_trait(mm.group(1), SF_KINDS)
            (remove.append(hit['id']) if hit else notes.append(seg))
            continue
        hit = match_trait(seg, SF_KINDS)
        (add.append(package_trait(hit)) if hit else notes.append(seg))
    for key, val in [('talents', talents), ('combatTechniques', kts), ('spells', spells_), ('addTraits', add), ('removeTraits', remove), ('notes', notes)]:
        if val:
            v[key] = val
    if notes:
        report.append(f'{pid} / {v["name"]}: Variante teilweise als Text: {notes}')
    return v


def main():
    index = json.load(open(os.path.join(CACHE, 'professions.json')))
    cat = categories(index)
    out, seen = [], Counter()
    for page, info in index.items():
        title, lines = page_lines(fetch(page))
        title = title.rstrip('*').strip()
        pid = slug(title)
        seen[pid] += 1
        if seen[pid] > 1:
            pid = f'{pid}-{seen[pid]}'
        ap = re.search(r'(\d+)', field(lines, 'AP-Wert')) or next((m for l in lines for m in [re.match(r'^AP-Wert\s*(\d+)', l)] if m), None)  # Gladiatorin: ohne Doppelpunkt
        p = {'id': pid, 'name': title, 'url': BASE + page, 'category': cat.get(page, 'profane' if info['root'] == 'Pro_Weltlich.html' else SUBGROUPS[info['root']]),
             'apCost': int(ap.group(1)) if ap else 0, 'prerequisites': field(lines, 'Voraussetzungen')}
        p.update(parse_prerequisites(p['prerequisites'], pid))
        sf, sf_notes, lang = parse_sf(field(lines, 'Sonderfertigkeiten'), pid)
        if sf: p['packageTraits'] = sf
        if lang: p['languageAP'] = lang
        kt, kt_choices, kt_notes = parse_valued(field(lines, 'Kampftechniken'), kt_names, 'kt')
        if kt: p['combatTechniques'] = kt
        if kt_choices: p['combatChoices'] = kt_choices
        talents, notes = {}, sf_notes + kt_notes
        for f in TALENT_FIELDS:
            fx, ch, nt = parse_valued(field(lines, f), None, 'talent')
            talents.update(fx)
            notes += nt + [f'{f}: Auswahl {c}' for c in ch]
        if talents: p['talents'] = talents
        sp, sp_choices = [], []
        for f in SPELL_FIELDS:
            fx, ch, nt = parse_valued(field(lines, f), None, 'spell')
            sp += [spell_entry(n, v) for n, v in fx.items()]
            sp_choices += [{**c, 'options': [spell_entry(o, None) for o in c['options']]} for c in ch]
        if sp: p['spells'] = sp
        if sp_choices: p['spellChoices'] = sp_choices
        start = next((i for i, l in enumerate(lines) if re.match(r'^Varianten?\b', l)), None)
        variants = []
        for l in (lines[start + 1:] if start is not None else []):
            if re.match(r'^Publikation|^Errata|^Anmerkung', l):
                break
            v = parse_variant(l, p, pid)
            if v: variants.append(v)
        if variants: p['variants'] = variants
        if notes:
            p['notes'] = p.get('notes', []) + notes
            report.append(f'{pid}: als Text: {notes}')
        out.append(p)
    out.sort(key=lambda p: p['name'].lower())
    open(os.path.join(OUT, 'professions.json'), 'w').write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in out) + '\n]\n')
    print('\n'.join(report), file=sys.stderr)
    print(f'{len(out)} Professionen, {sum(len(p.get("variants", [])) for p in out)} Varianten, Kategorien {Counter(p["category"] for p in out)}', file=sys.stderr)


if __name__ == '__main__':
    main()

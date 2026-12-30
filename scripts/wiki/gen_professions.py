"""Alle Professionen mit Paket (Talente, Kampftechniken, SF, Zauber/Liturgien, Sprachen-Budget) und Varianten.

  python3 scripts/wiki/crawl.py professions
  python3 scripts/wiki/gen_professions.py [zielordner]

Braucht traits.json, combatTechniques.json und spells.json (gen_traits.py, gen_reference.py) sowie
talents.ts, species.ts und cultures.ts aus src/data/. Schreibt professions.json (ohne Zielordner nach src/data/).
Nicht auswertbare Teile landen als `notes` in den Daten und als Bericht auf stderr.
"""
import functools, json, os, re, sys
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
SPELL_FIELDS = ['Zauber', 'Zauber/Magische Handlungen', 'Zauber/Rituale', 'Rituale', 'Zaubersprüche', 'Zaubertänze', 'Zaubermelodien', 'Zaubermelodie', 'Herrschaftsritual', 'Zauberrunen', 'Animistenkräfte', 'Liturgien', 'Ein Zaubertrick aus folgender Liste']
# Professionen mit drei Paketen (erfahren/kompetent/meisterlich) auf einer Seite: höhere Stufen werden Varianten.
# Dazu je Seite, was vor dem Auswerten ersetzt wird: Kurznamen und fehlende Trennzeichen
GRADE_SUFFIX = ' (erfahren/kompetent/meisterlich)'
GRADED = {
    'Geisterbeschwörer' + GRADE_SUFFIX: {
        'Bindung (Geister) niedere und mittlere': 'Bindung (Geister) [niedere], Bindung (Geister) [mittlere]', 'Rudelbeschwörung I ': 'Rudelbeschwörung I (Geister) ',
        'Rudelbeschwörung II': 'Rudelbeschwörung II (Geister)', 'Zirkelmeister': 'Zirkelmeister (Geister)'},
    'Elementarist' + GRADE_SUFFIX: {'I+II': 'II'},
    'Nekromantin' + GRADE_SUFFIX: {'I+II': 'II', 'Alchimie 5/6/11 ': 'Alchimie 5/6/11, '},
    'Feenritter': {'10Gesellschaft:': '10\nGesellschaft:', 'Finte II und Wuchtschlag II': 'Finte II, Wuchtschlag II'},
}
# Schreibweise auf den Professionsseiten -> Name der SF, (Spezifikation), [Option]
SF_ALIASES = {
    'Seenritter-Stil': 'Seenritter',
    'Bindung des Adoru-Zepters': 'Bindung des Stabes (Adoru-Zepter)',  # laut Wiki-Seite 'Adoru-Zepter' dieselbe SF unter anderem Namen
    'Bindung des Schwerts': 'Bindung des Bannschwerts [Schwerter]',
    'Rashduler Dämomologen': 'Scholar der Rashduler Dämonologen',
    'Scholar des Halib abu‘l Ketab': 'Scholar des Halib abu’l Ketab',  # anderer Apostroph
    'Scholar Akademie der Geistreisen zu Belhanka': 'Scholar der Akademie der Geistreisen zu Belhanka',
    'Scholar der Dunklen Halle zu Brabak': 'Scholar der Dunklen Halle der Geister zu Brabak',
    'Scholar der Schule des magischen Wissens zu Methumis': 'Scholar der Akademie des Magischen Wissens zu Methumis',
}
# Voraussetzungen, die auf der Professionsseite fehlen: Profession -> Ergänzung
MISSING_PREREQUISITES = {'rhodensteinerin': 'Sonderfertigkeit Tradition (Rondrakirche)'}  # nicht im AP-Wert enthalten, kostet wie beim Rondrageweihten extra
SPELL_LABEL = rf'^({"|".join(map(re.escape, SPELL_FIELDS))})\s*:\s*'
# Schreibweise auf den Professionsseiten -> Name der Tradition-SF
TRADITIONS = {'Hexe': 'Hexen', 'Elf': 'Elfen', 'Druide': 'Druiden', 'Schelm': 'Schelme', 'Namenloser': 'Namenloser Kult', 'Tairachkult': 'Tairachschamane'}
# Kurznamen und Tippfehler auf den Professionsseiten -> Name in spells.json
SPELL_ALIASES = {
    'Analys': 'Analys Arkanstruktur', 'Balsam': 'Balsam Salabunde', 'Blitz': 'Blitz dich find', 'Odem': 'Odem Arcanum',
    'Geistessenz': 'Geisteressenz', 'Grußwort': 'Grußworte', 'Invovatio Minima': 'Invocatio Minima',
    'Hagelschlag': 'Hagelschlag und Sturmgebrüll', 'Langer Lulatsch Kleiner Dotz': 'Langer Lulatsch, Kleiner Dotz', 'Siegel des Grabs': 'Siegel des Grabes',
    'Kriesgbemalung': 'Kriegsbemalung', 'Objektofixo': 'Objectofixo', 'Projektimago': 'Projectimago', 'Tabuzone': 'Tabu-Zone', 'Würzen': 'Würze',
}
# AP-Guthaben des erfahrenen Elementaristen ('*) … AP-Guthaben von 7 AP'), im AP-Wert enthalten:
# Dschinnenruf aktivieren (3) und Elementarer Diener von 10 auf 12 (4)
ELEMENTARIST_CREDIT = {'Dschinnenruf': 3, 'Elementarer Diener': 4}
report = []
unknown = Counter()  # Zaubernamen ohne Eintrag in spells.json

traits = json.load(open(os.path.join(DATA, 'traits.json')))
ordered = sorted(traits, key=lambda t: '(*)' in t['name'])  # Varianten mit (*) nur als Ausweichtreffer
talent_names = set(re.findall(r"\{ name: '([^']+)'", open(os.path.join(DATA, 'talents.ts')).read()))
kt_names = [k['name'] for k in json.load(open(os.path.join(DATA, 'combatTechniques.json')))]
spell_list = json.load(open(os.path.join(DATA, 'spells.json')))
# Zauberrunen stehen im Paket ohne den Zusatz in Klammern ('Friedensrune' statt 'Friedensrune (Fjöterlundruna)')
spells = {s['name'].split(' (')[0].lower(): s for s in spell_list if s.get('spread') == 'Runenschöpfer'}
spells.update({s['name'].lower(): s for s in spell_list})
species = {n.lower(): i for i, n in re.findall(r"id: '([^']+)',\s*name: '([^']+)'", open(os.path.join(DATA, 'species.ts')).read())}
cultures = {n.lower(): i for i, n in re.findall(r"id: '([^']+)', name: '([^']+)'", open(os.path.join(DATA, 'cultures.ts')).read())}


def match_trait(text, kinds):
    """'Prinzipientreue II (Boronkirche) (–20 AP)' -> {'id', 'level', 'spec'} oder None."""
    hit = find_trait(text, tuple(kinds))
    return hit and dict(hit)


@functools.lru_cache(None)  # der Abgleich mit über 2000 Einträgen dauert, dieselben SF kommen hundertfach vor
def find_trait(text, kinds):
    s = re.sub(r'\s*\(\s*[–-]?\s*\d+\s*AP\)\s*$', '', text.strip())
    s = re.sub(r'\s*\[[^\]]*\]', '', s)
    s = re.sub(r'^(Vorteile?|Nachteile?|Sonderfertigkeit(en)?|SF)\s*:?\s+', '', s).strip()
    level = 1
    m = re.search(r'\s(I|II|III|IV|V|VI|VII)(?=\s*(\(|$))', s)
    if m:
        level, s = ROMAN.index(m.group(1)) + 1, (s[:m.start()] + s[m.end():]).strip()
    m = re.match(r'^Tradition \((.*?)\)', s)
    if m:  # nie raten: ohne passende Tradition lieber in den Bericht
        name = f'Tradition ({TRADITIONS.get(m.group(1), m.group(1))})'.lower()
        t = next((t for t in traits if t['name'].lower() == name and t['kind'] in kinds), None)
        return {'id': t['id'], 'level': 1} if t else None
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
        if len(base) >= 5 and low.startswith(base + ' ') and not low[len(base) + 1:].startswith(('des ', 'der ')) and (not best or len(base) > best[0]):
            best = (len(base), t, s[len(base):].strip())
    if best:
        return {'id': best[1]['id'], 'level': min(level, best[1]['maxLevel']), 'spec': best[2]}
    return None


def package_trait(m, option=None):
    t = next(x for x in traits if x['id'] == m['id'])
    if t.get('options') and not any(m.get('spec', '').startswith(o['label']) for o in t['options']):  # Fertigkeitsspezialisierung nennt das Talent in `spec`
        labels = [o['label'] for o in t['options']]
        m['option'] = option if option in labels else labels[0]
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
            c = parse_choice(m.group(1), known_names if kind_for == 'kt' else None)
            seg = seg[:m.start()]
            if kind_for == 'spell':  # Einträge mit Wert hinter der Trickliste gehören fest zum Paket (Komma statt Semikolon im Wiki)
                valued = [o for o in c['options'] if re.search(r'\d$', o)]
                c['options'] = [t for o in c['options'] if o not in valued for t in split_tricks(o)]
                seg = ', '.join([seg] * bool(seg.strip()) + valued)
            if c['options']:
                choices.append(c)
            else:
                notes.append(m.group(1))
        for item in split_top(seg, ','):
            if kind_for == 'spell':
                item = re.sub(SPELL_LABEL, '', item)  # 'Animistenkräfte: Harte Haut 3' mitten in der Liste
            # Bei Zaubern fehlt manchmal das Leerzeichen ('Illusionsbann4')
            mm = re.match(r'^(.*(?:[^\W\d_]|\)))\s*(\d+)(?:\s*/\s*\d+)*$' if kind_for == 'spell' else r'^(.+?)\s+(\d+)(?:\s*/\s*\d+)*$', item)  # 'Gardianum 7 / 10 / 10' (je Erfahrungsgrad) -> erster Wert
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
            elif ' oder ' in name:  # 'Archofaxius oder Ignifaxius 7'
                choices.append({'count': 1, 'value': val, 'options': name.split(' oder ')})
            else:
                fixed[name] = val
    return fixed, choices, notes


def find_spell(name):
    """Eintrag aus spells.json; '(Elfen)' u. Ä. nennt nur die Tradition, in der der Zauber gelernt wurde."""
    base = re.sub(r'\s*\((Elfen|Hexen|Druiden|Scharlatane|Gildenmagier)\)$', '', name)
    # Kurznamen zuerst: 'Hagelschlag' ist im Paket das Ritual, nicht der gleichnamige Hexenfluch
    return spells.get(SPELL_ALIASES.get(base, name).lower()) or spells.get(base.lower())


def blessings(name):
    """'Die Zwölf Segnungen (außer Eidsegen und Grabsegen)' -> Namen der einzelnen Segnungen, sonst None."""
    m = re.match(r'^(Die Zwölf|Sechs) Segnungen(?: \(außer (.*)\))?$', name)
    if not m:
        return None
    without = re.split(r', | und ', m.group(2) or '')
    names = [s['name'] for s in spell_list if s['kind'] == 'Segnung' and not any(w and s['name'].endswith(w) for w in without)]
    # 'Sechs Segnungen' nennt nur der Numinorupriester: die mit seiner Verbreitung
    return names if m.group(1) == 'Die Zwölf' else [n for n in names if 'Numinoru' in spells[n.lower()]['spread']]


def element_choice(name, value):
    """'(Element-)faxius 10' -> Auswahl aus den Zaubern der sechs Elemente, sonst None."""
    m = re.match(r'^\(Element-\)(\w+)$', name)
    if not m:
        return None
    # Nebelwand gehört zu keinem Element (Faktor C, der AP-Wert des Pakets rechnet mit B)
    names = [s['name'] for s in spell_list if s['kind'] == 'Zauber' and s['name'].endswith(m.group(1)) and s['name'] != 'Nebelwand']
    return {'count': 1, 'value': value, 'options': names}


def split_tricks(option):
    """'Lockruf Regenbogenaugen' -> beide Tricks, wenn im Wiki das Komma fehlt."""
    option = option.split(':')[-1].strip()
    words = option.split(' ')
    if not find_spell(option):
        for i in range(1, len(words)):
            pair = [' '.join(words[:i]), ' '.join(words[i:])]
            if all(find_spell(x) for x in pair):
                return pair
    return [option]


def spell_fields(lines):
    """Inhalt aller Zauberfelder; Listen gehen im Wiki oft über mehrere Zeilen, auch ein Eintrag je Zeile."""
    out, i = [], 0
    while i < len(lines):
        m = re.match(SPELL_LABEL, lines[i], re.I)
        if not m:
            i += 1
            continue
        trick = 'zaubertrick' in m.group(1).lower()
        v = lines[i] if trick else lines[i][m.end():]
        i += 1
        multi = not v or v.endswith((':', ','))
        while multi and i < len(lines) and (re.match(r'^(ein|eine|einen|zwei|drei)\s+Zaubertricks?\b', lines[i], re.I) or not re.match(r'^[A-ZÄÖÜ][^,;:]*:|^Varianten?\b|^Publikation', lines[i])):
            v += (' ' if not v or v.endswith((':', ',', ';')) else ', ') + lines[i]
            i += 1
        out.append(v.strip(' ,'))
    return out


def spell_entry(name, value):
    s = find_spell(name)
    e = {'name': s['name'] if s else name}
    if not s:
        unknown[name] += 1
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
    plain = lambda s: s.replace('ä', 'a')  # 'Bornland' -> Bornländer
    n = name.lower()
    if n in table:
        return table[n]
    for k, v in table.items():
        k, n = plain(k), plain(n)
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
    traits_, notes, lang, curses = [], [], None, None
    for seg in split_top(re.sub(r'\. (?=Scholar )', ', ', text or ''), ','):  # Punkt statt Komma
        m = re.match(r'^(Sprachen(?: und Schriften)?)\s+für insgesamt\s+(\d+)', seg)
        if m:
            lang = {'ap': int(m.group(2)), 'scripts': 'Schriften' in m.group(1)}
            continue
        m = re.match(r'^Flüche für insgesamt\s+(\d+)', seg)
        if m:
            curses = int(m.group(1))
            continue
        seg = SF_ALIASES.get(seg, seg)
        hit = match_trait(seg, SF_KINDS)
        if hit:
            option = re.search(r'\[(.*)\]$', seg)
            traits_.append(package_trait(hit, option and option.group(1)))
        else:
            notes.append(seg)
            report.append(f'{pid}: SF nicht erkannt: {seg!r}')
    return traits_, notes, lang, curses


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
            elif any(s['name'] == (find_spell(name) or {'name': name})['name'] for s in base.get('spells', [])): spells_[(find_spell(name) or {'name': name})['name']] = val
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


def grade_lines(lines, i, fixes):
    """Werte je Erfahrungsgrad ('7 / 10 / 12') und Listen je Stufe auf die Stufe i (0 = erfahren) festlegen."""
    text = '\n'.join(lines)
    for old, new in fixes.items():
        if old not in text:
            report.append(f'{lines[0]}: {old!r} steht nicht mehr auf der Seite')
        text = text.replace(old, new)
    out = []
    for l in text.split('\n'):
        l = re.sub(r'(\d+|–\*?) ?/ ?(\d+) ?/ ?(\d+)', lambda m: m.group(i + 1), l)
        l = re.sub(r'(?<=[:,;]) [^:,;]+ –\*?(?:,|$)', '', l)  # '–': auf dieser Stufe nicht im Paket
        if re.match(r'Sonderfertigkeiten|Voraussetzungen', l):
            label, rest = l.split(': ', 1)
            parts = rest.split(' / ')
            rest = parts[0]
            for part in parts[1:i + 1]:  # 'zusätzlich …' ergänzt die Stufe davor, sonst steht dort die ganze Liste
                rest = f'{rest}, {part[len("zusätzlich "):]}' if part.startswith('zusätzlich ') else part
            l = f'{label}: {rest}'
        out.append(l)
    return out


def grade_variant(base, p, grade):
    """Abweichungen der höheren Stufe als Variante; die App nimmt sie automatisch ab diesem Erfahrungsgrad."""
    assert {t['id'] for t in base['packageTraits']} <= {t['id'] for t in p['packageTraits']}, 'höhere Stufe ohne SF der niedrigeren'
    assert base.get('requiredTraits') == p.get('requiredTraits')
    v = {'id': slug(grade), 'name': grade, 'apCost': p['apCost'], 'erfahrungsgradId': slug(grade)}
    own = {s['name']: s.get('value') for s in base.get('spells', [])}
    for key, val in [('minProperties', p.get('minProperties')),
                     ('talents', {k: x for k, x in p['talents'].items() if base['talents'].get(k) != x}),
                     ('combatTechniques', {k: x for k, x in p['combatTechniques'].items() if base['combatTechniques'].get(k) != x}),
                     ('spells', {s['name']: s['value'] for s in p.get('spells', []) if own.get(s['name']) != s.get('value')}),
                     ('combatChoices', p.get('combatChoices') if p.get('combatChoices') != base.get('combatChoices') else None),
                     ('spellChoices', p.get('spellChoices') if p.get('spellChoices') != base.get('spellChoices') else None),
                     # je SF nur die höchste Stufe ('Rudelbeschwörung I … / zusätzlich Rudelbeschwörung II')
                     ('addTraits', list({(t['id'], t.get('option')): t for t in p['packageTraits'] if t not in base['packageTraits']}.values())),
                     ('notes', [n for n in p.get('notes', []) if n not in base.get('notes', [])])]:
        if val:
            v[key] = val
    return v


def parse_profession(lines, pid, title, page, category):
    ap = re.search(r'(\d+)', field(lines, 'AP-Wert')) or next((m for l in lines for m in [re.match(r'^AP-Wert\s*(\d+)', l)] if m), None)  # Gladiatorin: ohne Doppelpunkt
    p = {'id': pid, 'name': title, 'url': BASE + page, 'category': category,
         'apCost': int(ap.group(1)) if ap else 0, 'prerequisites': field(lines, 'Voraussetzungen')}
    i = next((i for i, l in enumerate(lines) if l.startswith('Voraussetzungen')), len(lines)) + 1
    while p['prerequisites'] and not p['prerequisites'].endswith((')', '.')) and i < len(lines) and not re.match(r'^[A-ZÄÖÜ][^,;()]*:', lines[i]):
        p['prerequisites'] += ' ' + lines[i]  # Zeilenumbruch mitten im Feld
        i += 1
    p['prerequisites'] = re.sub(r'^(Spezies \w+) (?=Vorteil )', r'\1, ', p['prerequisites'])  # fehlendes Komma
    p.update(parse_prerequisites(', '.join(filter(None, [p['prerequisites'], MISSING_PREREQUISITES.get(pid)])), pid))
    for t in p.get('requiredTraits', []):
        wiki = re.search(r'Tradition \([^)]*\)\s*\((\d+) AP\)', p['prerequisites'])
        costs = next(x for x in traits if x['id'] == t['id']).get('costs')
        if ':tradition-' in t['id'] and wiki and costs != [int(wiki.group(1))]:
            report.append(f'{pid}: Tradition kostet laut Profession {wiki.group(1)} AP, laut SF {costs}')
    sf, sf_notes, lang, curses = parse_sf(field(lines, 'Sonderfertigkeiten'), pid)
    if sf: p['packageTraits'] = sf
    if lang: p['languageAP'] = lang
    if curses: p['curseAP'] = curses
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
    for text in spell_fields(lines):
        fx, ch, nt = parse_valued(text, None, 'spell')
        notes += nt
        ch += [c for c in (element_choice(n, v) for n, v in fx.items()) if c]
        fx = {n: v for name, v in fx.items() if not element_choice(name, v) for n in blessings(name) or [name]}
        sp += [e for e in (spell_entry(n, v) for n, v in fx.items()) if e['name'] not in {x['name'] for x in sp}]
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
    return p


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
        category = cat.get(page, 'profane' if info['root'] == 'Pro_Weltlich.html' else SUBGROUPS[info['root']])
        p = parse_profession(grade_lines(lines, 0, GRADED[title]) if title in GRADED else lines, pid, title, page, category)
        if title in GRADED:
            p['name'] = title.replace(GRADE_SUFFIX, '')
            if any(l.startswith('*)') and f'AP-Guthaben von {sum(ELEMENTARIST_CREDIT.values())} AP' in l for l in lines):
                p['spellCredit'] = ELEMENTARIST_CREDIT
            p['variants'] = [grade_variant(p, parse_profession(grade_lines(lines, i, GRADED[title]), pid, title, page, category), g) for i, g in ((1, 'Kompetent'), (2, 'Meisterlich'))]
        out.append(p)
    out.sort(key=lambda p: p['name'].lower())
    open(os.path.join(OUT, 'professions.json'), 'w').write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in out) + '\n]\n')
    print('\n'.join(report), file=sys.stderr)
    print(f'Zauber ohne Wiki-Eintrag: {dict(unknown.most_common())}', file=sys.stderr)
    print(f'{len(out)} Professionen, {sum(len(p.get("variants", [])) for p in out)} Varianten, Kategorien {Counter(p["category"] for p in out)}', file=sys.stderr)


if __name__ == '__main__':
    main()

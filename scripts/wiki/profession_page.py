"""Liest Professionspakete von den Seiten des Wikis in die Felder von professions.json.

Drei Formate: Seiten mit „Detaillierter Berechnung“ (`package`), Paketanzeige ohne Tabelle (`shown_rows`) und die alte Form „Label: Wert“ (`parse_profession`).
"""
import functools, json, os, re
from collections import Counter
from urllib.parse import unquote_plus
from wikilib import DATA, ROMAN, clean, field, main_html, slug, split_top

SF_KINDS = ['allgemein', 'kampf', 'magisch', 'karmal']
PROPS = 'MU|KL|IN|CH|FF|GE|KO|KK'
COUNT = {'ein': 1, 'einem': 1, 'eine': 1, 'einen': 1, 'einer': 1, 'zwei': 2, 'drei': 3, 'vier': 4, 'fünf': 5}
TALENT_FIELDS = ['Körper', 'Gesellschaft', 'Natur', 'Wissen', 'Handwerk']
SPELL_FIELDS = ['Zauber', 'Zauber/Magische Handlungen', 'Zauber/Rituale', 'Rituale', 'Zaubersprüche', 'Zaubertänze', 'Zaubermelodien', 'Zaubermelodie', 'Herrschaftsritual', 'Zauberrunen', 'Animistenkräfte', 'Liturgien', 'Ein Zaubertrick aus folgender Liste']
# Schreibweise auf den Professionsseiten -> Name der SF, (Spezifikation), [Option]
SF_ALIASES = {
    'Seenritter-Stil': 'Seenritter',
    'Sichelangriff': 'Befehl Sichelangriff', 'Ungesehenes Zeichen': 'Ungesehene Zeichen',
    'Berufsgeheimnis (Gumijok verarbeiten)': 'Epharit (Gumijok)',
    'Bindung des Adoru-Zepters': 'Bindung des Stabes (Adoru-Zepter)',  # laut Wiki-Seite 'Adoru-Zepter' dieselbe SF unter anderem Namen
    'Bindung des Schwerts': 'Bindung des Bannschwerts [Schwerter]',
    'Rashduler Dämomologen': 'Scholar der Rashduler Dämonologen',
    'Scholar des Halib abu‘l Ketab': 'Scholar des Halib abu’l Ketab',  # anderer Apostroph
    'Scholar Akademie der Geistreisen zu Belhanka': 'Scholar der Akademie der Geistreisen zu Belhanka',
    'Scholar der Dunklen Halle zu Brabak': 'Scholar der Dunklen Halle der Geister zu Brabak',
    'Scholar der Schule des magischen Wissens zu Methumis': 'Scholar der Akademie des Magischen Wissens zu Methumis',
}
SPELL_LABEL = rf'^({"|".join(map(re.escape, SPELL_FIELDS))})\s*:\s*'
# Schreibweise auf den Professionsseiten -> Name der Tradition-SF
TRADITIONS = {'Hexe': 'Hexen', 'Elf': 'Elfen', 'Druide': 'Druiden', 'Schelm': 'Schelme', 'Namenloser': 'Namenloser Kult', 'Tairachkult': 'Tairachschamane'}
# Kurznamen und Tippfehler auf den Professionsseiten -> Name in spells.json
SPELL_ALIASES = {
    'Analys': 'Analys Arkanstruktur', 'Balsam': 'Balsam Salabunde', 'Blitz': 'Blitz dich find', 'Odem': 'Odem Arcanum',
    'Geistessenz': 'Geisteressenz', 'Grußwort': 'Grußworte', 'Invovatio Minima': 'Invocatio Minima',
    'Handwärme': 'Handwärmer', 'Hagelschlag': 'Hagelschlag und Sturmgebrüll', 'Langer Lulatsch Kleiner Dotz': 'Langer Lulatsch, Kleiner Dotz', 'Siegel des Grabs': 'Siegel des Grabes',
    'Kriesgbemalung': 'Kriegsbemalung', 'Objektofixo': 'Objectofixo', 'Projektimago': 'Projectimago', 'Tabuzone': 'Tabu-Zone', 'Würzen': 'Würze',
}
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


@functools.lru_cache(None)
def flat(x): return re.sub(r'[\s\-]+', '', x.lower())  # 'Seekrieger- Stil' == 'Seekrieger-Stil'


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
    s = SF_ALIASES.get(s, s)
    low = s.lower()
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

def parse_profession(lines, pid):
    """Seite der alten Form „Label: Wert“, mit allen Varianten."""
    ap = re.search(r'(\d+)', field(lines, 'AP-Wert')) or next((m for l in lines for m in [re.match(r'^AP-Wert\s*(\d+)', l)] if m), None)  # Gladiatorin: ohne Doppelpunkt
    p = {'apCost': int(ap.group(1)) if ap else 0, 'prerequisites': field(lines, 'Voraussetzungen')}
    i = next((i for i, l in enumerate(lines) if l.startswith('Voraussetzungen')), len(lines)) + 1
    while p['prerequisites'] and not p['prerequisites'].endswith((')', '.')) and i < len(lines) and not re.match(r'^[A-ZÄÖÜ][^,;()]*:', lines[i]):
        p['prerequisites'] += ' ' + lines[i]  # Zeilenumbruch mitten im Feld
        i += 1
    p['prerequisites'] = re.sub(r'^(Spezies \w+) (?=Vorteil )', r'\1, ', p['prerequisites'])  # fehlendes Komma
    p.update(parse_prerequisites(p['prerequisites'], pid))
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


SPEC = 'allgemein:fertigkeitsspezialisierung-talente'
KINDS = {'Vorteile': 'Vorteil', 'Nachteile': 'Nachteil', 'Sonderfertigkeiten': 'Sonderfertigkeit'}


def view(page, i):
    """HTML der Seite, wie es bei Auswahl des Pakets i zu sehen ist (alle Blöcke 'borvariant vN' der anderen Pakete entfernt)."""
    h = re.sub(r'<(style|script)[^>]*>.*?</\1>|<!--.*?-->', '', main_html(page), flags=re.S)
    out, pos = '', 0
    for m in re.finditer(r'<div class="borvariant v(\d+)"[^>]*>', h):
        if m.start() < pos or int(m[1]) == i: continue
        depth, end = 1, len(h)
        for t in re.finditer(r'<(/?)div\b', h[m.end():]):
            depth += -1 if t[1] else 1
            if not depth: end = m.end() + t.end() + 1; break
        out += h[pos:m.start()]
        pos = end
    return out + h[pos:]


def names_in(text, known): return [n for n in known if re.search(rf'(?<![\w-]){re.escape(n)}(?![\w-])', text)]


SECRETS = 'allgemein:berufsgeheimnisse-geheimwissen'
secret_costs = {o['label']: o.get('cost') for t in traits if t['id'] == SECRETS for o in t['options']}


def sf(name, ap):
    name = SF_ALIASES.get(name, name)
    if name in secret_costs and secret_costs[name] == ap: return {'id': SECRETS, 'level': 1, 'option': name}
    hit = match_trait(re.sub(r'\( +', '(', re.sub(r' +\)', ')', re.sub(r' [–-] Anwendungsgebiet nach Wahl| \(Anwendungsgebiet nach Wahl\)', '', name))), SF_KINDS)
    if not hit:  # Hexen u. a.: 'Reisende' = 'Reisende (Fahrende Schwester)' zum selben Preis
        hit = next(({'id': t['id'], 'level': 1} for t in traits if t['kind'] in SF_KINDS and t['name'].startswith(name + ' (') and t['apText'].startswith(f'{ap} ')), None)
    t = hit and package_trait(hit, (re.search(r'\[(.*)\]$', name) or [None, None])[1])
    options = next(x for x in traits if x['id'] == t['id']).get('options') if t else None
    if options and t['id'] != SPEC:  # die Option steht im Text ('Bindung des Bannschwerts (Dolche)') oder ergibt sich aus dem Preis
        o = next((o for o in options if t.get('spec', '-').startswith(o['label'])), None) or next((o for o in options if o.get('cost') == ap), None)
        if o:
            t['option'] = o['label']
            if t.get('spec', '') not in name or t.get('spec', '').startswith(o['label']): t['spec'] = o['label']
    return t


def spell(name, value):
    s = find_spell(name)
    return {'name': s['name'], **({'value': value} if value is not None else {}), 'kind': s['kind'], 'url': s['url']}


def table_rows(h):
    """[(Name, Klammerzusatz, AP)] der „Detaillierten Berechnung“."""
    if 'Detaillierte Berechnung anzeigen' not in h: return None
    part = h.split('Detaillierte Berechnung anzeigen')[1].split('</details>')[0]
    out = []
    for n, ap in re.findall(r'<div class="borrow">\s*<span>((?:(?!</div>).)*?)</span>\s*<b class="ap">(.*?)</b>', part, re.S):
        hint = re.search(r'<span class="hint">(.*?)</span>\s*$', n, re.S)
        text = clean(n[:hint.start()] if hint else n)
        info = clean(hint[1]).strip('()') if hint else ''
        if not hint and (k := re.match(r'(.*?) \(((?:[A-D] ·|Aktivierung|Paketangabe|Segen|Auswahl|\d+ Spez|\d+ Auswahl|Freies|Festpreis).*)\)$', text)): text, info = k[1], k[2]
        out.append((re.sub(r' ,', ',', text), info, int(re.sub(r'\D', '', ap) or 0)))
    return out


def shown_rows(h):
    """Dasselbe aus der Paketanzeige, für Seiten ohne Tabelle."""
    out = []
    part = re.split(r'<h3[^>]*>\s*(?:\u200b)*Professionspaket', h)[-1].split('Vor- und Nachteile</')[0]
    for n, v in re.findall(r'<div class="borrow">\s*<span>((?:(?!</div>).)*?)</span>\s*(?:<b>(\d+)</b>)?\s*</div>', part, re.S):
        out.append((clean(n), f'0 → {v}' if v else 'Segen' if (find_spell(clean(n)) or {}).get('kind') == 'Segnung' else 'Paketangabe', 0))
    for b in re.findall(r'<div class="bornote">(.*?)</div>', part, re.S):
        b = clean(b)
        if k := re.search(r'^(Sprachen(?: und Schriften)?) .*Gesamtwert von (\d+)', b): out.append((k[1], 'Paketangabe', int(k[2])))
        elif k := re.search(r'von (\w+) Kampftechnik(?:en)? auf KTW (\d+):? (.*)', b): out.append((k[3], f'{COUNT[k[1]]} Auswahl, 6 → {k[2]}', 0))
        else: out.append((b, '?', 0))
    for b in re.findall(r'((?:<a [^>]*>[^<]*segen</a>[\s·,]*){3,})', part): out += [(x, 'Segen', 0) for x in re.split(r'\s*[·,]\s*', clean(b))]
    return out


def package(h, label):
    """Paketfelder aus einer Seitenansicht; was nicht zu lesen ist, steht in `notes` und im Bericht."""
    p, notes = {'packageTraits': [], 'combatTechniques': {}, 'talents': {}, 'spells': [], 'combatChoices': [], 'spellChoices': []}, []
    rows = table_rows(h) or shown_rows(h)
    for name, info, ap in rows:
        value = re.search(r'→ (\d+)', info)
        value = int(value[1]) if value else None
        kts, listed = names_in(name, kt_names), re.split(r',| oder | und | · ', name)
        if re.match(r'Rückkauf|\d+ pAsP', name): continue  # im Preis der Bindung
        elif name in talent_names and value is not None: p['talents'][name] = value
        elif name in kt_names and value is not None: p['combatTechniques'][name] = value
        elif re.match(r'Sprachen\b', name): p['languageAP'] = {'ap': ap, 'scripts': 'Schriften' in name}
        elif name.startswith('Hexenflüche') or name.startswith('Flüche'): p['curseAP'] = ap
        elif names := blessings(name): p['spells'] += [spell(n, None) for n in names]
        elif re.match(r'(Weitere )?Handwerk(stalente)?( nach Wahl)?$', name): p['talentBudget'] = {'ap': ap}
        elif 'ampftechniken' in name or 'Freies Budget' in name or len(kts) > 1:
            # Zeilen ohne Namen ('Zwei weitere Kampftechniken'): die Auswahl steht nur im Hinweis daneben
            if len(kts) < 2: kts = next((names_in(b, kt_names) for b in map(clean, re.findall(r'<div class="bornote">(.*?)</div>', h, re.S)) if 'Kampftechniken' in b), [])
            values = [int(v) for v in re.findall(r'(?:→|auf|KTW|und)(?: KTW| →)? (\d+)', re.sub(r'\d+ →', '→', info))]
            if not values: p['combatBudget'] = {'ap': ap, 'options': kts}
            elif len(values) == 1 or values[1] == values[0]: p['combatChoices'].append({'count': 2 if re.search(r'2 Auswahl|von 2|zwei|2 verschiedene', info, re.I) else 1, 'value': values[-1], 'options': kts})
            else: p['combatChoices'] += [{'count': 1, 'value': values[0], 'options': kts}, {'count': 2 if 'zwei' in info else 1, 'value': values[1], 'options': kts}]
        elif len(listed) > 1 and not find_spell(name) and all(find_spell(x.strip()) for x in listed):
            p['spellChoices'].append({'count': 1 if value is not None else max(ap, 1), 'value': value, 'options': [spell(x.strip(), None) for x in listed]})  # Zaubertricks: 1 AP je Stück
        elif find_spell(name) and (value is not None or 'Segen' in info or find_spell(name)['kind'] in ('Segnung', 'Zaubertrick')): p['spells'].append(spell(name, value))
        elif value is None and 'nach Spezialgebiet' not in name and (t := sf(name, ap)): p['packageTraits'].append(t)
        else: notes.append(f'{name} ({info}) {ap} AP')
    return {k: v for k, v in p.items() if v}, notes, sum(r[2] for r in rows)


def requirements(h, label):
    """Voraussetzungen als Text wie im alten Wiki und daraus gelesene Felder."""
    m = re.search(r'<div class="req"[^>]*>(.*?)(?:<details|<div id=|<h3|<div class="borvariant)', h, re.S)
    if not m: return field_requirements(h, label)
    out, head = [], ''
    for tag in re.split(r'(?=<b>(?!<b))|(?=<div class="\w+row">)|(?=<p\b)', re.sub(r'<h4>.*?</h4>', '', m[1])):
        if k := re.match(r'<b>([^<]*)</b>(.*)', tag, re.S): head, tag = clean(k[1]), k[2]
        ap = re.search(r'<b class="ap">(.*?)</b>', tag, re.S)
        text = clean(re.sub(r'<b class="ap">.*?</b>', '', tag, flags=re.S))
        if not text or 'class="hint"' in tag: continue
        if (k := re.match(r'(Vorteil|Nachteil|Sonderfertigkeit) · (.+)', text)) and ap: head, text = next(h for h, kind in KINDS.items() if kind == k[1]), k[2]  # Art in der Zeile statt als Überschrift
        text = re.sub(r'^(Adel I)[–-]I+\b', r'\1', text)  # mindestens Stufe I
        if head in KINDS and text.startswith('Kein'): pass  # 'Keine Angst vor Blut': nur Hinweis
        elif head in KINDS: text = f'{KINDS[head]} {text}' + (f' ({clean(ap[1]).replace("+", "").replace("−", "–")})' if ap else '')
        elif k := re.match(r'(?:Kultur:? )?(weiblich|männlich)$', text, re.I): text = f'Geschlecht: {k[1].lower()}'
        elif head == 'Kultur' or head == 'Spezies' or 'Kultur' in head and not re.match('Spezies|Geschlecht', text):
            head = 'Spezies' if head == 'Spezies' else 'Kultur'
            text = re.sub(rf'^(?:{head}:? )?', f'{head} ', text.replace(', ', ' oder '))
        elif head:  # Talent-Mindestwerte sind nur ein Hinweis, der Kulturbonus steht schon in der App
            text = re.sub(r'\s*\((?:abhängig vom|je(?: nach)?|ohne) Kulturbonus[^)]*\)|\s*[,;] (?:abhängig vom|je(?: nach)?) Kulturbonus[^)]*(?=\)|$)', '', text)
        out += [t for t in re.split(r' · ', text) if t]
    text = ', '.join(out)
    return {'prerequisites': re.sub(r' +(?=[),;])', '', text), **parse_prerequisites(text, label)}


def field_requirements(h, label):
    t = re.search(r'Voraussetzungen</h\d>(.*?)<h', h, re.S)
    return {'prerequisites': clean(t[1]) if t else ''}


def recommendations(h):
    """{'recommended': [IDs], 'unsuitable': [IDs]} aus „Vor- und Nachteile“."""
    out = {'recommended': [], 'unsuitable': []}
    part = re.split(r'<h3[^>]*>\s*(?:\u200b)*Vor- und Nachteile', h)[-1]
    part = re.split(r'<h3', part)[0]
    for key, block in zip(('recommended', 'unsuitable'), re.split(r'Ungeeignet', part, maxsplit=1)):
        for kind, name in re.findall(r'href="[^"]*(vorteil|nachteil)\.html\?(?:vorteil|nachteil)=([^"]+)"', block):
            name = re.sub(r' [IVX]+(?:-[IVX]+)?(?= \(\*\)|$)', '', unquote_plus(name)).replace('Fettleibigkeit', 'Fettleibig')
            t = match_trait(name, [kind])
            if t and t['id'] not in out[key]: out[key].append(t['id'])
            elif not t: report.append(f'Empfehlung nicht erkannt: {name}')
    return out

"""Liest ein Professionspaket aus dem Seitenformat des umgebauten Wikis (seit 12/2026) in die Felder von professions.json."""
import re
from urllib.parse import unquote_plus
from gen_professions import SF_ALIASES, SF_KINDS, blessings, find_spell, kt_names, match_trait, package_trait, parse_prerequisites, report, talent_names, traits
from wikilib import clean, main_html

SPEC = 'allgemein:fertigkeitsspezialisierung-talente'
COUNT = {'ein': 1, 'eine': 1, 'einer': 1, 'einem': 1, 'zwei': 2, 'drei': 3}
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


def sf(name, ap):
    name = SF_ALIASES.get(name, name)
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
    for tag in re.split(r'(?=<b>(?!<b))|(?=<div class="borrow">)|(?=<p\b)', m[1]):
        if k := re.match(r'<b>([^<]*)</b>(.*)', tag, re.S): head, tag = clean(k[1]), k[2]
        ap = re.search(r'<b class="ap">(.*?)</b>', tag, re.S)
        text = clean(re.sub(r'<b class="ap">.*?</b>', '', tag, flags=re.S))
        if not text or 'class="hint"' in tag: continue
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
    return {'prerequisites': text, **parse_prerequisites(text, label)}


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

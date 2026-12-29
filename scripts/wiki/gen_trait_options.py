"""Auswahlen und AP für Einträge nachtragen, deren AP-Wert auf der Wiki-Seite kein einfacher Preis ist.

  python3 scripts/wiki/gen_trait_options.py [zielordner]

Läuft nach gen_traits.py und ändert in traits.json nur die Einträge aus `patch`. Bericht über Lücken im Wiki auf stderr.
"""
import json, os, re, sys
from concurrent.futures import ThreadPoolExecutor
from urllib.parse import quote_plus
from wikilib import DATA, clean, fetch, field, main_html, page_lines, split_top

FILE = os.path.join(sys.argv[1] if len(sys.argv) > 1 else DATA, 'traits.json')
report = []

def fetch_all(paths):
    with ThreadPoolExecutor(5) as pool: return list(pool.map(fetch, paths))

def opt(label, cost, **extra): return {'label': label, 'cost': cost, **{k: v for k, v in extra.items() if v}}
def manual(label): return {'label': label, 'cost': 0, 'manual': True}

# '# Name: Beschreibung … AP-Wert: –5 Abenteuerpunkte'
def examples(path):
    text = re.sub(r'<(style|script)[^>]*>.*?</\1>', '', fetch(path), flags=re.S)
    parts = re.split(r'\s#\s*', clean(text))[1:]
    out = []
    for part in parts:
        name = re.sub(r'\s*\(.*$', '', part.split(':')[0]).strip()
        ap = re.search(r'AP-Wert\s*:\s*[–-]?\s*(\d+)\s*Abenteuerpunkte', part)
        if ap: out.append((name, int(ap[1])))
        else: report.append(f'{path}: {name} ohne AP')
    return out

SPECIES = ['Achaz', 'Elfen', 'Goblins', 'Halbelfen', 'Halborks', 'Holberker', 'Menschen', 'Nachtalben', 'Orks', 'Zwerge']
WEAKNESS = {  # mehrfach wählbar, AP nur für die ersten `maxPaid`
    'Vorurteile': dict(maxPaid=1, specLabel='gegen wen?', specs=['Nichtmenschen', 'Frauen', 'Männer', 'Zauberer', 'Geweihte', 'bestimmter Kult', 'bestimmte Kultur'] + SPECIES),
    'Weltfremd': dict(maxPaid=2, specLabel='Bereich', specs=['Adel', 'Besitz', 'Fortschritt', 'Geld', 'Götter', 'Hierarchien', 'Religion', 'Welt außerhalb der eigenen Kultur']),
}
EXCLUDES = {'Geiz': ['Verschwendungssucht'], 'Verschwendungssucht': ['Geiz']}

def flaws(*paths): return [opt(n, c, **WEAKNESS.get(n, {}), excludes=EXCLUDES.get(n)) for p in paths for n, c in examples(p)]

# Gifte/Krankheiten: Gruppen -> Seiten mit 'Stufe: n'; Immunität kostet die halbe Stufe (aufgerundet)
def immunities(root):
    links = lambda page: [(a, clean(b)) for a, b in re.findall(r'<a href="([^"]+)"[^>]*class="ulSubMenu"[^>]*>(.*?)</a>', page, re.S)]
    groups = links(fetch(root)); out = []
    for (_, group), page in zip(groups, fetch_all([g[0] for g in groups])):
        if group.startswith('Tierkrankheiten'): continue
        items = links(page)
        for (_, name), body in zip(items, fetch_all([i[0] for i in items])):
            level = re.search(r'Stufe\s*:\s*(\d+)(?=\s|$)', clean(re.sub(r'<(style|script)[^>]*>.*?</\1>', '', body, flags=re.S)))
            if level: out.append(opt(name, (int(level[1]) + 1) // 2, group=group))
            else: report.append(f'{root}: {name} ohne feste Stufe')
    return out

def secrets():
    out, section = {}, ''
    for m in re.finditer(r'class="[^"]*toggler[^"]*"[^>]*>(.*?)</div>|<table.*?</table>', main_html(fetch('SF_Berufsgeheimnisse.html')), re.S):
        if m[1] is not None: section = clean(m[1]).lstrip('➤ '); continue
        for row in re.findall(r'<tr.*?</tr>', m[0], re.S):
            name, prereq, ap = ([clean(c) for c in re.findall(r'<t[hd][^>]*>(.*?)</t[hd]>', row, re.S)] + [''] * 3)[:3]
            if not name or name == 'Berufsgeheimnis': continue
            if not ap.isdigit(): report.append(f'Berufsgeheimnis ohne AP (oder Zwischenüberschrift): {section}: {name}'); continue
            old = out.get(name)
            if old and old['cost'] != int(ap): name = f'{name} ({section})'
            elif old:  # doppelt im Wiki: die Voraussetzung behalten
                if prereq and not old.get('prerequisites'): old['prerequisites'] = prereq
                continue
            out[name] = opt(name, int(ap), group=section, prerequisites=re.sub(r'\s+,', ',', prereq))
    return list(out.values())

FACTOR = {'A': 1, 'B': 2, 'C': 3, 'D': 4}
talents = re.findall(r"name: '([^']+)', group: '(\w+)'.*?sf: '([A-D])'", open(os.path.join(DATA, 'talents.ts'), encoding='utf-8').read())
assert len(talents) == 59
def areas(page):
    lines = page_lines(page)[1]
    text = re.sub(r'^(je nach Gottheit oder Philosophie, |jeweilige Krankheit \()?z\. B\. |^jeweilige Krankheit \(z\. B\. ', '', field(lines, 'Anwendungsgebiete') or field(lines, 'Anwendungsgebiet'))
    out = []
    for a in split_top(re.sub(r',(?=\S)', ', ', text)):
        inner = re.match(r'^einzelne Provinzen des Mittelreiches \((.*)\)$', a)
        out += inner[1].split(', ') if inner else [a.strip(' ,)')]
    return [a for a in out if a]
def specialisations():
    pages = fetch_all(['talent.html?talent=' + quote_plus(n) for n, _, _ in talents])
    return [opt(n, FACTOR[sf], group=g, specLabel='Anwendungsgebiet', specs=areas(p)) for (n, g, sf), p in zip(talents, pages)]
def research():
    know = [(n, FACTOR[sf]) for n, g, sf in talents if g == 'Wissenstalente']
    return [opt(f'{a}: {n}', c, group=a, excludes=[f'{b}: {n}']) for a, b in (('Hauptfach', 'Nebenfach'), ('Nebenfach', 'Hauptfach')) for n, c in know]

DEMONS = ['niedere Dämonen', 'bis zu 5-gehörnte Dämonen', 'Dämonen ab 6 Hörnern']
SIZES = ['mittel', 'winzig', 'klein', 'groß', 'riesig']  # mittel zuerst: Vorauswahl
patch = {
    'vorteil:biss': {'options': [opt(s, 5 + ['winzig', 'klein', 'mittel', 'groß', 'riesig'].index(s)) for s in SIZES], 'perLevel': True},  # Schritt 7: „je 5 + 0-4“
    'vorteil:drachenblut-purpurwurm': {'options': [{**opt('kein Zauberer', 15), 'caster': False}, opt('Zauberer', 40, caster=True)], 'once': True, 'maxOptions': 1},
    'vorteil:hass-auf': {'options': [opt(f'{f} ({c} AP)', c, specLabel='auf wen?', specs=s) for f, c, s in (
        ('Häufig', 15, ['Menschen', 'Orks', 'Goblins']), ('Gelegentlich', 10, ['Baumdrachen', 'Elfen', 'Karene', 'Untote', 'Zwerge']),
        ('Selten', 5, ['Basilisken', 'Feen', 'Lehmgolems', 'Greife', 'Riesenlindwurm']))]},
    'vorteil:immunitaet-gegen-gift': {'options': immunities('GR_Gifte.html') + [manual('Anderes Gift')], 'once': True},
    'vorteil:immunitaet-gegen-krankheit': {'options': immunities('GR_Krankheiten.html') + [manual('Andere Krankheit')], 'once': True},
    'nachteil:boeser-namensvetter': {'apRange': {'min': 2, 'max': 20, 'default': 10}},
    'nachteil:persoenlichkeitsschwaeche': {'options': flaws('nachteil.html?nachteil=Persönlichkeitsschwäche', 'Persönlichkeitsschwäche.html') + [manual('Andere')], 'once': True, 'maxOptions': 2},
    'nachteil:schlechte-eigenschaft': {'options': flaws('nachteil.html?nachteil=Schlechte+Eigenschaft', 'SchlechteEigenschaft.html') + [manual('Andere')], 'once': True, 'maxOptions': 2},
    'allgemein:berufsgeheimnisse-geheimwissen': {'options': secrets() + [manual('Anderes Berufsgeheimnis')], 'once': True},
    'allgemein:fertigkeitsspezialisierung-talente': {'options': specialisations(), 'rankedOptions': True},
    'magisch:bindung-daemonen': {'options': [opt(d, c) for d, c in zip(DEMONS, (10, 20, 40))], 'once': True},
    'magisch:wahrer-name-spezieller-daemon': {'options': [opt(d, c, specLabel='Dämon') for d, c in zip(DEMONS, (10, 20, 30))]},
    **{f'magisch:{v}': {'costs': [0]} for v in ('blutdurst-der-fledermaus', 'gestaltwandlung', 'hypnose')},  # beherrschen die Vampire von Anfang an
    'karmal:recherchegespuer': {'options': research(), 'onePerGroup': True},
}

rows = json.load(open(FILE, encoding='utf-8'))
KEYS = ('costs', 'options', 'perUnit', 'perLevel', 'once', 'maxOptions', 'onePerGroup', 'rankedOptions', 'apRange')
for r in rows:
    if r['id'] not in patch: continue
    checks = r.pop('checks', None)
    for k in KEYS: r.pop(k, None)
    r.update(patch.pop(r['id']))
    labels = [o['label'] for o in r.get('options', [])]
    assert len(labels) == len(set(labels)), f'doppelte Auswahl in {r["id"]}'
    if checks: r['checks'] = checks
assert not patch, f'nicht gefunden: {list(patch)}'
with open(FILE, 'w', encoding='utf-8') as f: f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')
print('\n'.join(report), file=sys.stderr)

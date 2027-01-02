"""Vorteile, Nachteile und Sonderfertigkeiten samt Empfehlungen aus dem Regel-Wiki erzeugen.

  python3 scripts/wiki/crawl.py traits
  python3 scripts/wiki/gen_traits.py [zielordner]

Liest die Seiten aus .wiki-cache/ und die Kulturtexte aus src/data/cultureDetails.ts. Die Empfehlungen je Profession
werden aus dem Stand in src/data/ übernommen. Schreibt traits.json und traitRecommendations.json (ohne Zielordner nach src/data/).
Einträge ohne auswertbare AP und nicht zugeordnete Empfehlungen gehen als Bericht nach stderr.
"""
import json, os, re, sys
from collections import Counter
from concurrent.futures import ThreadPoolExecutor
from wikilib import BASE, CACHE, DATA, ROMAN, clean, fetch, field, main_html, page_lines, slug, split_top

OUT = sys.argv[1] if len(sys.argv) > 1 else DATA
PROPS = 'MU|KL|IN|CH|FF|GE|KO|KK'
CATEGORY = {
    'sf_allgemeine_sonderfertigkeiten.html': 'Allgemeine Sonderfertigkeiten', 'Befehls_SF.html': 'Befehlssonderfertigkeiten',
    'Erweiterte_Talentsonderfertigkeiten.html': 'Erweiterte Talentsonderfertigkeiten', 'Talentstilsonderfertigkeiten.html': 'Talentstilsonderfertigkeiten',
    'SF_Schick.html': 'Schicksalspunkte-Sonderfertigkeiten', 'sf_kampfsonderfertigkeiten.html': 'Kampfsonderfertigkeiten',
    'SF_Kampfstilsonderfertigkeiten.html': 'Kampfstilsonderfertigkeiten', 'SF_Erweitertekampfstilsonderfertigkeiten.html': 'Erweiterte Kampfstilsonderfertigkeiten',
    'SF_Pruegelsonderfertigkeiten.html': 'Prügel-Sonderfertigkeiten', 'allgemeine_magische_sonderfertigkeitauswahl.html': 'Allgemeine magische Sonderfertigkeiten',
    'erw_zauber_sf_auswahl.html': 'Erweiterte Zaubersonderfertigkeiten', 'msf_Homunculusfaehigkeiten.html': 'Homunculusfähigkeiten',
    'lykanthropische-gaben.html': 'Lykanthropische Gaben', 'magische_traditionauswahl.html': 'Magische Traditionen', 'SF_Paktgeschenke.html': 'Paktgeschenke',
    'sikaryan-raub-sonderfertigkeiten.html': 'Sikaryan-Raub-Sonderfertigkeiten', 'traditionsartefakt_sf_auswahl.html': 'Traditionsartefakt-Sonderfertigkeiten',
    'VampirischeGaben.html': 'Vampirische Gaben', 'zauberstil_sf_auswahl.html': 'Zauberstilsonderfertigkeiten', 'msf_Zauberzeichen.html': 'Zauberzeichen',
    'allgemeine_karmale_sonderfertigkeitauswahl.html': 'Allgemeine karmale Sonderfertigkeiten', 'erweiterte_liturgiestilsonderfertigkeitenauswahl.html': 'Erweiterte Liturgiestilsonderfertigkeiten',
    'karmale_traditionauswahl.html': 'Karmale Traditionen', 'liturgiestilsonderfertigkeitenauswahl.html': 'Liturgiestilsonderfertigkeiten',
    'predigtauswahl.html': 'Predigten', 'visionauswahl.html': 'Visionen', 'zeremonialgegenstands_sf_auswahl.html': 'Zeremonialgegenstand-Sonderfertigkeiten',
}
# Sammelseiten: alle Einträge stehen als Zeilen eines Vergleichs auf einer Seite
COMBINED = {'SF_Paktgeschenke-Elementar.html': 'SF_Paktgeschenke.html', 'SF_Paktgeschenke/paktgeschenke-feen.html': 'SF_Paktgeschenke.html',
            'msf_Homunculusfaehigkeiten.html': 'msf_Homunculusfaehigkeiten.html'}
# Seiten, die keine Kategorieseite verlinkt (aus „Wege der Vereinigungen“)
UNLISTED = {'GuterGeschmack.html': 'vorteile', 'SchlechterGeschmack.html': 'nachteile'}
LEVEL = 'XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II|I'
report = []

def base_and_levels(name):
    name = re.sub(r'\b(I)/(?:II/)*(II|III|IV|V)\b', r'\1-\2', name)
    m = re.match(rf'^(.*?)\s+({LEVEL})\s*-\s*({LEVEL})(\s*\(.*\))?\s*$', name)
    if m: return (m.group(1) + (m.group(4) or '')).strip(), ROMAN.index(m.group(3)) + 1
    return name, 1
num = lambda s: [int(x) for x in re.findall(r'\d+', s)]

def parse_cost(text, max_level):
    t = text.replace('Abenteuerpunke', 'Abenteuerpunkte').replace('–', '-').replace('Abenteuerpunkt/e', 'Abenteuerpunkte').strip().rstrip('.')
    t = re.sub(r'(?<!\w)-\s*(\d)', r'\1', t)  # Nachteile: Vorzeichen weg, Kosten werden als Gutschrift verbucht
    t = re.sub(r'\bgratis\b', '0 Abenteuerpunkte', t)
    t = t.replace('Abenteuerpunkt(e)', 'Abenteuerpunkte').replace('- Talent', '-Talent')
    t = re.sub(r'^(\d+(?:/\d+)*)(?= pro Stufe$|$)', r'\1 Abenteuerpunkte', t)  # nur '12', '10/15/20' oder '13 pro Stufe'
    t = re.sub(r'\bAP\b', 'Abenteuerpunkte', t)
    t = re.sub(r'Abenteuerpunkte?\s*\(\s*pro Stufe\s*\)', 'Abenteuerpunkte pro Stufe', t, flags=re.I)
    t = re.sub(r'\s+', ' ', t)
    sf = r'((?:[A-D]-?/)*[A-D])-(Talent|Fertigkeit|Schrift|Kampftechnik|Zauber|Liturgie)'
    m = re.match(r'^' + sf + r'\s*:?\s*([\d/ ]+)\s*Abenteuerpunkte?(?: pro \w+)?$', t) or None
    if m: labels, kind, costs = re.findall(r'[A-D]', m.group(1)), m.group(2), num(m.group(3))
    else:
        m = re.match(r'^([\d/ ]+)\s*Abenteuerpunkte?\s*\(+' + sf + r'\)+$', t)
        if m: costs, labels, kind = num(m.group(1)), re.findall(r'[A-D]', m.group(2)), m.group(3)
    if m and len(labels) == len(costs):
        return {'options': [{'label': f'{l}-{kind}', 'cost': c} for l, c in zip(labels, costs)], 'perUnit': True}
    m = re.match(r'^(?:Stufe )?([IVX]+(?:/[IVX]+)+)\s*:\s*([\d/ ]+)\s*Abenteuerpunkte?(?: pro Stufe)?$', t) \
        or re.match(r'^()([\d/ ]+)\s*Abenteuerpunkte? für Stufe [IVX/]+$', t)
    if m: return {'costs': num(m.group(2))}
    m = re.match(r'^(\d+) Abenteuerpunkte?(?: pro Stufe)? \(Stufe.*usw\.?\)$', t)
    if m: return {'costs': [int(m.group(1))] * max_level}
    # Merkmals-/Aspektkenntnis: der Preis hängt davon ab, die wievielte es ist
    if re.search(r'für die erste', t) and 'kenntnis' in t: return {'costs': num(t), 'ranked': True}
    lv = re.findall(r'(\d+) Abenteuerpunkte? für Stufe [IVX]+|Stufe [IVX]+\s*:\s*(\d+)', t)
    if len(lv) >= 2 and not re.match(r'^Stufe I\s*:', t): return {'costs': [int(a or b) for a, b in lv]}
    m = re.match(r'^([^:\d]+?/[^:\d]+?)\s*:?\s*([\d/ ]+)\s*Abenteuerpunkte?$', t)
    if m and len(m.group(1).split('/')) == len(num(m.group(2))):
        return {'options': [{'label': l.strip(), 'cost': c} for l, c in zip(m.group(1).split('/'), num(m.group(2)))], 'perUnit': True}
    m = re.match(r'^([\d/ ]+)\s*Abenteuerpunkte? für (?:eine |Bannschwerter der Kampftechniken )?(?:(\w+) )?([^ ]+/[^ ]+)(?: (\w+))?\*?$', t)
    if m and len(m.group(3).split('/')) == len(num(m.group(1))):
        return {'options': [{'label': l.strip(), 'cost': c} for l, c in zip(m.group(3).split('/'), num(m.group(1)))], 'perUnit': True}
    if re.match(r'^Stufe I\s*:', t):
        parts = re.findall(r'Stufe [IVX]+\s*:\s*(\d+)', t)
        if parts: return {'costs': [int(x) for x in parts]}
    m = re.match(r'^([\d/ ]+)\s*Abenteuerpunkte? pro Stufe$', t)
    if m:
        c = num(m.group(1))
        return {'costs': c if len(c) > 1 else c * max_level}
    m = re.match(r'^([\d/ ]+)\s*Abenteuerpunkte?$', t)
    if m and len(num(m.group(1))) == max_level > 1: return {'costs': num(m.group(1))}
    opts = re.findall(r'(\d+)\s*Abenteuerpunkte?\s*\(([^()]+)\)', t)
    if len(opts) >= 2: return {'options': [{'label': l.strip(), 'cost': int(c)} for c, l in opts], 'perUnit': False}
    opts = re.findall(r'([^:;,]+?)\s*:\s*(\d+)\s*Abenteuerpunkte?', t)
    if len(opts) >= 2: return {'options': [{'label': l.strip(), 'cost': int(c)} for l, c in opts], 'perUnit': True}
    m = re.match(r'^(\d+)\s*Abenteuerpunkte?(\s+pro\s+(\w+))?\b', t)
    if m and t.count('Abenteuerpunkt') == 1:
        return {'costs': [int(m.group(1))] * max_level, 'perUnit': bool(m.group(2))}
    return {}

def parse_prereq(text, max_level):
    if not text or re.fullmatch(r'(keine|–|-)\.?', text.strip(), re.I): return []
    reqs, level = [], 1
    for seg in split_top(text):
        m = re.match(r'^Stufe\s+([IVX]+)\s*:\s*(.*)$', seg)
        if m and m.group(1) in ROMAN: level = ROMAN.index(m.group(1)) + 1; seg = m.group(2).strip()
        seg = seg.strip(' .')
        if not re.fullmatch(r'(keine|–|-)?', seg, re.I): reqs.append({'level': level, 'text': seg})
    return reqs

def combined_entries(page):
    """(Pfad, Titel, Zeilen) je Eintrag einer Sammelseite"""
    body = re.sub(r'<!--.*?-->|<(style|script)\b.*?</\1>', '', main_html(page), flags=re.S)
    out = []
    for row in re.split(r'<div class="(?:pgRow|wfRow|hcItem)\b[^>]*>\s*', body)[1:]:
        path, name = re.match(r'<a[^>]*href="([^"]+)"[^>]*>(.*?)</a>', row, re.S).groups()
        get = lambda pattern: clean(m[1]) if (m := re.search(pattern, row, re.S)) else ''
        kinds = re.sub(r' ,', ',', get(r'<strong>Kreaturenarten:</strong>(.*?)</p>'))  # nur bei Homunculusfähigkeiten
        ap = get(r'<strong>AP-Wert:\s*</strong>(.*?)</p>') or get(r'<p class="hcWerte">\s*<strong[^>]*>(.*?)</strong>')
        need = get(r'<strong>Voraussetzung(?:en)?:\s*</strong>(.*?)</p>') or (kinds and f'Kreaturenart: {kinds}')
        out.append((path, clean(name), [f'AP-Wert: {ap}', f'Voraussetzung: {need}']))
    assert out, 'Sammelseite ohne Einträge: hat sich das Format geändert?'
    return out

# --- traits
idx = json.load(open(os.path.join(CACHE, 'traits.json')))
idx.update({p: {'group': g, 'root': ''} for p, g in UNLISTED.items()})
traits, seen_ids = [], {}
with ThreadPoolExecutor(24) as pool: pages = list(pool.map(fetch, idx))  # einzeln dauert das Lesen Minuten
entries = [(p, info, *page_lines(page)) for (p, info), page in zip(idx.items(), pages) if p not in COMBINED]
entries += [(p, {'group': 'magisch', 'root': root}, title, lines) for u, root in COMBINED.items() for p, title, lines in combined_entries(fetch(u))]
old_rows = json.load(open(os.path.join(DATA, 'traits.json')))
old_ids = {r['url'].replace(BASE, ''): r['id'].split(':')[1] for r in old_rows}  # gleiche Namen je Pakt: die ID hängt an der Seite
for p, info, title, lines in entries:
    if not title: continue
    name, max_level = base_and_levels(title)
    kind = info['group']
    ap_text = field(lines, 'AP-Wert')
    prereq = field(lines, 'Voraussetzungen') or field(lines, 'Voraussetzung')
    prereq = re.sub(r'\.,', ',', re.sub(r'\s+([,;.])', r'\1', prereq))  # aus den Links im Text: 'Keulenweihe , keine …'
    prereq = re.sub(r'\)\. (?=Ab Stufe)', '); ', prereq)
    cost = parse_cost(ap_text, max_level) if ap_text else {}
    if 'costs' in cost and not cost.get('ranked') and len(cost['costs']) != max_level:
        if len(cost['costs']) == 1: cost['costs'] = cost['costs'] * max_level
        else: report.append(f'level mismatch {title}: {ap_text}'); max_level = len(cost['costs'])
    if not cost: report.append(f'manual cost [{kind}] {title}: {ap_text!r}')
    tid = f'{kind}:{slug(name)}'
    if info['root'] in COMBINED.values() and p in old_ids: tid = f'{kind}:{old_ids[p]}'; seen_ids[tid] = 1
    elif tid in seen_ids: tid = f'{tid}-{seen_ids[tid] + 1}'; seen_ids[tid.rsplit("-", 1)[0]] += 1
    else: seen_ids[tid] = 1
    url = 'https://dsa.ulisses-regelwiki.de/' + p
    t = {'id': tid, 'kind': kind, 'name': name, 'maxLevel': max_level, 'url': url,
         'category': CATEGORY.get(info['root'], 'Vorteile' if kind == 'vorteile' else 'Nachteile' if kind == 'nachteile' else ''),
         'apText': ap_text, 'prerequisites': prereq,
         'reqs': parse_prereq(prereq, max_level),
         'tribe': re.sub(r'(schamanen?|-?kult|kirche)$', '', field(lines, 'Tradition'), flags=re.I)}
    t.update(cost)
    lead = {'Mut': 'MU', 'Klugheit': 'KL', 'Intuition': 'IN', 'Charisma': 'CH'}.get(field(lines, 'Leiteigenschaft'))
    if lead and name.startswith('Tradition ('):
        t['lead'] = lead
        if re.search(r'Leiteigenschaft der Tradition ist \w+, allerdings wird diese nur zur Hälfte', ' '.join(lines)): t['leadHalf'] = True
    traits.append(t)

# resolve prerequisite segments to checks
by_name = {}
for t in traits: by_name.setdefault(t['name'].lower(), []).append(t)
def find_trait(s, tribe=''):
    s = re.sub(r'^(die\s+)?(Vorteil|Nachteil|Sonderfertigkeit|SF|Tradition)\s+', '', s.strip(), flags=re.I).strip()
    m = re.match(r'^(.*?)\s+(I|II|III|IV|V|VI|VII)$', s)
    nm, lvl = (m.group(1), ROMAN.index(m.group(2)) + 1) if m else (s, 1)
    # 'Keulenweihe' meint die des eigenen Stamms: 'Keulenweihe (Achaz)'
    for cand in (f'{s} ({tribe})'.lower(), s.lower(), nm.lower()):
        if hits := by_name.get(cand): return hits[0]['id'], (lvl if cand == nm.lower() and m else 1)
    return None, 0
for t in traits:
    checks = []
    for r in t['reqs']:
        seg = r['text']
        props = re.findall(rf'\b({PROPS})\s+(\d+)\b', seg)
        rest = re.sub(rf'\b({PROPS})\s+\d+\b', '', seg); rest = re.sub(r'\b(und|oder)\b|[,;]', '', rest).strip(' .()')
        if props and not rest and ' oder ' not in seg:
            for k, v in props: checks.append({'level': r['level'], 'type': 'property', 'property': k, 'min': int(v)})
            continue
        neg = re.match(r'^(kein|keine|keinen|nicht)\s+(.*)$', seg, re.I)
        tid, lvl = find_trait(neg.group(2) if neg else seg, t['tribe'])
        if tid and tid != t['id']:
            checks.append({'level': r['level'], 'type': 'forbid' if neg else 'trait', 'trait': tid, 'min': lvl, 'text': seg}); continue
        if tid == t['id']: continue  # vorherige Stufe derselben SF
        own = re.sub(r'\s*\(.*\)$', '', t['name']).lower()
        if re.sub(r'\s+(I|II|III|IV|V|VI|VII)$', '', seg).strip().lower() == own: continue
        checks.append({'level': r['level'], 'type': 'text', 'text': seg})
    t['checks'] = checks; del t['reqs'], t['tribe']

# --- recommendations
def match_items(text, kinds):
    ids, misses = [], []
    if not text or re.fullmatch(r'\s*(keine|–|-)\s*\.?', text, re.I): return ids, misses
    for item in split_top(text, ','):
        core = re.sub(r'\s*\(.*$', '', item).strip()
        core = re.sub(r'\s+(I|II|III|IV|V|VI|VII)(\s*-\s*(I|II|III|IV|V|VI|VII))?$', '', core).strip()
        core = re.sub(r'^(die\s+)?(Vorteil|Nachteil|SF)\s+', '', core)
        full = re.sub(r'\s+(I|II|III|IV|V|VI|VII)(\s*-\s*(I|II|III|IV|V|VI|VII))?(?=\s*\(|$)', '', item).strip().lower()
        hit = next((t['id'] for t in ordered if t['kind'] in kinds and t['name'].lower() == full), None)
        cands = [core, re.sub(r'(en|n|s|e)$', '', core)] if not hit else []
        for c in cands:
            for t in ordered:
                if t['kind'] in kinds and (t['name'].lower() == c.lower() or re.sub(r'\s*\(.*$', '', t['name']).lower() == c.lower()):
                    hit = t['id']; break
            if hit: break
        if not hit:
            for t in traits:
                tn = re.sub(r'\s*\(.*$', '', t['name']).lower()
                if t['kind'] in kinds and len(core) > 5 and (tn.startswith(core.lower()[:-2]) and core.lower().startswith(tn[:-2])):
                    hit = t['id']; break
        if not hit:  # Wortpräfix: 'Begabung in …', 'Angst vor dem Meer', 'Fertigkeitsspezialisierung Kriegskunst'
            low = item.lower(); best = None
            for t in traits:
                tn = re.sub(r'\s*(\(.*\)|…)\s*$', '', t['name']).strip().lower()
                if t['kind'] in kinds and len(tn) >= 5 and (low.startswith(tn + ' ') or low == tn or re.sub(r'keit$', '', low) == tn) and (not best or len(tn) > best[0]):
                    best = (len(tn), t['id'])
            hit = best[1] if best else None
        if hit and hit not in ids: ids.append(hit)
        elif not hit: misses.append(item)
    return ids, misses
ordered = sorted(traits, key=lambda t: '(*)' in t['name'])  # Einträge mit (*) nur als Ausweichtreffer
rec = {'culture': {}}
cult = open(os.path.join(DATA, 'cultureDetails.ts')).read()
for cid, block in re.findall(r"\n  '([^']+)': \{(.*?)\n  \},", cult, re.S):
    vals = dict(re.findall(r"\{ label: '([^']+)', value: '((?:[^'\\]|\\.)*)'", block))
    get = lambda k: vals.get(k, '').replace("\\'", "'")
    r_ = {}
    for key, label, kinds in [('recommended', 'Typische Vorteile', ['vorteile']), ('recommended', 'Typische Nachteile', ['nachteile']),
                              ('unsuitable', 'Untypische Vorteile', ['vorteile']), ('unsuitable', 'Untypische Nachteile', ['nachteile'])]:
        ids, miss = match_items(get(label), kinds)
        r_.setdefault(key, []).extend(ids)
        if miss: report.append(f'culture {cid} {label} unmatched: {miss}')
    rec['culture'][cid] = r_
# --- Ausgabe: Kinds wie in src/types/character.ts (TraitKind), Freitext-Voraussetzungen bleiben nur in `prerequisites`
KIND = {'vorteile': 'vorteil', 'nachteile': 'nachteil', 'allgemein': 'allgemein', 'kampf': 'kampf', 'magisch': 'magisch', 'karmal': 'karmal'}
fix = lambda i: KIND[i.split(':', 1)[0]] + ':' + i.split(':', 1)[1]
rows = []
for t in traits:
    r = {'id': fix(t['id']), 'kind': KIND[t['kind']], 'name': t['name'], 'category': t['category'], 'url': t['url'],
         'maxLevel': t['maxLevel'], 'apText': t['apText'], 'prerequisites': t['prerequisites']}
    if t.get('costs'): r['costs'] = t['costs']
    if t.get('options'): r['options'] = t['options']
    if t.get('perUnit'): r['perUnit'] = True
    if t.get('ranked'): r['ranked'] = True
    if t.get('lead'): r['lead'] = t['lead']
    if t.get('leadHalf'): r['leadHalf'] = True
    checks = [{k: (fix(v) if k == 'trait' else v) for k, v in c.items() if k != 'text'} for c in t['checks'] if c['type'] != 'text']
    if checks: r['checks'] = checks
    rows.append(r)
ids = {r['id'] for r in rows}
report += [f"nicht mehr im Wiki (umbenannt? dann in RENAMED_TRAITS eintragen): {r['id']}" for r in old_rows if r['id'] not in ids]
assert len(ids) == len(rows), 'doppelte IDs'
assert all(c['trait'] in ids for r in rows for c in r.get('checks', []) if 'trait' in c)
open(os.path.join(OUT, 'traits.json'), 'w').write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in rows) + '\n]\n')
out = {src: {k: {kk: [fix(i) for i in vv] for kk, vv in v.items()} for k, v in m.items()} for src, m in rec.items()}
old = json.load(open(os.path.join(DATA, 'traitRecommendations.json')))  # die Professionen lassen sich im umgebauten Wiki nicht neu crawlen
out.update({k: old[k] for k in ('profession', 'professionUrls')})
open(os.path.join(OUT, 'traitRecommendations.json'), 'w').write(json.dumps(out, ensure_ascii=False, indent=1) + '\n')
print('\n'.join(report), file=sys.stderr)
print(Counter(r['kind'] for r in rows), 'ohne AP-Auswertung:', sum(1 for x in report if x.startswith('manual')), file=sys.stderr)

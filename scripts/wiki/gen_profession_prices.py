"""Paketpreise, Adressen und geänderte Paketteile der Professionen aus dem umgebauten Wiki (Stand 12/2026) in professions.json übernehmen.

  python3 scripts/wiki/gen_profession_prices.py [zielordner]

Läuft nach gen_profession_notes.py. Der neue Preis gilt für den neuen Inhalt: Die Tabelle „Detaillierte Berechnung“ liefert deshalb auch
geänderte Talente, Kampftechniken und Zauber sowie fehlende SF (z. B. Stile). Auswahlen bleiben unangetastet. Übersichten und Professionsseiten liegen danach in .wiki-cache/ (zum Aktualisieren löschen).
Bericht auf stderr: geänderte Preise und Inhalte, dann Professionen und Varianten ohne Gegenstück im Wiki (sie behalten ihren Preis).
"""
import concurrent.futures as cf, json, os, re, sys
from urllib.parse import unquote
from gen_professions import SF_KINDS, find_spell, kt_names, talent_names, traits
from wikilib import BASE, DATA, clean, fetch, main_html, slug

FILE = os.path.join(sys.argv[1] if len(sys.argv) > 1 else DATA, 'professions.json')
ROOTS = ['professionen/weltliche.html', 'professionen/zauberer.html', 'professionen/geweihte.html',
         'Pro_Zauberer/adoru-magier/adoru-magier-dorukha-goetterblut.html']  # in der Übersicht nicht verlinkt
# Profession -> (Überschrift der Wiki-Seite, Paket auf dieser Seite oder None), wenn der Name nicht reicht
PAGES = {
    'adoru-magier-dorukha-goetterblut': ('Adoru-Magier (Dorukha/Götterblut)', None),
    'affenhexe-schwesternschaft-fahrende-schwesternschaft': ('Affenhexe', None),
    'aranischer-sippenkrieger': ('Sippenkrieger', 'Aranischer Sippenkrieger (Dornenreich)'),
    'bakarogh-ork-blutkrieger': ('Bladkavak (Blutkrieger)', None),
    'belhankaner-magierin': ('Graumagierin (Akademie der Geistreisen zu Belhanka)', None),
    'diener-der-erdmutter': ('Diener der Erdmutter', 'Gefährte des Feuers'),
    'intuitiver-zauberer-magischer-taugenichts': ('Intuitiver Zauberer (Magischer Taugenichts)', 'Magischer Taugenichts'),
    'nipakau-kocan-tahaya-geisterkrieger': ('Nipakau-Kocan (Tahaya-Geisterkrieger)', 'Tahaya-Geisterkrieger'),
    'ritter-der-streitenden-koenigreiche': ('Ritter der Streitenden Königreiche', 'Seenritter'),
    'zibilja': ('Zibilja', 'Kodex der Helden'),
    'dajin-buskur': ('Buskur', 'Dajin-Buskur'),
    'diener-des-feuers': ('Brobim-Geode', 'Diener des Feuers'),
    'efferdgeweihter-der-siebenwindkueste': ('Efferdgeweihte', 'Siebenwindküste – Flusswächter'),
    'elementarist-erfahren-kompetent-meisterlich': ('Elementarist (erfahren/kompetent/meisterlich)', None),
    'fakultaet-des-erzes': ('Konzildruide', 'Fakultät des Erzes'),
    'geisterbeschwoerer-erfahren-kompetent-meisterlich': ('Geisterbeschwörer (erfahren/kompetent/meisterlich)', None),
    'gildenlose-magierin-nach-kiranya-von-kutaki': ('Gildenlose Magierin (Schülerin der Kiranya von Kutaki)', None),
    'gildenlose-magierin-nach-rafim-bey': ('Gildenlose Magierin (Schülerin des Rafim Bey)', None),
    'gildenloser-magier-schueler-des-magister-dagabor': ('Gildenloser Magier (Schüler des Alrik Dagabor)', 'Regelwerk'),
    'gildenloser-magier-des-kreises-der-einfuehlung': ('Gildenloser Magier (Kreis der Einfühlung)', None),
    'gildenloser-magier-nach-sevastana-gevendar': ('Gildenloser Magier (Schüler der Sevastana Gevendar)', None),
    'graumagier-des-konzils-der-elemente-zu-drakonia-erzelementarist': ('Graumagier des Konzils der Elemente zu Drakonia', 'Erz'),
    'herr-der-erde-luftherr': ('Herr der Erde', 'Luftherr'),
    'klippag-schwertgeselle': ('Scanlail ni Uinin-Schwertgeselle', 'Klippag-Schwertgeselle'),
    'kuensterlin': ('Künstlerin', None),
    'nekromantin-erfahren-kompetent-meisterlich': ('Nekromantin (erfahren/kompetent/meisterlich)', None),
    'oloranthe-della-cerrano-schwertgeselle': ('Scanlail ni Uinin-Schwertgeselle', 'Cerrano-Schwertgeselle'),
    'pardelhexe-schwesternschaft-schoene-der-nacht': ('Pardelhexe', None),
    'priesterin-der-vier-ojomyaa': ('Priesterin der Vier (Oyomyaa)', None),
    'reisende-sangara': ('Sangara', None),
    'scanlail-ui-uinin-schwertgeselle': ('Scanlail ni Uinin-Schwertgeselle', 'Scanlail ni Uinin-Schwertgeselle'),
    'skaldin': ('Bardin', 'Skaldin'),
    'spinnenhexe-schwesternschaft-schwarze-witwen': ('Spinnenhexe', None),
    'tannhaus-schwertgeselle': ('Adersin-Schwertgeselle', 'Tannhaus-Schwertgeselle'),
    'thorwalsche-godi': ('Godi', None),
    'weissmagierin-schule-der-austreibung': ('Weißmagierin (Schule der Austreibung zu Perricum)', None),
    'weissmagierin-der-akademie-der-herrschaft-zu-elenvina': ('Weißmagierin (Akademie der Herrschaft zu Elenvina)', None),
    'windhager-sippenkrieger': ('Sippenkrieger', 'Windhager Sippenkrieger'),
    'zwergenkrieger-nach-hardas': ('Zwergenkrieger', None),
    'zyklopaeische-philosophin': ('Philosophin', None),
}
# (Profession, Name der Variante) -> Name des Pakets im Wiki, wenn er abweicht
PACKS = {
    ('bannstrahler', 'Praiosgeweihter Bannstrahler'): 'Bannstrahler',
    ('dienerin', 'Stallbursche'): 'Stallbursche/Magd',
    ('gelehrte', 'Mathematicus/Mathematica'): 'Mathematicus',
    ('gladiatorin', 'Schaukämpfer/in'): 'Jahrmarktkämpfer/-in',
    ('heilerin', 'Medicus/a'): 'Medicus/Medica',
    ('mada-basari-ordensmitglied', 'Phexgeweihtes Mada Basari-Ordensmitglied'): 'Mada Basari mit Weg des Händlers',
    ('prostituierte', 'Bordellmutter/-vater'): 'Bordellmutter/Bordellvater',
    ('rahjasutra-meister', 'Rahjageweihte/r Rahjasutra-Meister/in'): 'Rahjageweihte/-r Rahjasutra-Meister/-in',
    ('tageloehner', 'Bergmann/-frau oder Bauhelfer/in'): 'Bergmann oder Bauhelfer',
    ('tageloehner', 'Fuhrmann/-frau'): 'Fuhrmann',
    ('wildniskundiger', 'Questador/a'): 'Questador/-a',
    ('wildniskundiger', 'Wildniskundige für andere Geländetypen'): 'Andere Geländetypen',
    **{('lyceum-kurtisane', f'Lyceum {n}'): n for n in ('Azizel', 'Brigonia', 'Dalekidos', 'Marmaron', 'Tulipan')},
    **{('graumagier-des-konzils-der-elemente-zu-drakonia-erzelementarist', f'{n}elementarist'): n for n in ('Eis', 'Feuer', 'Humus', 'Luft', 'Wasser')},
    **{('priesterin-der-vier-ojomyaa', f'{a}-{b}/in'): a for a, b in (('Gyldaru', 'Verehrer'), ('Imaru', 'Verehrer'), ('Nanuru', 'Verherer'))},
    ('kuensterlin', 'Musicus/a'): 'Musica',
}

# Im alten Wiki falsch überschrieben: Adresse „walfaenger“, Paket mit Boote & Schiffe 7; keine neue Seite
NAMES = {'viehtreiber-2': 'Walfänger'}
# Kampftechniken nicht angleichen: Die Tabelle fasst sie in einer Zeile ohne Einzelwerte zusammen
KEEP = {'stammeskriegerin', 'kaempferin'}
# Seiten ohne Tabelle: fehlende SF laut Text („Weitere Sonderfertigkeiten 20 AP“)
EXTRA_SF = {'amazone': 'kampf:berittener-kampf'}


def parse(page):
    """(Überschrift, [(Paketname, AP)]) einer Professionsseite; ohne Pakete ist es eine Übersicht."""
    m = re.sub(r'<(style|script)[^>]*>.*?</\1>', '', main_html(page), flags=re.S)
    h = re.search(r'<h[12][^>]*>(.*?)</h[12]>', m, re.S)
    packs = []
    nav = re.search(r'<nav[^>]*aria-label="[^"]*"[^>]*>(.*?)</nav>', m, re.S)
    for a in re.findall(r'<a [^>]*>(.*?)</a>', nav[1], re.S) if nav else []:
        if k := re.search(r'^(.*?)\s*(\d+) AP$', clean(a)): packs.append((k[1], int(k[2])))
    if not packs and (k := re.search(r'(?:Professionspaket|AP-Wert ?:?) (\d[\d ]*) A', clean(m))): packs = [('', int(k[1].replace(' ', '')))]  # einmal steht dort '29 6'
    return clean(h[1]) if h else '', packs, m


def load(u):
    try: return u, parse(fetch(u))
    except RuntimeError as e:  # toter Link im Wiki
        print(e, file=sys.stderr)
        return u, ('', [], '')


def tables(m):
    """Je Paket die Zeilen der „Detaillierten Berechnung“: [(Name, Wert oder None, AP)]"""
    out = []
    for part in m.split('Detaillierte Berechnung anzeigen')[1:]:
        rows = []
        for n, ap in re.findall(r'<div class="borrow">\s*<span>(.*?)</span>\s*<b class="ap">(.*?)</b>', part.split('Professionspaket</h5>')[0], re.S):
            n, ap = clean(n), int(re.sub(r'\D', '', ap) or 0)
            k = re.match(r'(.*?) \([A-D] · (?:Aktivierung \+ )?\d+ → (\d+)', n)
            if k: rows.append((k[1], int(k[2]), ap))
            elif n.endswith(' (Segen)'): rows.append((n[:-8], None, ap))
            elif '(Paketangabe' in n: rows.append((n.split(' (Paketangabe')[0], None, ap))  # der Rest sind Voraussetzungen und Stile zur Wahl
        out.append(rows)
    return out


def package_sf(name, ap):
    """Paket-SF mit genau diesem Namen (Hexen: 'Reisende' = 'Reisende (Fahrende Schwester)') und Preis."""
    fits = [t for t in traits if t['kind'] in SF_KINDS and t['apText'].startswith(f'{ap} Abenteuerpunkte')]
    if t := next((t for t in fits if t['name'] == name or t['name'].startswith(name + ' (')), None): return {'id': t['id'], 'level': 1}
    k = re.match(r'(.*) \((.*)\)$', name)  # 'Geländekunde (Wüstenkundig)'
    t = k and next((t for t in fits if t['name'] == k[1]), None)
    return t and {'id': t['id'], 'level': 1, 'spec': k[2]}


def sync(o, base, rows, keep_kt):
    """Paketteile an die Tabelle angleichen; gibt die Änderungen als Text zurück."""
    log, p = [], base or o
    wiki = {}
    for name, value, ap in rows:
        if value is None: continue
        known = name if name in talent_names or name in kt_names else (find_spell(name) or {}).get('name')
        if known: wiki[known] = value  # sonst eine Auswahl ('Hiebwaffen oder Schwerter')
    removed = o.get('removeSpells', []) if base else []
    spells = {s['name']: s.get('value') for s in p.get('spells', []) if s['name'] not in removed}
    if base: spells.update(o.get('spells', {}))
    have = {**p.get('talents', {}), **(o.get('talents', {}) if base else {}), **p.get('combatTechniques', {}), **(o.get('combatTechniques', {}) if base else {}), **spells}
    for name in [n for n in {**have, **wiki} if have.get(n) is not None or n in wiki]:
        if keep_kt and name in kt_names: continue
        start = 6 if name in kt_names else 0
        old, new = have.get(name), wiki.get(name)
        if old == new or (name not in spells and not find_spell(name) and (old or start) == (new or start)): continue
        log.append(f'{name} {old} -> {new}')
        key = 'talents' if name in talent_names else 'combatTechniques' if name in kt_names else None
        if key and (new is not None or base): o.setdefault(key, {})[name] = start if new is None else new
        elif key: del o[key][name]
        elif base:
            if new is not None: o.setdefault('spells', {})[name] = new
            else:
                o.get('spells', {}).pop(name, None)
                if any(s['name'] == name for s in p.get('spells', [])): o.setdefault('removeSpells', []).append(name)
        else:
            o['spells'] = [s for s in o.get('spells', []) if s['name'] != name]
            if new is not None: s = find_spell(name); o['spells'].append({'name': name, 'value': new, 'kind': s['kind'], 'url': s['url']})
    ids = {t['id'] for t in p.get('packageTraits', []) + o.get('addTraits', [])}
    for name, value, ap in rows:
        if value is not None: continue
        if name.startswith('Sprachen') or name == 'Hexenflüche':
            key = 'curseAP' if name == 'Hexenflüche' else 'languageAP'
            old = o.get(key, p.get(key))
            new = ap if key == 'curseAP' else {'ap': ap, 'scripts': old['scripts'] if old else 'Schriften' in name}
            if old != new: o[key] = new; log.append(f'{name} {old} -> {ap}')
        elif (sp := find_spell(name)) and sp['kind'] == 'Segnung':
            if name in spells: continue
            if base: o.setdefault('spells', {})[sp['name']] = None
            else: o.setdefault('spells', []).append({'name': sp['name'], 'kind': sp['kind'], 'url': sp['url']})
            log.append(f'+ {name}')
        elif (t := package_sf(name, ap)) and t['id'] not in ids:
            o.setdefault('addTraits' if base else 'packageTraits', []).append(t); ids.add(t['id']); log.append(f'+ {name}')
    return log


def crawl():
    pages, seen, queue = {}, set(ROOTS), ROOTS
    while queue:
        with cf.ThreadPoolExecutor(6) as ex: loaded = list(ex.map(load, queue))
        queue = []
        for u, (title, packs, m) in loaded:
            if packs: pages[u] = (title, packs, tables(m)); continue
            for h in re.findall(r'href=["\']([^"\'#?]+\.html)', m):
                h = unquote(h.replace(BASE, ''))
                if h not in seen and not h.startswith('http'): seen.add(h); queue.append(h)
    return pages


def words(name):
    """Wortstämme ohne Geschlechtsendungen: 'Weißmagierin der Akademie …' und 'Weißmagier (Akademie …)' werden gleich."""
    out = set()
    for x in slug(re.sub(r'/(in|innen|r|a|frau|-in)\b', '', name)).split('-'):
        if x in ('der', 'die', 'das', 'des', 'den', 'dem', 'zu', 'und', 'von', 'nach', 'schwesternschaft', 'aus', 'in'): continue
        out.add(re.sub(r'(erinnen|erin|innen|in|er|en|es|e|s|a)$', '', x) or x)
    return out


def main():
    pages = crawl()
    professions = json.load(open(FILE, encoding='utf-8'))
    if any(p['id'] == 'goblinzauberin' for p in professions): sys.exit('professions.json enthält schon die Korrekturen aus gen_profession_new.py; ein neuer Lauf beginnt mit gen_professions.py')
    by_title = {}
    for u, (title, *_) in pages.items(): by_title.setdefault(frozenset(words(title)), []).append(u)
    changed, missing = [], []
    for p in professions:
        p['name'] = NAMES.get(p['id'], p['name'])
        title, pack = PAGES.get(p['id'], (p['name'], None))
        hits = by_title.get(frozenset(words(title)), [])
        if len(hits) > 1: hits = [u for u in hits if pages[u][0] == title] or hits
        if len(hits) != 1: missing.append(f"{p['id']} ({p['apCost']} AP) {hits}"); continue
        _, packs, details = pages[hits[0]]
        p['url'] = BASE + hits[0]

        def price(o, base, name, label):
            found = [i for i, (n, _) in enumerate(packs) if n == name or words(n) == words(name)]
            if len({packs[i][1] for i in found}) != 1: missing.append(f"{label} ({o['apCost']} AP): {packs}"); return
            ap, log = packs[found[0]][1], []
            if ap != o['apCost']: log.append(f"{o['apCost']} -> {ap} AP")
            o['apCost'] = ap
            if len(details) == len(packs): log += sync(o, base, details[found[0]], p['id'] in KEEP)
            if log: changed.append(f"{label}: {', '.join(log)}")
        # Seiten ohne Grundpaket (z. B. Draconiterin) nennen nur Varianten: der Grundpreis bleibt
        pack = pack or next((n for n, _ in packs if n in ('', 'Grundpaket', 'Erfahren') or n.startswith('Ungeweiht')), p['name'])
        price(p, None, pack, p['id'])
        if (extra := EXTRA_SF.get(p['id'])) and not any(t['id'] == extra for t in p['packageTraits']): p['packageTraits'].append({'id': extra, 'level': 1})
        for v in p.get('variants', []): price(v, p, PACKS.get((p['id'], v['name']), v['name']), f"{p['id']} / {v['name']}")
    with open(FILE, 'w', encoding='utf-8') as f: f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in professions) + '\n]\n')
    print(f'{len(pages)} Seiten\nGEÄNDERT {len(changed)}', *changed, f'OHNE GEGENSTÜCK {len(missing)}', *missing, sep='\n', file=sys.stderr)


if __name__ == '__main__':
    main()

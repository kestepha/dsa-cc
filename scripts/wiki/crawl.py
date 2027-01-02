"""Kategorieseiten des Regel-Wikis abgehen und alle Eintragsseiten in .wiki-cache/ laden.

  python3 scripts/wiki/crawl.py traits       # Vorteile, Nachteile, Sonderfertigkeiten -> .wiki-cache/traits.json
  python3 scripts/wiki/crawl.py professions  # Professionen -> .wiki-cache/professions.json (Seite -> Titel und Pakete)

Einträge stehen in der Navigation der Kategorieseiten (bei Vor-/Nachteilen als Links vorteil.html?vorteil=…).
"""
import concurrent.futures as cf, html, json, os, re, sys
from urllib.parse import unquote
from wikilib import BASE, CACHE, fetch, profession_packs

TRAIT_ROOTS = {
    'vorteile': ['vorteilauswahl.html'],
    'nachteile': ['nachteilauswahl.html'],
    'allgemein': ['sf_allgemeine_sonderfertigkeiten.html', 'Befehls_SF.html', 'Erweiterte_Talentsonderfertigkeiten.html', 'Talentstilsonderfertigkeiten.html', 'SF_Schick.html'],
    'kampf': ['sf_kampfsonderfertigkeiten.html', 'SF_Kampfstilsonderfertigkeiten.html', 'SF_Erweitertekampfstilsonderfertigkeiten.html', 'SF_Pruegelsonderfertigkeiten.html'],
    'magisch': ['allgemeine_magische_sonderfertigkeitauswahl.html', 'erw_zauber_sf_auswahl.html', 'msf_Homunculusfaehigkeiten.html', 'lykanthropische-gaben.html',
                'magische_traditionauswahl.html', 'SF_Paktgeschenke.html', 'sikaryan-raub-sonderfertigkeiten.html', 'traditionsartefakt_sf_auswahl.html',
                'VampirischeGaben.html', 'zauberstil_sf_auswahl.html', 'msf_Zauberzeichen.html'],
    'karmal': ['allgemeine_karmale_sonderfertigkeitauswahl.html', 'erweiterte_liturgiestilsonderfertigkeitenauswahl.html', 'karmale_traditionauswahl.html',
               'liturgiestilsonderfertigkeitenauswahl.html', 'predigtauswahl.html', 'visionauswahl.html', 'zeremonialgegenstands_sf_auswahl.html'],
}
MODES = {
    # Eintrag = Seite mit diesem Text; Kategorieseiten werden bis zu `depth` Ebenen tief verfolgt
    'traits': dict(roots=TRAIT_ROOTS, marker='AP-Wert', depth=2,
                   skip={'sonderfertigkeiten.html', 'frefre.html', 'karmale_SF.html', 'rgergegregre.html', 'vor-und-nachteile.html', 'SF_Tiere.html'}),
}
PROFESSION_ROOTS = ['professionen/weltliche.html', 'professionen/zauberer.html', 'professionen/geweihte.html',
                    'Pro_Zauberer/adoru-magier/adoru-magier-dorukha-goetterblut.html']  # in der Übersicht nicht verlinkt


def nav_links(page):
    found = re.findall(r'<a href="([^"#]+)"[^>]*title="([^"]*)"', page) + re.findall(r"<a href='([^'#]+)'>([^<]*)", page)
    return [html.unescape(h) for h, _ in found if not re.search(r'kontakt|impressum|datenschutz|^//|^https?:|\.(jpg|png|pdf)$', h)]


def crawl(mode):
    cfg = MODES[mode]
    skip = cfg['skip'] | {''} | {p for v in cfg['roots'].values() for p in v}
    index = {}
    for group, roots in cfg['roots'].items():
        queue, seen = [(r, r, 0) for r in roots], set()
        while queue:
            batch = [q for q in queue if q[0] not in seen]
            queue = []
            seen.update(q[0] for q in batch)
            with cf.ThreadPoolExecutor(4) as ex:
                pages = list(ex.map(lambda q: (q, fetch(q[0])), batch))
            for (path, root, depth), page in pages:
                entry = cfg['marker'] in page and path not in skip
                if entry:
                    index.setdefault(path, {'group': group, 'root': root})
                if depth < cfg['depth'] and not (entry and mode == 'traits'):
                    queue += [(h, root, depth + 1) for h in nav_links(page) if h not in skip and h not in seen and h not in index]
        print(group, sum(1 for v in index.values() if v['group'] == group), file=sys.stderr)
    json.dump(index, open(os.path.join(CACHE, f'{mode}.json'), 'w'), ensure_ascii=False, indent=1)


def crawl_professions():
    """Von den Übersichten allen Links folgen, bis eine Seite Pakete mit Preis nennt."""
    pages, seen, queue = {}, set(PROFESSION_ROOTS), PROFESSION_ROOTS

    def load(u):
        try: return u, profession_packs(fetch(u))
        except RuntimeError as e:  # toter Link im Wiki
            print(e, file=sys.stderr)
            return u, ('', [], '')
    while queue:
        with cf.ThreadPoolExecutor(6) as ex: loaded = list(ex.map(load, queue))
        queue = []
        for u, (title, packs, content) in loaded:
            if packs:
                pages[u] = {'title': title, 'packs': packs}
                continue
            for h in re.findall(r'href=["\']([^"\'#?]+\.html)', content):
                h = unquote(h.replace(BASE, ''))
                if h not in seen and not h.startswith('http'):
                    seen.add(h)
                    queue.append(h)
    print(f'{len(pages)} Professionsseiten', file=sys.stderr)
    json.dump(pages, open(os.path.join(CACHE, 'professions.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    if sys.argv[1:] == ['professions']: crawl_professions()
    elif len(sys.argv) == 2 and sys.argv[1] in MODES: crawl(sys.argv[1])
    else: sys.exit(__doc__)

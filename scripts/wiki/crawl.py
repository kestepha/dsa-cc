"""Kategorieseiten des Regel-Wikis abgehen und alle Eintragsseiten in .wiki-cache/ laden.

  python3 scripts/wiki/crawl.py traits       # Vorteile, Nachteile, Sonderfertigkeiten -> .wiki-cache/traits.json
  python3 scripts/wiki/crawl.py professions  # Professionen -> .wiki-cache/professions.json

Einträge stehen in der Navigation der Kategorieseiten (bei Vor-/Nachteilen als Links vorteil.html?vorteil=…).
"""
import concurrent.futures as cf, html, json, os, re, sys
from wikilib import CACHE, fetch, main_html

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
    'professions': dict(roots={'profession': ['Pro_Weltlich.html', 'Pro_Zauberer.html', 'Pro_Geweihte.html']}, marker='Empfohlene Vorteile', depth=3,
                        skip={'professionen.html', 'spezies.html', 'kulturen.html', 'sonderfertigkeiten.html', 'vor-und-nachteile.html', 'magie.html',
                              'goetterwirken.html', 'ruestkammer.html', 'bestiarium.html', 'herbarium.html', 'GifteundKrankheiten.html', 'WdV18.html', 'regeln.html'}),
}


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
    if mode == 'professions':  # Titel für die Zuordnung zu src/data/professions.ts
        for path in index:
            m = re.search(r'<h[12][^>]*>(.*?)</h[12]>', main_html(fetch(path)), re.S)
            index[path]['title'] = html.unescape(re.sub(r'<[^>]+>', '', m.group(1))).strip() if m else ''
    json.dump(index, open(os.path.join(CACHE, f'{mode}.json'), 'w'), ensure_ascii=False, indent=1)


if __name__ == '__main__':
    if len(sys.argv) != 2 or sys.argv[1] not in MODES:
        sys.exit(__doc__)
    crawl(sys.argv[1])

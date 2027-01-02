"""Werte der Spezies aus dem Regel-Wiki erzeugen.

  python3 scripts/wiki/gen_species.py [zielordner]

Schreibt species.json (ohne Zielordner nach src/data/): AP, Grundwerte, Eigenschaftsänderungen, übliche Kulturen und
automatische Vor-/Nachteile. Name und Beschreibung stehen in species.ts, welche Spezies eine Kultur wählen darf in cultures.ts.
Seiten mit mehreren Herkünften (Menschen, Achaz): Werte der ersten, übliche Kulturen aller Herkünfte.
"""
import json, os, re, sys
from gen_cultures import CULTURE_PAGES
from wikilib import DATA, clean, fetch, main_html

OUT = sys.argv[1] if len(sys.argv) > 1 else DATA
PAGES = {
    'mensch': 'Spez_Menschen.html', 'elf': 'Spez_Elfen.html', 'halself': 'Spez_Halbelfen.html', 'zwerg': 'Spez_Zwerge.html', 'halbork': 'Spez_Halborks.html',
    'holberker': 'Spez_Holberker.html', 'goblin': 'spezies/goblins.html', 'ork': 'Spez_Orks.html', 'nachtalb': 'spezies/nachtalb.html', 'achaz': 'Spez_Achaz.html',
}
PROPS = {'Mut': 'MU', 'Klugheit': 'KL', 'Intuition': 'IN', 'Charisma': 'CH', 'Fingerfertigkeit': 'FF', 'Gewandtheit': 'GE', 'Konstitution': 'KO', 'Körperkraft': 'KK'}
# Automatische Vor-/Nachteile: Name auf der Speziesseite -> Eintrag in traits.json
TRAITS = {
    'Zauberer': {'id': 'vorteil:zauberer'}, 'Zweistimmiger Gesang': {'id': 'vorteil:zweistimmiger-gesang'}, 'Zäher Hund': {'id': 'vorteil:zaeher-hund'},
    'Dunkelsicht I': {'id': 'vorteil:dunkelsicht'}, 'Krankheitsresistenz I': {'id': 'vorteil:krankheitsresistenz'}, 'Kältestarre': {'id': 'nachteil:kaeltestarre'},
    'Zusätzliche Gliedmaße (Schwanz)': {'id': 'vorteil:zusaetzliche-gliedmassen-schwanz'},
    'Herausragender Sinn (Gehör)': {'id': 'vorteil:herausragender-sinn', 'option': 'Sicht/Gehör', 'spec': 'Gehör'},
    'Herausragender Sinn (Geruch & Geschmack)': {'id': 'vorteil:herausragender-sinn', 'option': 'Geruch & Geschmack', 'spec': 'Geruch & Geschmack'},
}
NO_LINK = {'Engasal': 'engasaler'}  # übliche Kulturen ohne Link auf der Speziesseite
num = lambda s: int(s.replace('−', '-').replace('–', '-'))


def sections(article):
    """Abschnitte nach dem Ende ihrer h3-ID: preis, werte, eigenschaften, kulturen …"""
    return dict(re.findall(r'<h3 id="[^"]*-(\w+)">(.*?)(?=<h3 id=|$)', article, re.S))


def rows(section):
    return [(clean(a), clean(b)) for a, b in re.findall(r'<div class="borrow"><span>(.*?)</span><b>(.*?)</b></div>', section, re.S)]


def parse(sid, page):
    articles = re.split(r'<article class="seite"', re.sub(r'<!--.*?-->', '', main_html(page), flags=re.S))[1:]
    first = sections(articles[0])
    values = {k: num(clean(v)) for k, v in re.findall(r'<div><span>(\w\w)<i>.*?</span><b>(.*?)</b></div>', first['werte'], re.S)}
    mods = []
    for label, value in rows(first['eigenschaften']):
        value = num(value.replace('je ', ''))
        if label == 'Eine beliebige Eigenschaft': mods.append({'property': 'CHOICE', 'value': value, 'choices': list(PROPS.values())})
        elif ' oder ' in label: mods.append({'property': 'CHOICE', 'value': value, 'choices': [PROPS[x] for x in label.split(' oder ')]})
        else: mods += [{'property': PROPS[x], 'value': value} for x in label.split(' und ')]
    price = first['preis'].split('<details')[0]  # danach folgt die AP-Berechnung
    by_page = {v: k for k, v in CULTURE_PAGES.items()}
    cultures = []
    for a in articles:
        for name in sections(a)['kulturen'].split('</p>')[0].split(' · '):
            href = re.search(r'href="([^"]+)"', name)
            culture = by_page.get(href[1]) if href else NO_LINK.get(clean(name))
            if culture: cultures.append(culture)
            else: print(f'{sid}: Kultur {clean(name)} ({href[1] if href else "ohne Link"}) fehlt in CULTURE_PAGES', file=sys.stderr)
    return {
        'apCost': num(re.search(r'Speziespreis<b>.*?([−–-]?\d+)', price, re.S)[1]),
        'leGrundwert': values['LE'], 'skGrundwert': values['SK'], 'zaGrundwert': values['ZK'], 'geGrundwert': values['GS'],
        'propertyMods': mods, 'usualCultures': sorted(set(cultures)),
        'automaticTraits': [{**TRAITS[name], 'level': 1} for name, _ in rows(price)],
    }


if __name__ == '__main__':
    species = {sid: parse(sid, fetch(path)) for sid, path in PAGES.items()}
    with open(os.path.join(OUT, 'species.json'), 'w', encoding='utf-8') as f:
        f.write('{\n' + ',\n'.join(f'{json.dumps(k)}:{json.dumps(v, ensure_ascii=False, separators=(",", ":"))}' for k, v in species.items()) + '\n}\n')
    print(f'{len(species)} Spezies -> {OUT}', file=sys.stderr)

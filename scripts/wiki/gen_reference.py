"""Nachschlagedaten aus dem Regel-Wiki: Kampftechniken, Sprachen, Schriften und die Namen aller Zauber/Liturgien.

  python3 scripts/wiki/gen_reference.py [zielordner]

Schreibt combatTechniques.json, languages.json und spells.json (ohne Zielordner nach src/data/).
"""
import concurrent.futures as cf, json, os, re, sys, textwrap
from crawl import nav_links
from wikilib import BASE, DATA, clean, fetch, field, main_html, page_lines

# 'Gewandheit': Tippfehler im Wiki (Dolche, Fächer, Fechtwaffen, Raufen)
PROP = {'Mut': 'MU', 'Klugheit': 'KL', 'Intuition': 'IN', 'Charisma': 'CH', 'Fingerfertigkeit': 'FF', 'Gewandtheit': 'GE', 'Gewandheit': 'GE', 'Konstitution': 'KO', 'Körperkraft': 'KK'}
# Listenseite -> Art; Einträge sind Links der Form zauber.html?zauber=Name
SPELL_LISTS = {'zauberauswahl.html': 'Zauber', 'ritualauswahl.html': 'Ritual', 'zaubertrickauswahl.html': 'Zaubertrick',
               'liturgieauswahl.html': 'Liturgie', 'zeremonieauswahl.html': 'Zeremonie', 'segenauswahl.html': 'Segnung'}
# Liturgien aus „Wege der Vereinigungen“, die in Professionspaketen stecken; die Liturgieliste führt sie nicht
UNLISTED = ['WdV-Lit_ErregungKontrollieren.html', 'WdV-Lit_GespiegelteGefuehle.html', 'WdV-Lit_HandDerLust.html']
# Magische Handlungen: Listenseite -> Traditionen, die sie als einzige lernen können
ACTION_LISTS = {'animistenkraftauswahl.html': 'Animisten', 'elfenliedauswahl.html': 'Elfen', 'verzerrte_elfenliedauswahl.html': 'Nachtalben',
                'schelmenstreichauswahl.html': 'Schelme', 'zaubermelodieauswahl.html': 'Zauberbarden', 'zauberruneauswahl.html': 'Runenschöpfer',
                'zaubertanzauswahl.html': 'Zaubertänzer', 'zibiljaritualauswahl.html': 'Zibilja',
                'hexenfluchauswahl.html': 'Hexen, Darna', 'herrschaftsritualauswahl.html': 'Druiden', 'geodenritualauswahl.html': 'Brobim-Geoden, Geoden',
                'MH_Goblinrituale.html': 'Goblinzauberinnen', 'Z_MH_Bannzeichen.html': 'Bannzeichner'}
# Der Steigerungsfaktor steht für alle Einträge gemeinsam auf der Listenseite, nicht beim Eintrag
ACTION_SF = {'hexenfluchauswahl.html': 'B', 'herrschaftsritualauswahl.html': 'B', 'geodenritualauswahl.html': 'B'}
# Diese Listen verlinken ihre Einträge als eigene Seiten mit diesem Anfang statt als zauber.html?zauber=Name
ACTION_PAGES = {'MH_Goblinrituale.html': 'MH_Goblinritual_', 'Z_MH_Bannzeichen.html': 'Z_MH_Bannzeichen_'}
# Animistenkräfte mit Stufen bzw. je Tierart: Kraft, die vorher auf FW 10 sein muss (Feld 'Voraussetzung'); höhere Stufen brauchen die vorige
FIRST_NEEDS = {'Mächtiger Patronruf': 'Patronruf', 'Tierverwandlung': 'Tierkräfte III'}
LEVELS = {'I/II': ['I', 'II'], 'I-III': ['I', 'II', 'III']}
# Diese Geweihten dürfen alle zwölf Segnungen lernen, auch wo das Wiki nur 'allgemein' nennt (GR_Segen-Regeln.html)
ALL_BLESSINGS = ['Praios', 'Rondra', 'Efferd', 'Travia', 'Boron', 'Hesinde', 'Firun', 'Tsa', 'Phex', 'Peraine', 'Ingerimm', 'Rahja',
                 'Namenloser', 'Angrosch', 'H’Szint', 'Zsahh']
# Gravesh steht in den Segen-Regeln auch dort, die Tradition-SF verbietet aber die übrigen sechs
GRAVESH_BLESSINGS = ['Eidsegen', 'Feuersegen', 'Glückssegen', 'Harmoniesegen', 'Stärkungssegen', 'Weisheitssegen']


def query_links(page):
    return [(h, clean(t)) for h, t in re.findall(r"<a href='([^'#]+\?[^'#]+)'>([^<]*)", page)]


def action_links(page):
    hrefs = [h for h in nav_links(fetch(page)) if h.startswith(ACTION_PAGES[page])]
    return [(h, page_lines(fetch(h))[0]) for h in dict.fromkeys(hrefs)]


def split_levels(s, page):
    """'Mächtiger Patronruf (Tierart) I/II' -> je Stufe und Tier ein Eintrag; Faktor und AsP je Tier stehen in der Tabelle der Seite."""
    stem, by_animal, levels = re.match(r'^(.*?)( \(Tierart\))?(?: (I/II|I-III))?$', s['name']).groups()
    if not by_animal and not levels:
        return [s]
    rows = [[clean(c) for c in re.findall(r'<td[^>]*>(.*?)</td>', r, re.S)] for r in re.findall(r'<tr.*?</tr>', page, re.S)]
    animals = [r for r in rows if len(r) == 3 and r[2] in ('A', 'B', 'C', 'D')] if by_animal else [None]
    out = []
    for a in animals:
        suffix, needs = f' ({a[0]})' if a else '', FIRST_NEEDS.get(stem)
        for level in LEVELS.get(levels, ['']):
            e = {**s, 'name': f'{stem} {level}'.strip() + suffix}
            if a:
                e.update(animal=a[0], asp=a[1], sf=a[2])
            if needs:
                e['needs'] = needs
            needs = e['name']
            out.append(e)
    return out


def combat_techniques():
    out = []
    for href, name in query_links(fetch('kampftechnikauswahl.html')):
        _, lines = page_lines(fetch(href))
        lead = [PROP[p.strip()] for p in re.split(r'/|,| und ', field(lines, 'Leiteigenschaft')) if p.strip() in PROP]
        out.append({'name': name, 'url': BASE + href, 'ranged': 'Fernkampf' in field(lines, 'Kampftechnikkategorie'),
                    'lead': lead, 'sf': field(lines, 'Steigerungsfaktor')[:1]})
        if not lead or out[-1]['sf'] not in 'ABCD':
            print(f'Kampftechnik unvollständig: {name}', file=sys.stderr)
    return out


def languages():
    langs, scripts = [], []
    b = main_html(fetch('Sprachen.html'))
    region = 'Aventurien'
    for t in re.findall(r'<table.*?</table>', b, re.S):
        rows = [[clean(c) for c in re.findall(r'<t[dh][^>]*>(.*?)</t[dh]>', r, re.S)] for r in re.findall(r'<tr.*?</tr>', t, re.S)]
        note = next((r[-1] for r in rows if r and r[0] == '' and r[-1]), '')
        m = re.search(r'in (\w+) als', note)
        region = m.group(1) if m else region
        for r in rows[1:]:
            if not r or not r[0]:
                continue
            name = r[0].replace('*', '').strip()
            if rows[0][0] == 'Sprache':
                maxlvl = 2 if re.search(r'maximale Stufe von II', r[3]) else 3
                langs.append({'name': name, 'region': region, 'dialects': r[1], 'script': r[2], 'note': r[3] if r[3] != 'Anmerkung' else '', 'maxLevel': maxlvl})
            elif r[1].isdigit():
                scripts.append({'name': name, 'region': region, 'cost': int(r[1]), 'languages': r[3]})
    for s in scripts:  # Namen sind Schlüssel: 'Hjaldingsche Runen' kosten in Myranor mehr
        if any(x['name'] == s['name'] and x['cost'] != s['cost'] for x in scripts[:scripts.index(s)]): s['name'] += f' ({s["region"]})'
    return {'languages': langs, 'scripts': scripts}


def spells():
    """Name, Art und Link aus den Listen; Probe, Steigerungsfaktor, Merkmal/Aspekt und Verbreitung von der Seite des Eintrags."""
    out = []
    for page, kind in [*SPELL_LISTS.items(), *((p, 'Magische Handlung') for p in ACTION_LISTS)]:
        links = action_links(page) if page in ACTION_PAGES else query_links(fetch(page))
        if kind == 'Liturgie': links = links + [(p, page_lines(fetch(p))[0]) for p in UNLISTED]
        with cf.ThreadPoolExecutor(6) as ex: list(ex.map(fetch, [h for h, _ in links]))  # vorab laden, einzeln dauert es Minuten
        for href, name in links:
            _, lines = page_lines(fetch(href))
            s = {'name': name, 'kind': kind, 'url': BASE + href}
            probe = re.findall(r'\b(MU|KL|IN|CH|FF|GE|KO|KK)\b', field(lines, 'Probe').split('(')[0])  # ohne '(modifiziert durch SK)'
            if len(probe) == 3:
                s['probe'] = probe
            sf = field(lines, 'Steigerungsfaktor')[:1] or ACTION_SF.get(page)
            if sf in ('A', 'B', 'C', 'D'):
                s['sf'] = sf
            for key, label in (('feature', 'Merkmal'), ('feature', 'Aspekt'), ('spread', 'Verbreitung')):
                if field(lines, label) and key not in s:
                    s[key] = field(lines, label)
            effect = re.sub(r' ([.,;])', r'\1', field(lines, 'Wirkung'))
            if effect:  # nur der Anfang als Kurztext, alles Weitere steht auf der verlinkten Seite
                s['effect'] = textwrap.shorten(effect, 160, placeholder=' …')
            if kind == 'Segnung':
                named = [g.strip() for g in field(lines, 'Anmerkung').split(':')[-1].split(',')]
                if named[0] != 'allgemein':
                    print(f'Segnung ohne Verbreitung: {name}', file=sys.stderr)
                s['spread'] = ', '.join(dict.fromkeys(named[1:] + ALL_BLESSINGS + ['Gravesh'] * (name in GRAVESH_BLESSINGS)))
            if kind == 'Magische Handlung':
                part = field(lines, 'Stammestradition') or field(lines, 'Musiktradition')
                school = re.match(r'\[Anhänger der Geoden-Schule:\] (.+)', field(lines, 'Voraussetzungen'))
                part = school.group(1) if school else part
                s['spread'] = ACTION_LISTS[page] + (f' ({part})' if part and part != 'Allgemein' else '')
            if kind == 'Magische Handlung' and len(split := split_levels(s, fetch(href))) > 1:
                out += split
                continue
            if kind not in ('Zaubertrick', 'Segnung') and ('sf' not in s or 'probe' not in s):
                print(f'Zauber/Liturgie unvollständig: {name}', file=sys.stderr)
            if '(Wesenheit)' in name:  # 'A (Spinnen), B (gegen …, Untote …) und C (gegen Dämonen)': je Wesenheit eine eigene Fertigkeit; bei der Schutzrune steht es in der Anmerkung
                # shortcut: ein Eintrag je Oberkategorie; die Unterkategorien (Kobolde, Feenwesen …) zählen laut Wiki einzeln, bei Bedarf aufteilen
                for f, beings in re.findall(r'([A-D]) \((?:gegen )?([^)]*)\)', field(lines, 'Steigerungsfaktor') + field(lines, 'Anmerkung')):
                    out += [{**s, 'name': name.replace('(Wesenheit)', b), 'sf': f} for b in re.split(r', | und ', beings)]
                continue
            out.append(s)
    last = {s['name']: s for s in out}
    for s in out:  # Namen sind Schlüssel: 'Windhose' gibt es als Zauber und als Liturgie
        if last[s['name']] is not s:
            s['name'] += f' ({s["kind"]})'
    return out


if __name__ == '__main__':
    out = sys.argv[1] if len(sys.argv) > 1 else DATA
    kt, lang, sp = combat_techniques(), languages(), spells()
    json.dump(kt, open(os.path.join(out, 'combatTechniques.json'), 'w'), ensure_ascii=False, indent=1)
    json.dump(lang, open(os.path.join(out, 'languages.json'), 'w'), ensure_ascii=False, indent=1)
    open(os.path.join(out, 'spells.json'), 'w').write('[\n' + ',\n'.join(json.dumps(s, ensure_ascii=False) for s in sp) + '\n]\n')
    print(f'{len(kt)} Kampftechniken, {len(lang["languages"])} Sprachen, {len(lang["scripts"])} Schriften, {len(sp)} Zauber/Liturgien', file=sys.stderr)

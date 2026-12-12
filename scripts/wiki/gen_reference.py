"""Nachschlagedaten aus dem Regel-Wiki: Kampftechniken, Sprachen, Schriften und die Namen aller Zauber/Liturgien.

  python3 scripts/wiki/gen_reference.py [zielordner]

Schreibt combatTechniques.json, languages.json und spells.json (ohne Zielordner nach src/data/).
"""
import json, os, re, sys
from wikilib import BASE, DATA, clean, fetch, field, main_html, page_lines

# 'Gewandheit': Tippfehler im Wiki (Dolche, Fächer, Fechtwaffen, Raufen)
PROP = {'Mut': 'MU', 'Klugheit': 'KL', 'Intuition': 'IN', 'Charisma': 'CH', 'Fingerfertigkeit': 'FF', 'Gewandtheit': 'GE', 'Gewandheit': 'GE', 'Konstitution': 'KO', 'Körperkraft': 'KK'}
# Listenseite -> Art; Einträge sind Links der Form zauber.html?zauber=Name
SPELL_LISTS = {'zauberauswahl.html': 'Zauber', 'ritualauswahl.html': 'Ritual', 'zaubertrickauswahl.html': 'Zaubertrick',
               'liturgieauswahl.html': 'Liturgie', 'zeremonieauswahl.html': 'Zeremonie', 'segenauswahl.html': 'Segnung'}
# Magische Handlungen: Listenseite -> Tradition, die sie als einzige lernen kann. Hexenflüche, Herrschafts- und
# Geodenrituale fehlen, weil das Wiki für sie keinen Steigerungsfaktor nennt.
ACTION_LISTS = {'animistenkraftauswahl.html': 'Animisten', 'elfenliedauswahl.html': 'Elfen', 'verzerrte_elfenliedauswahl.html': 'Nachtalben',
                'schelmenstreichauswahl.html': 'Schelme', 'zaubermelodieauswahl.html': 'Zauberbarden', 'zauberruneauswahl.html': 'Runenschöpfer',
                'zaubertanzauswahl.html': 'Zaubertänzer', 'zibiljaritualauswahl.html': 'Zibilja'}
# Diese Geweihten dürfen alle zwölf Segnungen lernen, auch wo das Wiki nur 'allgemein' nennt (GR_Segen-Regeln.html)
ALL_BLESSINGS = ['Praios', 'Rondra', 'Efferd', 'Travia', 'Boron', 'Hesinde', 'Firun', 'Tsa', 'Phex', 'Peraine', 'Ingerimm', 'Rahja',
                 'Namenloser', 'Angrosch', 'H’Szint', 'Zsahh']
# Gravesh steht in den Segen-Regeln auch dort, die Tradition-SF verbietet aber die übrigen sechs
GRAVESH_BLESSINGS = ['Eidsegen', 'Feuersegen', 'Glückssegen', 'Harmoniesegen', 'Stärkungssegen', 'Weisheitssegen']


def query_links(page):
    return [(h, clean(t)) for h, t in re.findall(r"<a href='([^'#]+\?[^'#]+)'>([^<]*)", page)]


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
            name = r[0].rstrip('*').strip()
            if rows[0][0] == 'Sprache':
                maxlvl = 2 if re.search(r'maximale Stufe von II', r[3]) else 3
                langs.append({'name': name, 'region': region, 'dialects': r[1], 'script': r[2], 'note': r[3] if r[3] != 'Anmerkung' else '', 'maxLevel': maxlvl})
            elif r[1].isdigit():
                scripts.append({'name': name, 'region': region, 'cost': int(r[1]), 'languages': r[3]})
    return {'languages': langs, 'scripts': scripts}


def spells():
    """Name, Art und Link aus den Listen; Probe, Steigerungsfaktor, Merkmal/Aspekt und Verbreitung von der Seite des Eintrags."""
    out = []
    for page, kind in [*SPELL_LISTS.items(), *((p, 'Magische Handlung') for p in ACTION_LISTS)]:
        for href, name in query_links(fetch(page)):
            _, lines = page_lines(fetch(href))
            s = {'name': name, 'kind': kind, 'url': BASE + href}
            probe = re.findall(r'\b(MU|KL|IN|CH|FF|GE|KO|KK)\b', field(lines, 'Probe').split('(')[0])  # ohne '(modifiziert durch SK)'
            if len(probe) == 3:
                s['probe'] = probe
            sf = field(lines, 'Steigerungsfaktor')[:1]
            if sf in ('A', 'B', 'C', 'D'):
                s['sf'] = sf
            for key, label in (('feature', 'Merkmal'), ('feature', 'Aspekt'), ('spread', 'Verbreitung')):
                if field(lines, label) and key not in s:
                    s[key] = field(lines, label)
            if kind == 'Segnung':
                named = [g.strip() for g in field(lines, 'Anmerkung').split(':')[-1].split(',')]
                if named[0] != 'allgemein':
                    print(f'Segnung ohne Verbreitung: {name}', file=sys.stderr)
                s['spread'] = ', '.join(dict.fromkeys(named[1:] + ALL_BLESSINGS + ['Gravesh'] * (name in GRAVESH_BLESSINGS)))
            if kind == 'Magische Handlung':
                part = field(lines, 'Stammestradition') or field(lines, 'Musiktradition')
                s['spread'] = ACTION_LISTS[page] + (f' ({part})' if part and part != 'Allgemein' else '')
            if kind not in ('Zaubertrick', 'Segnung') and ('sf' not in s or 'probe' not in s):
                print(f'Zauber/Liturgie unvollständig: {name}', file=sys.stderr)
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

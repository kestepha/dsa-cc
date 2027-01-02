"""Talente und Kulturen aus dem Regel-Wiki erzeugen.

  python3 scripts/wiki/gen_cultures.py [zielordner [kultur-id …]]

Schreibt talents.ts und cultureDetails.ts und setzt in cultures.ts die apCost auf die Kulturpaket-AP.
Ohne Zielordner wird src/data/ überschrieben. Mit Kultur-IDs (Zielordner dann z. B. src/data) werden nur diese neu gelesen,
talents.ts und die übrigen Kulturen bleiben, wie sie sind. Probleme (fehlende Pakete, unbekannte Talente) gehen nach stderr.
"""
import html, os, re, sys
from wikilib import DATA, cache_file, clean, fetch, main_html, ts_str

# Kultur-ID in cultures.ts -> Wiki-Seite (aus den Kategorieseiten unter kulturen.html)
CULTURE_PAGES = {
    'adoru': 'kulturen/adoru.html', 'andergaster': 'Kul_Andergaster.html', 'aranier': 'Kul_Aranier.html', 'bornlaender': 'Kul_Bornl%C3%A4nder.html',
    'ferkinas': 'kul_Ferkinas.html', 'fjarninger': 'Kul_Fjarninger.html', 'gjalsker': 'kul_Gjalsker.html', 'horasier': 'Kul_Horasier.html',
    'koboldweltler': 'rergbgfb.html', 'maraskaner': 'Kul_Maraskaner.html', 'mhanadistani': 'Kul_Mhanadistani.html', 'mittelreicher': 'Kul_Mittelreicher.html',
    'nivesen': 'Kul_Nivesen.html', 'norbarden': 'Kul_Norbarden.html', 'nordaventurier': 'Kul_Nordaventurier.html', 'nostrier': 'Kul_Nostrier.html',
    'novadis': 'Kul_Novadis.html', 'nuanaae_lie': 'Kul_Menschen/nuanaae-lie.html', 'svellttaler': 'Kul_Svellttaler.html', 'suedaventurier': 'Kul_S%C3%BCdaventurier.html',
    'thorwaler': 'Kul_Thorwaler.html', 'trollzacker': 'Kul_Trollzacker.html', 'utulus': 'Kul_Utulus.html', 'waldmenschen': 'Kul_Waldmenschen.html',
    'tocamuyac': 'Kul_Menschen/tocamuyac.html', 'engasaler': 'mk_Engasaler.html',
    'zahori': 'kul_Zahori.html', 'zyklopaeer': 'Kul_Zyklop%C3%A4er.html', 'auelfen': 'Kul_Auelfen.html', 'firnelfen': 'Kul_Firnelfen.html',
    'steppenelfen': 'Kult_Steppenelfen.html', 'waldelfen': 'Kul_Waldelfen.html', 'wuestenelfen': 'Kul_Elfen/wuestenelfen.html',
    'ambosszwerge': 'ZK_Ambosszwerge.html', 'brillantzwerge': 'ZL_Brillantzwerge.html', 'erzzwerge': 'ZK_Erzzwerge.html', 'huegelzwerge': 'ZK_H%C3%BCgelzwerge.html',
    'wildzwerge': 'kultur_wildzwerge.html', 'orkland': 'Kul_Orkland.html', 'achaz_rha': 'Kul_Achaz-Rha.html', 'ctki_ssrr': 'Kul_CtkiSsrr.html',
    'stammesachaz': 'Kul_Stammesachaz.html', 'stammesgoblins': 'kulturen/goblin-kulturen/stammesgoblins.html',
    'nai_ashyrr': 'kulturen/nachtalben-der-nai-ashyrr.html', 'holberk': 'Kul_Holberk.html', 'raeuberbande': 'Kul_Raeuberbande.html',
}
TALENT_GROUPS = [('Koerpertalente', 'Körpertalente'), ('Gesellschaftstalente', 'Gesellschaftstalente'), ('Naturtalente', 'Naturtalente'),
                 ('Wissenstalente', 'Wissenstalente'), ('Handwerkstalente', 'Handwerkstalente')]


def txt(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', '', s)).replace('\xa0', ' ')).strip()


def parse_talents():
    talents = []
    for page, label in TALENT_GROUPS:
        s = txt(re.sub(r'<[^>]+>', ' ', main_html(fetch(page + '.html')))).replace(label, '', 1)
        for chunk in re.finditer(r'(.*?)Steigerungskosten\s*:\s*([A-D])', s):
            body, sf = chunk.group(1), chunk.group(2)
            name = re.match(r'\s*(.+?)\s+(?:Einsatzmöglichkeit\w*|Probe)\s*:', body)
            probe = re.search(r'Probe\s*:\s*([A-Z]{2})\s*/\s*([A-Z]{2})\s*/\s*([A-Z]{2})', body)
            if name and probe:
                talents.append({'name': name.group(1).strip(), 'group': label, 'probe': list(probe.groups()), 'sf': sf})
    return talents


PROFESSION_LABELS = {'Weltlich': 'Weltliche Profession', 'Magisch': 'Zaubererprofession', 'Geweiht': 'Geweihtenprofession'}

# Überschriften bei den Namen, die im Wiki nicht hervorgehoben sind
NAME_LABELS = ('Nach-, Kriegs- und Ehrennamen|Kriegs- und Ehrennamen|Ehrennamen für (?:Männer|Frauen)|Ehrenname|Nachnamen|[Bb]ekannte Stämme|Stämme'
               '|typische Haeradi|Grandenfamilien Al’Anfas')


def labeled(part):
    """Absätze '<p><b class="label">Name</b> Wert</p>' -> {Name: Wert}"""
    return {txt(k): txt(v) for k, v in re.findall(r'<p><b class="label">(.*?)</b>(.*?)</p>', part, re.S)}


def parse_culture(cid, path, names):
    page = re.sub(r'<!--.*?-->', '', main_html(fetch(path)), flags=re.S)
    parts = {txt(k): v for k, v in re.findall(r'<h3 id="[^"]*">(.*?)</h3>(.*?)(?=<h3 id=|</article>|$)', page, re.S)}
    if 'Kultur und Herkunft' not in parts:
        sys.exit(f'{cid}: Seite im alten Format, {cache_file(path)} löschen und neu laden')
    origin = {k: v.split(' · ')[0] for k, v in labeled(parts['Kultur und Herkunft']).items()}  # ' · kostenlos', ' · separat zu erwerben' weg
    details = [{'label': label, 'value': origin[key]} for label, key in
               [('Sprache', 'Muttersprache III'), ('Schrift', 'Schrift'), ('Ortskenntnis', 'Ortskenntnis'), ('Sozialstatus', 'Sozialstatus')]]
    professions = [{'label': PROFESSION_LABELS.get(k, 'Übliche Profession'), 'value': v} for k, v in labeled(parts['Übliche Professionen']).items()]
    details.append({'label': 'Übliche Professionen', 'value': '', 'items': professions})
    typical, untypical = (labeled(x) for x in parts['Vor- und Nachteile'].split('<summary>Untypisch</summary>'))
    talents = labeled(parts['Talente'])
    for label, value in [('Typische Vorteile', typical['Vorteile']), ('Typische Nachteile', typical['Nachteile']), ('Untypische Vorteile', untypical['Vorteile']),
                         ('Untypische Nachteile', untypical['Nachteile']), ('Typische Talente', talents['Typisch']), ('Untypische Talente', talents['Untypisch'])]:
        details.append({'label': label, 'value': value.strip(' ,').replace('Sinnenschärfe', 'Sinnesschärfe')})  # Tippfehler im Wiki
    names_text = re.sub(r'<b>(.*?)</b>', r'\n\1', re.sub(r'\s+', ' ', parts['Typische Namen']))
    names_text = re.sub(rf' ({NAME_LABELS}): ', lambda m: '\n' + m[1][0].upper() + m[1][1:] + ': ', names_text)
    names_text = re.sub(r' (?=(?:Bein|N)amen (?:werden|erhalten) |Elfen besitzen )', r'\nHinweis: ', names_text)
    lines = [x for x in map(txt, names_text.split('\n')) if x]
    details.append({'label': 'Typische Namen', 'value': ' '.join(x for x in lines if ': ' not in x),
                    'items': [dict(zip(('label', 'value'), x.split(': ', 1))) for x in lines if ': ' in x]})

    bonus = {txt(a): int(txt(b)) for a, b in re.findall(r'<tr><td>(.*?)</td><td>(.*?)</td></tr>', parts['Kulturpaket'], re.S)}
    for name in bonus.keys() - names:
        print(f'{cid}: unbekanntes Talent im Kulturpaket: {name!r}', file=sys.stderr)
    ap = re.search(r'Kulturpaket (\d+) AP', clean(page))
    source = re.search(r'Publikation\(en\):</strong></p>\s*<p[^>]*>(.*?)</p>', page, re.S)
    return {'url': 'https://dsa.ulisses-regelwiki.de/' + path, 'apCost': int(ap[1]), 'details': details, 'packageTalents': bonus,
            'source': '; '.join(txt(x) for x in source[1].split('<br>')) if source else None}


def item_ts(x):
    s = f"{{ label: {ts_str(x['label'])}, value: {ts_str(x['value'])}"
    if x.get('items'):
        s += ', items: [' + ', '.join(item_ts(i) for i in x['items']) + ']'
    return s + ' }'


def main(out, only):
    talents = [] if only else parse_talents()
    names = {t['name'] for t in talents} or set(re.findall(r"\{ name: '([^']+)'", open(os.path.join(DATA, 'talents.ts')).read()))
    lines = ["import type { Talent } from '../types/character';", "",
             "// Quelle: https://dsa.ulisses-regelwiki.de/Koerpertalente.html (und die übrigen Talentgruppen)",
             "export const TALENTS: Talent[] = ["]
    lines += [f"  {{ name: {ts_str(t['name'])}, group: {ts_str(t['group'])}, probe: [{', '.join(ts_str(p) for p in t['probe'])}], sf: {ts_str(t['sf'])} }}," for t in talents]
    if not only: open(os.path.join(out, 'talents.ts'), 'w').write('\n'.join(lines + ["];\n"]))

    cultures = {cid: parse_culture(cid, path, names) for cid, path in CULTURE_PAGES.items() if not only or cid in only}
    old = dict((k, b) for b, k in re.findall(r"^(  '([^']+)': \{\n.*?\n  \},)$", open(os.path.join(DATA, 'cultureDetails.ts')).read(), re.S | re.M))
    lines = ["import type { CultureDetails } from '../types/character';", "",
             "// Aus dem Regel-Wiki übernommen (Kulturseiten, Stand 2026-10). Kulturpaket-AP stehen in cultures.ts.",
             "export const CULTURE_DETAILS: Record<string, CultureDetails> = {"]
    for cid in CULTURE_PAGES:
        if cid not in cultures:
            lines.append(old[cid])
            continue
        c = cultures[cid]
        lines.append(f"  {ts_str(cid)}: {{")
        lines.append(f"    url: {ts_str(c['url'])},")
        if c['source']:
            lines.append(f"    source: {ts_str(c['source'])},")
        lines.append("    details: [" + ''.join(f"\n      {item_ts(x)}," for x in c['details']) + ("\n    ]," if c['details'] else "],"))
        lines.append("    packageTalents: {" + ', '.join(f"{ts_str(k)}: {v}" for k, v in c['packageTalents'].items()) + "},")
        lines.append("  },")
    open(os.path.join(out, 'cultureDetails.ts'), 'w').write('\n'.join(lines + ["};\n"]))

    src = os.path.join(DATA, 'cultures.ts')
    s = open(src).read()
    for cid, c in cultures.items():
        if c['apCost'] is None:
            continue
        s, n = re.subn(r"(\{ id: '" + re.escape(cid) + r"',.*?apCost: )\d+", lambda m: m.group(1) + str(c['apCost']), s)
        if n != 1:
            print(f'{cid}: nicht in cultures.ts', file=sys.stderr)
    open(os.path.join(out, 'cultures.ts'), 'w').write(s)
    print(f'{len(talents)} Talente, {len(cultures)} Kulturen -> {out}', file=sys.stderr)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else DATA, sys.argv[2:])

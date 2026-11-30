"""Talente und Kulturen aus dem Regel-Wiki erzeugen.

  python3 scripts/wiki/gen_cultures.py [zielordner]

Schreibt talents.ts und cultureDetails.ts und setzt in cultures.ts die apCost auf die Kulturpaket-AP.
Ohne Zielordner wird src/data/ überschrieben. Probleme (fehlende Pakete, unbekannte Talente) gehen nach stderr.
"""
import html, os, re, sys
from wikilib import DATA, fetch, main_html, ts_str

# Kultur-ID in cultures.ts -> Wiki-Seite (aus den Kategorieseiten unter kulturen.html)
CULTURE_PAGES = {
    'adoru': 'kulturen/adoru.html', 'andergaster': 'Kul_Andergaster.html', 'aranier': 'Kul_Aranier.html', 'bornlaender': 'Kul_Bornl%C3%A4nder.html',
    'ferkinas': 'kul_Ferkinas.html', 'fjarninger': 'Kul_Fjarninger.html', 'gjalsker': 'kul_Gjalsker.html', 'horasier': 'Kul_Horasier.html',
    'koboldweltler': 'rergbgfb.html', 'maraskaner': 'Kul_Maraskaner.html', 'mhanadistani': 'Kul_Mhanadistani.html', 'mittelreicher': 'Kul_Mittelreicher.html',
    'nivesen': 'Kul_Nivesen.html', 'norbarden': 'Kul_Norbarden.html', 'nordaventurier': 'Kul_Nordaventurier.html', 'nostrier': 'Kul_Nostrier.html',
    'novadis': 'Kul_Novadis.html', 'nuanaae_lie': 'Kul_Menschen/nuanaae-lie.html', 'svellttaler': 'Kul_Svellttaler.html', 'suedaventurier': 'Kul_S%C3%BCdaventurier.html',
    'thorwaler': 'Kul_Thorwaler.html', 'trollzacker': 'Kul_Trollzacker.html', 'utulus': 'Kul_Utulus.html', 'waldmenschen': 'Kul_Waldmenschen.html',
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


def parse_culture(cid, path, names):
    body = re.sub(r'<br\s*/?>|</p>|</h\d>|</div>|</li>', '\n', main_html(fetch(path)))
    lines = [x for x in (re.sub(r'[ \t\xa0]+', ' ', l).strip() for l in html.unescape(re.sub(r'<[^>]+>', '', body)).replace('#', '\n#').split('\n')) if x]
    start = next((i for i, l in enumerate(lines) if l.startswith('Sprache')), None)
    details, source, pkg_ap, pkg_lines, in_pkg = [], None, None, [], False
    for t in (lines[start:] if start is not None else []):
        if t.startswith('Publikation'):
            source = t.split(':', 1)[1].strip()
            break
        if t.startswith('Kulturpaket'):
            in_pkg = True
            m = re.search(r'\((\d+)\s*AP', t)
            pkg_ap = int(m.group(1)) if m else None
            if not m:  # AP stehen dann in der nächsten Zeile
                pkg_lines.append(re.sub(r'^Kulturpaket\s+\S+\s*', '', t))
            continue
        if in_pkg:
            pkg_lines.append(t)
            continue
        m = re.match(r'#\s*(.*?)\s*:\s*(.*)', t)
        if m and details:
            details[-1].setdefault('items', []).append({'label': m.group(1), 'value': m.group(2)})
            continue
        m = re.match(r'([A-ZÄÖÜ][\wäöüß ]{2,30}?)\s*:\s*(.*)', t)
        if m:
            details.append({'label': m.group(1).replace('Ortkenntnis', 'Ortskenntnis'), 'value': m.group(2)})  # Tippfehler im Wiki (Zahori)
            continue
        if details:  # Fortsetzung der vorigen Zeile
            tgt = details[-1]['items'][-1] if details[-1].get('items') else details[-1]
            tgt['value'] = (tgt['value'] + ' ' + t).strip()
            continue
        print(f'{cid}: nicht zugeordnet "{t[:60]}"', file=sys.stderr)
    pkg_text = ' '.join(pkg_lines)
    if pkg_ap is None:
        m = re.search(r'\((\d+)\s*AP', pkg_text) or re.search(r'(\d+)\s*AP', pkg_text)
        if m:
            pkg_ap = int(m.group(1))
            pkg_text = (pkg_text[:m.start()] + pkg_text[m.end():]).strip(' )')
    depth, cur, parts = 0, '', []
    for ch in pkg_text:
        depth += ch == '('
        depth -= ch == ')'
        if ch == ',' and depth == 0:
            parts.append(cur)
            cur = ''
        else:
            cur += ch
    parts.append(cur)
    parts = [y for x in parts for y in re.split(r'(?<=\d)\s+(?=[A-ZÄÖÜ])', x)]  # fehlendes Komma: 'Kraftakt +1 Pflanzenkunde +1'
    bonus = {}
    for part in (x.strip() for x in parts if x.strip()):
        m = re.fullmatch(r'(.+?)\s*\+?\s*(\d+)', part)
        if m and m.group(1).strip() in names:
            bonus[m.group(1).strip()] = int(m.group(2))
        else:
            print(f'{cid}: Kulturpaket-Teil nicht erkannt: {part!r}', file=sys.stderr)
    if not details:
        print(f'{cid}: keine Angaben auf der Wiki-Seite', file=sys.stderr)
    return {'url': 'https://dsa.ulisses-regelwiki.de/' + path, 'apCost': pkg_ap, 'details': details, 'packageTalents': bonus, 'source': source}


def item_ts(x):
    s = f"{{ label: {ts_str(x['label'])}, value: {ts_str(x['value'])}"
    if x.get('items'):
        s += ', items: [' + ', '.join(item_ts(i) for i in x['items']) + ']'
    return s + ' }'


def main(out):
    talents = parse_talents()
    names = {t['name'] for t in talents}
    lines = ["import type { Talent } from '../types/character';", "",
             "// Quelle: https://dsa.ulisses-regelwiki.de/Koerpertalente.html (und die übrigen Talentgruppen)",
             "export const TALENTS: Talent[] = ["]
    lines += [f"  {{ name: {ts_str(t['name'])}, group: {ts_str(t['group'])}, probe: [{', '.join(ts_str(p) for p in t['probe'])}], sf: {ts_str(t['sf'])} }}," for t in talents]
    open(os.path.join(out, 'talents.ts'), 'w').write('\n'.join(lines + ["];\n"]))

    cultures = {cid: parse_culture(cid, path, names) for cid, path in CULTURE_PAGES.items()}
    lines = ["import type { CultureDetails } from '../types/character';", "",
             "// Aus dem Regel-Wiki übernommen (Kulturseiten, Stand 2026-10). Kulturpaket-AP stehen in cultures.ts.",
             "export const CULTURE_DETAILS: Record<string, CultureDetails> = {"]
    for cid, c in cultures.items():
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
    main(sys.argv[1] if len(sys.argv) > 1 else DATA)

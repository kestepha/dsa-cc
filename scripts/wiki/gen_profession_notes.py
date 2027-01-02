"""Paketteile auswerten, die gen_professions.py nur als Text (`notes`) übernimmt: Tippfehler im Wiki, Auswahlen, Varianten.

  python3 scripts/wiki/gen_profession_notes.py [zielordner]

Läuft nach gen_professions.py und braucht nur professions.json, keine Wiki-Seiten. Was Text bleibt, steht auf stderr.
Ein zweiter Lauf ändert nichts mehr.
"""
import json, os, re, sys
from gen_professions import PROPS, SF_KINDS, blessings, cultures, find_spell, kt_names, lookup, match_trait, package_trait, talent_names
from wikilib import DATA

FILE = os.path.join(sys.argv[1] if len(sys.argv) > 1 else DATA, 'professions.json')
SPEC = 'allgemein:fertigkeitsspezialisierung-talente'
TYPOS = [
    (r'Heilkunde Krank(?:heit|heuten)\b', 'Heilkunde Krankheiten'), (r'Menschenkennt(?:nisse|nuis)\b', 'Menschenkenntnis'), (r'Brett-? ?(?:&|und) Gl[üu]cks?spiel', 'Brett- & Glücksspiel'),
    (r'Lederarbeiten', 'Lederbearbeitung'), (r'Malen & Zeichen\b', 'Malen & Zeichnen'), (r'Sagen& ', 'Sagen & '), (r'Lebensmittelverarbeitung', 'Lebensmittelbearbeitung'),
    (r'\bArm(?:brust|bürste)\b', 'Armbrüste'), (r'\bSchleuder\b', 'Schleudern'), (r'\bLanze\b', 'Lanzen'), (r'\bZweihänder\b', 'Zweihandschwerter'), (r'\bRauen\b', 'Raufen'),
    (r'\bMentekel\b', 'Menetekel'), (r'(\d)\*', r'\1'), (r'(\d)statt', r'\1 statt'), (r'Aquafaxius \(6', 'Aquafaxius 6'),
]
# Angaben, die in den Notizen fehlen oder unlesbar sind, aus den neuen Wiki-Seiten (Stand 29.12.2026)
EXTRA = {
    ('garether-kriegerin', None): {'languageAP': {'ap': 8, 'scripts': True}},
    ('neethaner-kriegerin', None): {'addPackage': ['Berittener Kampf', 'Finte I']},
    # SF, die das alte Wiki nur bei den Mindestwerten nannte („KO 13 (für die SF Belastungsgewöhnung I)“)
    ('neersander-krieger', None): {'addPackage': ['Belastungsgewöhnung I']},
    ('rommilyser-kriegerin', None): {'addPackage': ['Rommilys-Stil']},
    ('sarvinio-della-monte-schwertgesellin', None): {'addPackage': ['Finte I']},
    ('thorwaler-krieger', None): {'addPackage': ['Wuchtschlag I']},
    ('nuan-nivesisches-wolfskind', None): {'require': ['Vorteil Wolfsblut', 'Vorteil Wolfskind']},
    ('haremswaechter', None): {'cultureConstraint': ['aranier', 'mhanadistani', 'novadis']},
    ('ceoladir', None): {'addPackage': ['Fertigkeitsspezialisierung Musizieren']},
    ('entdecker', None): {'specChoice': ['Geographie', 'Geschichtswissen', 'Götter & Kulte', 'Sagen & Legenden']},
    ('horasischer-kartograph', None): {'specChoice': ['Geographie', 'Geschichtswissen', 'Götter & Kulte', 'Sagen & Legenden']},
    ('wandergesellin', None): {'talentBudget': {'ap': 16, 'group': 'Handwerkstalente'}},
    ('weissmagier-der-halle-des-lebens-zu-norburg', None): {'talentBudget': {'ap': 6, 'group': 'Handwerkstalente', 'others': True}},
    ('weissmagierin-der-akademie-von-licht-und-dunkelheit-zu-nostria', None): {'talentBudget': {'ap': 6, 'group': 'Handwerkstalente', 'others': True}},
    ('runenschoepfer-runahoefundur', None): {'talentBudget': {'ap': 24, 'talents': ['Holzbearbeitung', 'Lederbearbeitung', 'Metallbearbeitung', 'Steinbearbeitung', 'Stoffbearbeitung'], 'max': 8}},
    ('diener-der-erdmutter', 'gefaehrte-des-erzes'): {'swap': {'Ignifaxius': ('Archofaxius', 6), 'Flammenwand': ('Steinwand', 5)}},
    ('diener-der-erdmutter', 'gefaehrte-des-humus'): {'swap': {'Ignifaxius': ('Humofaxius', 6), 'Flammenwand': ('Dornenwand', 5)}},
    ('diener-der-erdmutter', 'gefaehrte-der-luft'): {'swap': {'Ignifaxius': ('Orcanofaxius', 6), 'Flammenwand': ('Sturmwand', 5)}},
    ('diener-der-erdmutter', 'orcanofaxius-6-statt-ignifaxius-sturmwand-5-statt-flammenwand-gefaehrte-des-wassers'):
        {'name': 'Gefährte des Wassers', 'swap': {'Ignifaxius': ('Aquafaxius', 6), 'Flammenwand': ('Wellenwand', 5)}},  # ID bleibt wegen alter Spielstände
    ('tageloehner', 'fuhrmann-frau'): {'talents': {'Fahrzeuge': 6}},
    ('gladiatorin', 'grubenkaempfer-in'): {'combatChoices': []},
    ('soldatin', 'bogenschuetze-in'): {'combatChoices': [], 'combatTechniques': {'Bögen': 12}},
    ('hoefling', 'diplomat-in'): {'combatChoices': []},
    ('hoefling', 'hofdame'): {'combatChoices': [], 'cultureConstraint': ['andergaster']},
    ('bardin', 'geschichtenerzaehler-in-und-haimamud'): {},  # die Kultur gilt nur für Haimamudim, nicht für Geschichtenerzähler
    ('bardin', 'skalde-in'): {'cultureConstraint': ['thorwaler']},
    ('gelehrte', 'zahlenmystiker-in'): {'cultureConstraint': ['aranier', 'maraskaner', 'mhanadistani', 'novadis', 'erzzwerge']},
    ('haendler', 'tauschhaendler-in'): {'cultureConstraint': ['fjarninger', 'utulus', 'waldmenschen', 'nivesen', 'tocamuyac']},
    ('tahayaschamanin', None): {'cultureConstraint': ['waldmenschen', 'utulus', 'tocamuyac']},  # bei den Tocamuyac laut Kulturseite üblich
    ('baeuerin', 'viehzuechter-in'): {'removeSpecs': ['Pflanzenkunde oder Tierkunde'], 'addPackage': ['Fertigkeitsspezialisierung Tierkunde']},
}
# Notizen, die durch EXTRA erledigt sind oder nur Reste eines Zeilenumbruchs waren
DONE = {
    ('garether-kriegerin', None): ['Sprachen und Schriften für insgesamt'], ('neethaner-kriegerin', None): ['Berittener Kampf. Finte I'], ('rommilyser-kriegerin', None): ['Abenteuerpunkte'],
    ('nuan-nivesisches-wolfskind', None): ['Ahnenblut'], ('haremswaechter', None): ['Mhanadistani'], ('ceoladir', None): ['frei wählbare'],
    ('entdecker', None): ['eines der folgenden Talente', 'Geschichtswissen', 'Götter & Kulte', 'Sagen & Legenden'], ('horasischer-kartograph', None): ['eines der folgenden Talente', 'Geschichtswissen', 'Götter & Kulte', 'Sagen & Legenden'],
    ('wandergesellin', None): ['16 weitere AP'], ('weissmagier-der-halle-des-lebens-zu-norburg', None): ['6 AP'], ('weissmagierin-der-akademie-von-licht-und-dunkelheit-zu-nostria', None): ['6 AP'],
    ('runenschoepfer-runahoefundur', None): ['24 AP', 'die der Runen', 'Leder', 'Metall', 'Stein', 'Stoff'], ('tageloehner', 'fuhrmann-frau'): ['Fahrzeuge'],
    ('diener-der-erdmutter', 'orcanofaxius-6-statt-ignifaxius-sturmwand-5-statt-flammenwand-gefaehrte-des-wassers'): ['Aquafaxius'],
    ('gladiatorin', 'grubenkaempfer-in'): ['keine weitere'], ('soldatin', 'bogenschuetze-in'): ['Bögen 12'], ('hoefling', 'diplomat-in'): ['Schwerter und'], ('hoefling', 'hofdame'): ['Schwerter und', 'Hofdamen'],
    ('bardin', 'skalde-in'): ['Skalden'], ('gelehrte', 'zahlenmystiker-in'): ['Zahlenmystiker', 'Maraskaner', 'Mhanadistani', 'Novadis'], ('haendler', 'tauschhaendler-in'): ['Tauschhändler', 'Utulus', 'Waldmenschen'],
    ('baeuerin', 'viehzuechter-in'): ['nur Fertigkeitsspezialisierung'],
}
report = []


def put(o, key, name, value):
    o.setdefault(key, {})[name] = value


def add_spell(o, base, name, value):
    """Zauber ins Paket (Liste) bzw. in die Variante (Zuordnung Name -> Wert)."""
    s = find_spell(name)
    if not s: return False
    if base is None:
        if not any(x['name'] == s['name'] for x in o.setdefault('spells', [])):
            o['spells'].append({'name': s['name'], **({'value': value} if value is not None else {}), 'kind': s['kind'], 'url': s['url']})
    else: put(o, 'spells', s['name'], value)
    return True


def drop_spell(o, base, name):
    s = find_spell(name)
    if not s or not any(x['name'] == s['name'] for x in base.get('spells', [])): return False
    o.setdefault('removeSpells', []).append(s['name'])
    return True


def require(o, text):
    hit = match_trait(text, ['vorteil', 'nachteil'] + SF_KINDS)
    if hit: o.setdefault('requiredTraits', []).append(package_trait(hit))
    return bool(hit)


def set_value(o, base, name, value):
    if name in talent_names: put(o, 'talents', name, value)
    elif name in kt_names: put(o, 'combatTechniques', name, value)
    else: return add_spell(o, base, name, value)
    return True


def kts(text): return [k for k in kt_names if re.search(rf'(?<!\w){re.escape(k)}(?!\w)', text)]


def evaluate(notes, o, base):
    """Notizen auswerten; gibt zurück, was Text bleibt."""
    rest, i = [], 0
    if any(re.search(r'statt der angegebenen$|^Statt der bisherigen Zauber', n) for n in notes):
        for s in base['spells']: drop_spell(o, base, s['name'])
        if base.get('spellChoices'): o['spellChoices'] = [c for c in base['spellChoices'] if c['value'] is None]  # Zaubertricks bleiben wählbar
    while i < len(notes):
        raw = notes[i]; i += 1
        n = raw
        for old, new in TYPOS: n = re.sub(old, new, n)
        n = re.sub(r'^(zusätzliche )?Voraussetzung(en)?:? |^(Statt der bisherigen )?Zauber: |^Liturgien: |^Talente: | statt der angegebenen$', '', n)
        n = re.sub(r'^Sonderfertigkeiten: (?=Sprachen)', '', n)
        if m := re.match(rf'^({PROPS}) (\d+)( \(für .*\))?$', n): put(o, 'minProperties', m[1], int(m[2])); continue
        if m := re.match(r'^Sprachen( und Schriften)? für insgesamt (\d+)', n): o['languageAP'] = {'ap': int(m[2]), 'scripts': bool(m[1])}; continue
        if m := re.match(r'^zusätzlich (\d+) AP für Sprachen und Schriften$', n): o['languageAP'] = {'ap': base['languageAP']['ap'] + int(m[1]), 'scripts': True}; continue
        if n == 'Spezies Elf (18 AP)': o['speciesConstraint'] = ['elf']; continue
        if re.match(r'^(Vorteil Geweihter|Nachteil Prinzipientreue|Verpflichtungen) ?', n) and require(o, n): continue
        if names := blessings(n):
            for x in names: add_spell(o, base, x, None)
            continue
        # 'eine der folgenden Kampftechniken 12: Fechtwaffen', 'Hiebwaffen', 'Schwerter' (an den Kommas getrennt)
        if m := re.match(r'^eine .*Kampftechnik(?:en)? .*?(\d+)(?: statt \d+)?: (.*)$', n):
            options = kts(m[2])
            while i < len(notes) and kts(notes[i]) and not re.search(r'\d', notes[i]): options += kts(notes[i]); i += 1
            o['combatChoices'] = [*(o.get('combatChoices') or []), {'count': 1, 'value': int(m[1]), 'options': options}]; continue
        if (m := re.match(r'^(.+) oder (.+?) (\d+)(?: statt (?:(.+) )?\d+)?$', n)) and m[1] in kt_names and m[2] in kt_names:
            o['combatChoices'] = [*(o.get('combatChoices') or []), {'count': 1, 'value': int(m[3]), 'options': [m[1], m[2]]}]
            if m[4]: put(o, 'combatTechniques', m[4], 6)
            continue
        # 'A 5 statt B' ersetzt; 'A 7 statt 6' und 'A 4' setzen den Wert
        if (m := re.match(r'^([^\d]+?) (\d+) statt ([^\d]+?)(?: \d+)?$', n)) and base:
            name, value, old = m[1], int(m[2]), m[3]
            if old in talent_names or old in kt_names:
                if set_value(o, base, name, value): put(o, 'talents' if old in talent_names else 'combatTechniques', old, 0 if old in talent_names else 6); continue
            elif find_spell(name) and drop_spell(o, base, old) and add_spell(o, base, name, value): continue
        parts = re.findall(r'(?:\w+: )?([^\d:]+?) (\d+)(?: statt \d+)?(?: |$)', n)
        if parts and re.fullmatch(r'(?:(?:\w+: )?[^\d:]+? \d+(?: statt \d+)?(?: |$))+', n) and all(p in talent_names or p in kt_names or find_spell(p) for p, _ in parts):
            for p, v in parts: set_value(o, base, p, int(v))
            continue
        rest.append(raw)
    return rest


def apply_extra(o, base, key):
    extra = EXTRA.get(key, {})
    for k, v in extra.items():
        if k == 'addPackage':
            field = 'packageTraits' if base is None else 'addTraits'
            have = o.setdefault(field, [])
            for text in v:
                t = package_trait(match_trait(text, SF_KINDS))
                if t not in have: have.append(t)
        elif k == 'require':
            for text in v:
                if not any(t['id'] == match_trait(text, ['vorteil'])['id'] for t in o.get('requiredTraits', [])): require(o, text)
        elif k == 'swap':
            if 'removeSpells' not in o:
                for old, (new, value) in v.items(): assert drop_spell(o, base, old) and add_spell(o, base, new, value)
        elif k in ('talents', 'combatTechniques'):
            for name, value in v.items(): put(o, k, name, value)
        else: o[k] = v


def process(o, base, pid):
    key = (pid, o['id'] if base else None)
    done = tuple(DONE.get(key, []))
    notes = [n for n in o.pop('notes', []) if not (done and n.startswith(done))]
    # 'Voraussetzungen: Sonderfertigkeiten: Sprachen …, Finte I': die SF-Zeile steht im falschen Feld und gehört zum Paket
    if base is None and re.search(r'Sonderfertigkeiten: Sprachen', o['prerequisites']):
        package = o.setdefault('packageTraits', [])
        for t in o.pop('requiredTraits', []):
            if t not in package: package.append(t)
    rest = evaluate(notes, o, base)
    apply_extra(o, base, key)
    if base is not None:
        added = o.get('addTraits', [])
        # Geweihte Varianten: die Tradition ist Voraussetzung und kostet extra, Mondsicht ist hier die Liturgie
        if any(t['id'] == 'vorteil:geweihter' for t in o.get('requiredTraits', [])):
            o['requiredTraits'] += [t for t in added if t['id'].startswith('karmal:tradition-')]
            for t in added:
                if t['id'] == 'karmal:mondsicht': add_spell(o, base, 'Mondsicht', int(t['spec']))
            o['addTraits'] = [t for t in added if not t['id'].startswith('karmal:')]
        for t in o.get('addTraits', []):  # 'Rechnen anstatt Fertigkeitsspezialisierung Handel'
            if m := re.match(r'^(.+?) (?:an)?statt (?:Fertigkeitsspezialisierung )?(.+)$', t.get('spec', '')):
                t['spec'] = re.sub(r'Krankheit$', 'Krankheiten', m[1])
                if any(x.get('spec') == m[2] for x in base.get('packageTraits', [])): o['removeSpecs'] = [m[2]]
                t.pop('option', None)
        if not o.get('addTraits', True): del o['addTraits']
    if rest:
        o['notes'] = rest
        report.append(f'{pid}{" / " + o["name"] if base else ""}: {rest}')


def main():
    professions = json.load(open(FILE, encoding='utf-8'))
    for p in professions:
        process(p, None, p['id'])
        for v in p.get('variants', []): process(v, p, p['id'])
    with open(FILE, 'w', encoding='utf-8') as f: f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in professions) + '\n]\n')
    print('\n'.join(report), file=sys.stderr)


if __name__ == '__main__':
    main()

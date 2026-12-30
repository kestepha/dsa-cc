"""Professionen und Varianten ergänzen, die es nur im umgebauten Wiki gibt, dazu fehlende Auswahlen und berechnete Preise.

  python3 scripts/wiki/gen_profession_new.py [zielordner]

Läuft nach gen_profession_prices.py, schreibt professions.json und die Empfehlungen in traitRecommendations.json. Ein zweiter Lauf ändert nichts mehr.
Was nicht zu lesen ist, steht als `notes` in den Daten und auf stderr.
"""
import json, os, re, sys
from gen_profession_prices import PACKS, PAGES, crawl, words
from gen_professions import parse_prerequisites, report
from profession_page import SPEC, package, recommendations, requirements, sf, spell, view
from wikilib import BASE, DATA, clean, fetch, slug

OUT = sys.argv[1] if len(sys.argv) > 1 else DATA
SUFFIX = ' (erfahren/kompetent/meisterlich)'
GRADES = ['Erfahren', 'Kompetent', 'Meisterlich']
DRAKONIA = 'Pro_Magier/graue-gilde-graue-gilde-des-geistes/graumagier-des-konzils-der-elemente-zu-drakonia.html'
HOMUNCULUS = 'PRO_MAGIEDILETTANTEN/homunculusalchimist-erfahren-kompetent-meisterlich.html'
CATEGORIES = [(r'/kaempfer/|^Pro_K', 'kämpfer'), (r'/ordensleute/', 'ordensleute'), (r'/profane/', 'profane'), (r'/geweihte/', 'geweihte')]
# Auf diesen Seiten ist jedes Paket eine eigene Profession (so führt sie die App schon)
SEPARATE = {
    'Sippenkrieger': {'Al’Beni (Kodex)': 'Sippenkrieger der Al’Beni (Kodex)', 'Al’Beni (Wüstenreich)': 'Sippenkrieger der Al’Beni (Wüstenreich)', 'Aranischer Sippenkrieger (Kodex)': None, 'Norbardischer Sippenkrieger': None},
    'Adersin-Schwertgeselle': {'Comante-Schwertgeselle': None, 'Leddici-Schwertgeselle': None},
    'Scanlail ni Uinin-Schwertgeselle': {'Efferdanez-Schwertgeselle': None},
    'Buskur': {'Azilajid-Buskur': None, 'Endijian-Buskur': None, 'Sefirasab-Buskur': None},
    'Nipakau-Kocan (Tahaya-Geisterkrieger)': {'Tschopukikuha': 'Nipakau-Kocan (Tschopukikuha)'},
    'Efferdgeweihte': {'Siebenwindküste – Küstenwächter': 'Efferdgeweihte der Siebenwindküste (Küstenwächter)'},
}
# Keine neuen Pakete: Grundpakete unter anderem Namen, Pakete, die die App als eigene Profession hat,
# und die Draconiterin (Zweige samt Stil „Weg der Gelehrten“, den man in der App selbst wählt)
SKIP = {'Ungeweiht', 'Ungeweihter Therbûnit', 'Ottajasko-Rekkerin', 'Walfänger (Wolfsfrost)'}
SKIP_IDS = {'draconiterin'}
FIRST = {'Effizienzthese A', 'Rohals Erben', 'Ohne Stile'}  # Grundpakete neuer Professionen
# Freie Budgets, die die App nicht kennt: nicht im Preis, dafür lernt man die Zauber selbst (Summe bleibt gleich)
FREE = r'^(Vier weitere Zauber|Weitere Liturgien|Zauber der Merkmalskenntnis|Zauberstile und magische SF|\d Zaubertricks|Merkmalskenntnis \(nach Spezialgebiet\))$'
# Von der App berechnete Preise (Summe der Paketteile): Der Preis im Wiki passt nicht zu dessen eigener Paketliste, oder es nennt keinen.
# Der Test „jedes Paket kostet, was seine Teile kosten“ meldet Abweichungen
COMPUTED = {
    'adoru-schwertkaempfer-shindai': {None: 291},
    'buendlerin-des-wahren-glaubens': {'geweihte-buendlerin-des-wahren-glaubens': 240},
    'draconiterin': {'eiserne-schlange': 301, 'sakraler-zweig': 349},
    'daemonenbeschwoerer': {'meisterlich': 700},
    'erleuchteter-des-blutes': {'korgeweihter-erleuchteter-des-blutes': 381},
    'erotikkuenstler': {None: 135},
    'ferkinaschamane': {None: 301},
    'haremswaechter': {'haremsaufseher-in': 264},
    'herr-der-erde-luftherr': {None: 349, 'eisherr': 349, 'erzherr': 344, 'feuerherr': 349, 'humusherr': 342, 'wasserherr': 349},
    'klingensaengerin-der-shakagra': {'eisgaenger': 306},
    'korgeweihter': {None: 373},
    'lyceum-kurtisane': {None: 240},
    'magier-schueler-des-honinger-collegiums': {None: 251},
    'marbopriester': {None: 293},
    'namenloser-geweihter': {None: 332},
    'nandusgeweihte': {None: 285},
    'swafnirgeweihte': {None: 300},
    'saebeltaenzerin-2': {'rahjageweihte-r-saebeltaenzer-in': 384},
    'traviageweihter': {None: 246},
    'trollzackerschamanin': {None: 336},
    'tsageweihte': {None: 315},
    'weissmagierin-der-akademie-der-herrschaft-zu-elenvina': {None: 306},
    'wirtin': {'schankbursche-schankmagd': 187},
    'zauberweber-der-shakagra': {'elementarist': 223},
}
HOMUNCULI = [('Alrauniger Homunculus', 225, 325, 525), ('Salamandrischer Homunculus', 225, 333, 525), ('Homunculushündchen', 225, 325, 525), ('Homunculus Lemmini', 227, 327, 525), ('Flatter-Homunculus', 225, 325, 525)]
DRAKONIA_AP = (317, 307, 314, 335, 313, 308)
# Seiten ohne Tabelle: neue Pakete von Hand nach den „Änderungen gegenüber dem Grundpaket“
SEGEN = ['Eidsegen', 'Feuersegen', 'Geburtssegen', 'Glückssegen', 'Grabsegen', 'Harmoniesegen', 'Kleiner Heilsegen', 'Kleiner Schutzsegen', 'Speisesegen', 'Stärkungssegen', 'Tranksegen', 'Weisheitssegen']
FROM_TEXT = {
    'amazone': [
        {'name': 'Bogenschützin', 'apCost': 295, 'talents': {'Metallbearbeitung': 0, 'Holzbearbeitung': 3}, 'combatTechniques': {'Bögen': 12, 'Schilde': 6, 'Schwerter': 10}, 'minProperties': {'FF': 13, 'IN': 13},
         'addTraits': ['Schnellladen (Bögen)', 'Präziser Schuss/Wurf I', 'Berittener Schütze'], 'removeTraits': ['kampf:finte', 'kampf:vorstoss']},
        {'name': 'Kundschafterin', 'apCost': 340, 'talents': {'Klettern': 6, 'Sinnesschärfe': 6, 'Wildnisleben': 6, 'Orientierung': 6, 'Fährtensuchen': 6}, 'combatTechniques': {'Schwerter': 10}, 'removeTraits': ['kampf:vorstoss']},
        {'name': 'Rondrageweihte Amazone', 'apCost': 373, 'talents': {'Götter & Kulte': 6, 'Bekehren & Überzeugen': 4}, 'addTraits': ['Fertigkeitsspezialisierung Götter & Kulte'],
         'requiredTraits': [{'id': 'vorteil:geweihter', 'level': 1}, {'id': 'karmal:tradition-rondrakirche', 'level': 1}],
         'spells': {**dict.fromkeys(SEGEN), 'Ehrenhaftigkeit': 6, 'Göttliche Klinge': 5, 'Heldenkraft': 4, 'Schmerzresistenz': 6}}],
    'rondrageweihter': [{'name': 'Bornland', 'apCost': 313, 'combatTechniques': {'Raufen': 10, 'Schilde': 11, 'Schwerter': 11, 'Zweihandschwerter': 11}, 'languageAP': {'ap': 10, 'scripts': True}, 'combatChoices': [],
         'talents': {'Körperbeherrschung': 4, 'Kraftakt': 4, 'Reiten': 3, 'Selbstbeherrschung': 4, 'Sinnesschärfe': 2, 'Bekehren & Überzeugen': 2, 'Etikette': 5, 'Menschenkenntnis': 3, 'Willenskraft': 5, 'Tierkunde': 2, 'Wildnisleben': 3,
                     'Geschichtswissen': 2, 'Götter & Kulte': 6, 'Kriegskunst': 4, 'Rechnen': 2, 'Rechtskunde': 4, 'Sagen & Legenden': 4, 'Heilkunde Wunden': 2, 'Metallbearbeitung': 4},
         'spells': {'Ehrenhaftigkeit': 6, 'Göttliche Klinge': 5, 'Schmerzresistenz': 5, 'Heldenkraft': 4, 'Kampfgeschick': 5}, 'full': True}],
    'priesterin-der-vier-ojomyaa': [{'name': 'Sindaru-Verehrer/in', 'apCost': 276, 'talents': {'Geschichtswissen': 7, 'Rechtskunde': 6}}],
    'adoru-magier-dorukha-goetterblut': [{'name': 'Erz', 'apCost': 329, 'removeSpells': ['Drachenleib', 'Flammenwand', 'Ignifaxius', 'Ignisphaero', 'Brandform', 'Reinheit der Lohe'],
         'spells': {'Archofaxius': 7, 'Archosphaero': 4, 'Basaltleib': 2, 'Steinwand': 6, 'Erhabenheit des Marmors': 3, 'Felsenform': 6}}],
}
TERRAIN = [{'name': n, 'id': 'allgemein:gelaendekunde', 'level': 1, 'spec': n} for n in ('Eis- und Schneekundig', 'Gebirgskundig', 'Steppenkundig', 'Sumpfkundig', 'Waldkundig')]
# Eine SF nach Wahl im Paket; `name` ist der Auswahltext
TRAIT_CHOICES = {
    'haremswaechter': [{'name': 'Finte I', 'id': 'kampf:finte', 'level': 1}, {'name': 'Wuchtschlag I', 'id': 'kampf:wuchtschlag', 'level': 1}],
    'firungeweihter': TERRAIN,
    'ifirngeweihte': [t for t in TERRAIN if t['name'] != 'Sumpfkundig'],
}
ADORU_FIRE = {'Drachenleib': 2, 'Flammenwand': 6, 'Ignifaxius': 7, 'Ignisphaero': 4, 'Brandform': 6, 'Reinheit der Lohe': 3}
SHINXIR = {
    'prerequisites': 'Vorteil Geweihter (25 AP), Nachteil Prinzipientreue II (Shinxirkult) (–20 AP), Verpflichtungen II (Shinxirkult) (–20 AP), Sonderfertigkeit Tradition (Shinxirkult) (165 AP)',
    'packageTraits': [{'id': SPEC, 'level': 1, 'spec': 'Götter & Kulte'}], 'languageAP': {'ap': 8, 'scripts': True}, 'combatTechniques': {'Armbrüste': 10, 'Raufen': 10},
    'combatChoices': [{'count': 2, 'value': 12, 'options': ['Hiebwaffen', 'Kettenwaffen', 'Schwerter', 'Stangenwaffen', 'Zweihandschwerter']}],
    'talents': {'Körperbeherrschung': 4, 'Kraftakt': 4, 'Selbstbeherrschung': 7, 'Sinnesschärfe': 3, 'Bekehren & Überzeugen': 5, 'Einschüchtern': 4, 'Gassenwissen': 4, 'Menschenkenntnis': 2, 'Willenskraft': 5, 'Geschichtswissen': 5,
                'Götter & Kulte': 6, 'Kriegskunst': 8, 'Rechnen': 4, 'Rechtskunde': 4, 'Sagen & Legenden': 2, 'Handel': 4, 'Heilkunde Wunden': 3, 'Metallbearbeitung': 3},
}
SHINXIR_SPELLS = {**dict.fromkeys(['Eidsegen', 'Feuersegen', 'Grabsegen', 'Kleiner Schutzsegen', 'Stärkungssegen', 'Tranksegen']),
                  'Angriffslust': 6, 'Bann der Furcht': 5, 'Geist des Strategen': 6, 'Göttliche Klinge': 6, 'Schutz der Hornissenkönigin': 5, 'Speer des Athleten': 5}
# Professionen, deren Kampftechniken samt Auswahlen und freiem Budget neu gelesen werden: Seite, Pakete in der Reihenfolge Grundpaket, Varianten
COMBAT = {
    'soldatin': [0, 1, 2, 3], 'premer-kriegerin': [0], 'rosenritter': [0], 'windhager-sippenkrieger': [7], 'aranischer-sippenkrieger': [4], 'wirtin': [0, None, None, 2], 'stammeskriegerin': [0], 'kaempferin': [0],
}
report.clear()


def key(t): return (t['id'], t.get('spec') if t['id'] == SPEC else None, t.get('option'))


def highest(ts):
    """Je SF nur die höchste Stufe ('Finte I' und 'Finte II')."""
    out = {}
    for t in ts:
        if key(t) not in out or out[key(t)]['level'] < t['level']: out[key(t)] = t
    return list(out.values())


def read(u, i, label, ap):
    """Paket i einer Seite als Profession ohne Kopfdaten."""
    h = view(fetch(u), i)
    p, unread, total = package(h, label)
    if total != ap: report.append(f'{label}: Teile {total} AP, Preis {ap} AP')
    req = requirements(h, label)
    notes = req.pop('notes', [])
    if 'packageTraits' in p: p['packageTraits'] = highest(p['packageTraits'])
    for n in unread:
        name, cost = re.match(r'(.*?) \([^()]*\) (\d+) AP$', n).groups()
        if name == 'Ein Zaubertrick nach Wahl':  # die Liste steht nur im Text
            text = clean(h).split(f'{name} aus')[1].split('.')[0]
            p['spellChoices'] = [{'count': 1, 'value': None, 'options': [spell(x.strip(), None) for x in text.split(',')]}]
        elif re.match(FREE, name):
            ap -= int(cost)
            notes.append(f'{name}{"" if "Merkmal" in name or "SF" in name else " nach Wahl"} für {cost} AP: nicht im Preis, selbst wählen')
        else: notes.append(f'{name} ({cost} AP)')
    return {'apCost': ap, **req, **p, **({'notes': notes} if notes else {})}


def delta(base, p, label):
    """Unterschiede eines Pakets zum Grundpaket als Variante."""
    v = {'apCost': p['apCost']}
    for k, start in (('talents', 0), ('combatTechniques', 6)):
        a, b = base.get(k, {}), p.get(k, {})
        if d := {n: b.get(n, start) for n in {**a, **b} if a.get(n, start) != b.get(n, start)}: v[k] = d
    a, b = [{s['name']: s.get('value') for s in x.get('spells', [])} for x in (base, p)]
    if d := {n: x for n, x in b.items() if n not in a or a[n] != x}: v['spells'] = d
    if d := [n for n in a if n not in b]: v['removeSpells'] = d
    for k in ('combatChoices', 'spellChoices'):
        if base.get(k, []) != p.get(k, []): v[k] = p.get(k, [])
    if p.get('languageAP') and p['languageAP'] != base.get('languageAP'): v['languageAP'] = p['languageAP']
    a, b = base.get('packageTraits', []), p.get('packageTraits', [])
    for t in b:  # die Tabelle nennt die Waffe nicht immer
        if t['id'] == 'magisch:bindung-des-bannschwerts' and not t.get('spec'): t.update({k: x[k] for x in a if x['id'] == t['id'] for k in ('option',) if k in x})
    if base.get('specChoice'): b = [t for t in b if ' oder ' not in t.get('spec', '')]
    add = [t for t in b if not any(key(t) == key(x) and x['level'] >= t['level'] for x in a)]
    gone = [t for t in a if not any(key(t) == key(x) for x in b)]
    if add: v['addTraits'] = add
    if d := [t['spec'] for t in gone if t.get('spec')]: v['removeSpecs'] = d
    if d := [t['id'] for t in gone if not t.get('spec')]: v['removeTraits'] = d
    if {t['id'] for t in add} & set(v.get('removeTraits', [])): report.append(f'{label}: SF gleichzeitig neu und entfernt')
    a, b = base.get('requiredTraits', []), p.get('requiredTraits', [])
    if d := [t for t in b if not any(x['id'] == t['id'] for x in a)]: v['requiredTraits'] = d
    if d := [t['id'] for t in a if not any(x['id'] == t['id'] for x in b)]: report.append(f'{label}: verlangt nicht mehr {d}')
    a, b = base.get('minProperties', {}), p.get('minProperties', {})
    if d := {k: b.get(k, 0) for k in {**a, **b} if a.get(k, 0) != b.get(k, 0)}: v['minProperties'] = d
    if p.get('cultureConstraint') and p['cultureConstraint'] != base.get('cultureConstraint'): v['cultureConstraint'] = p['cultureConstraint']
    a, b = base.get('notes', []), p.get('notes', [])
    if d := [n for n in b if n not in a]: v['notes'] = d
    if d := [n for n in a if n not in b and re.search(r' AP(\)$|:)', n)]: v['removeNotes'] = d
    if base.get('talentBudget') and not p.get('talentBudget'): v['talentBudget'] = None
    for k in ('curseAP', 'combatBudget'):
        if base.get(k) != p.get(k): report.append(f'{label}: {k} {base.get(k)} -> {p.get(k)}')
    return v


def category(u): return next((c for r, c in CATEGORIES if re.search(r, u)), 'zauberer')


def profession(u, i, name, ap):
    if name == 'Shinxirpriester': p = {'apCost': ap, **SHINXIR, **parse_prerequisites(SHINXIR['prerequisites'], name), 'spells': [spell(n, v) for n, v in SHINXIR_SPELLS.items()]}
    else: p = read(u, i, name, ap)
    # brillante und legendäre Professionen setzen den Erfahrungsgrad voraus
    grade = re.search(r'\((brillant|legendär)\)$', name)
    if grade: p['erfahrungsgradId'] = grade[1]
    return {'id': slug(name), 'name': name, 'url': BASE + u, 'category': category(u), **p}


def fix(by_id):
    """Einzelne Fehler im bisherigen Stand, gefunden beim Vergleich aller Pakete mit den Tabellen im Wiki."""
    spec = lambda name: {'id': SPEC, 'level': 1, 'spec': name}
    def put(o, field, t):
        if t not in o.setdefault(field, []): o[field].append(t)
    put(by_id['bardin'], 'packageTraits', spec('Musizieren'))
    put(next(v for v in by_id['streuner']['variants'] if v['id'] == 'spieler-in'), 'addTraits', spec('Brett- & Glücksspiel'))
    gambler = next(v for v in by_id['streuner']['variants'] if v['id'] == 'spieler-in')  # `removeTraits` nähme auch die neue Spezialisierung weg
    gambler.pop('removeTraits', None); gambler['removeSpecs'] = ['Gassenwissen']
    next(v for v in by_id['bardin']['variants'] if v['id'].startswith('geschichtenerzaehler'))['removeSpecs'] = ['Musizieren']
    next(v for v in by_id['priesterin-der-vier-ojomyaa']['variants'] if v['id'] == 'gyldaru-verehrer-in')['talents']['Etikette'] = 8
    snake = by_id['schlangenhexe']['spells']  # den Zauber, nicht die gleichnamige Liturgie
    snake[:] = [spell('Schlangenruf (Zauber)', 6) if x['name'] == 'Schlangenruf' else x for x in snake]
    for name, value in {'Eidechsengestalt': 6, 'Eidechsenregeneration': 6, 'Friedvolle Aura': 5, 'Fruchtbarkeit': 5, 'Lebensschutz': 5, 'Objektsegen': 6}.items(): put(by_id['zsahh-priesterin'], 'spells', spell(name, value))
    for pid in ('rashduler-daemonologe', 'schwarzmagier-nach-shanada-von-ben-oni', 'schwarzmagierin-der-dunklen-halle-der-geister-zu-brabak'):
        for t in by_id[pid]['packageTraits']:
            if t['id'] == 'magisch:bindung-des-bannschwerts': t.update(option='Dolche', spec='Dolche')
    journey = by_id['wandergesellin']  # laut Wiki kommt die Spezialisierung zum Preis noch dazu
    if journey.pop('packageTraits', None): journey['notes'] = ['Fertigkeitsspezialisierung für ein Handwerkstalent: nicht im Preis, selbst wählen']
    for pid in ('rahjasutra-meister', 'saebeltaenzerin', 'saebeltaenzerin-2'):  # Liturgien, die im Regel-Wiki keine eigene Seite haben
        for v in by_id[pid]['variants']:
            if 'notes' not in v: continue
            for name, ap in {'Erregung kontrollieren 5': 12, 'Gespiegelte Gefühle 6': 7, 'Hand der Lust 5': 12}.items(): v['notes'] = [f'{n} ({ap} AP)' if n == name else n for n in v['notes']]
    for v in by_id['nekromantin-erfahren-kompetent-meisterlich']['variants']:
        if v.get('notes') == ['Zirkelmeister (Untote)']: del v['notes']  # steht inzwischen als SF im Paket
        for t in v.get('addTraits', []):
            if t['id'] == 'magisch:rudelerschaffung': t['id'] += '-untote'; t.pop('spec', None)
    by_id['efferdgeweihter']['packageTraits'] = [t for t in by_id['efferdgeweihter']['packageTraits'] if t['id'] != 'allgemein:analytiker']
    by_id['phexgeweihter']['talents'].update({'Verbergen': 5, 'Taschendiebstahl': 3})
    believer = next(v for v in by_id['buendlerin-des-wahren-glaubens']['variants'] if v['id'] == 'geweihte-buendlerin-des-wahren-glaubens')
    believer['notes'] = [re.sub(r'^weitere Liturgien im Wert von 20 AP$', 'Weitere Liturgien nach Wahl für 20 AP: nicht im Preis, selbst wählen', n) for n in believer['notes']]
    lyceum = by_id['lyceum-kurtisane']
    lyceum['packageTraits'] = [t for t in lyceum['packageTraits'] if t.get('spec') != 'Betören und Etikette']
    for name in ('Betören', 'Etikette'): put(lyceum, 'packageTraits', spec(name))
    for pid, trick in (('graumagierin-akademie-der-verformungen-zu-lowangen', 'Selbstarchivierung'), ('sharisad', 'Signatur')): put(next(c for c in by_id[pid]['spellChoices'] if c['value'] is None), 'options', spell(trick, None))
    # das Wiki führt nur noch Pakete ohne den Talentstil, eines davon mit Geländekunde
    herb = by_id['harodische-pflanzenkundlerin']
    herb['packageTraits'] = [t for t in herb['packageTraits'] if t['id'] not in ('allgemein:gelaendekunde', 'allgemein:weg-der-pflanzenkundlerin')]
    by_id['viehtreiber-2']['url'] = BASE + 'Pro_Weltlich/profane/seefahrerin.html'  # dort „Walfänger (Wolfsfrost)“
    for pid, options in TRAIT_CHOICES.items():
        o = by_id[pid]
        o['packageTraits'] = [t for t in o['packageTraits'] if t['id'] != options[0]['id']]
        o['traitChoice'] = options
    by_id['haremswaechter'].pop('minProperties', None)  # GE 13 oder KK 13, je nach Wahl
    adoru = by_id['adoru-magier-dorukha-goetterblut']  # Feuer ist das Grundpaket, Erz kostet mehr und wird eine Variante
    adoru['spellChoices'] = [c for c in adoru['spellChoices'] if c['value'] is None]
    for name, value in ADORU_FIRE.items():
        if not any(x['name'] == name for x in adoru['spells']): adoru['spells'].append(spell(name, value))
    for v in (v for v in adoru['variants'] if v['id'] != 'erz'): v['removeSpells'] = sorted({*v['removeSpells'], *ADORU_FIRE})
    adoru['apCost'] = 315
    for pid, views in COMBAT.items():
        base, u = by_id[pid], by_id[pid]['url'].replace(BASE, '')
        for i, o in zip(views, [base] + base.get('variants', [])):
            if i is None: continue
            p = package(view(fetch(u), i), pid)[0]
            d = p if o is base else delta(base, {**p, 'apCost': 0}, pid)
            for k in ('combatTechniques', 'combatChoices', 'combatBudget'):
                if k in d: o[k] = d[k]
                else: o.pop(k, None)
    for pid, variants in FROM_TEXT.items():
        base = by_id[pid]
        for v in variants:
            if any(x['id'] == slug(v['name']) for x in base.get('variants', [])): continue
            v = {'id': slug(v['name']), **v}
            if 'addTraits' in v: v['addTraits'] = [sf(t, 0) for t in v['addTraits']]
            if v.pop('full', False):  # Werte vollständig: was fehlt, entfällt
                v['talents'] = {**{t: 0 for t in base['talents'] if t not in v['talents']}, **{t: x for t, x in v['talents'].items() if base['talents'].get(t) != x}}
                v['removeSpells'] = [x['name'] for x in base['spells'] if 'value' in x and x['name'] not in v['spells']]
                v['combatTechniques'] = {**{t: 6 for t in base.get('combatTechniques', {}) if t not in v['combatTechniques']}, **v['combatTechniques']}
            base.setdefault('variants', []).append(v)


def main():
    pages = crawl()
    path, rec_path = os.path.join(OUT, 'professions.json'), os.path.join(OUT, 'traitRecommendations.json')
    professions = json.load(open(path, encoding='utf-8'))
    rec = json.load(open(rec_path if os.path.exists(rec_path) else os.path.join(DATA, 'traitRecommendations.json'), encoding='utf-8'))
    by_id = {p['id']: p for p in professions}
    by_url = {}
    for p in professions: by_url.setdefault(p['url'].replace(BASE, ''), []).append(p)
    fix(by_id)
    necro = rec['profession']['nekromantin-erfahren-kompetent-meisterlich']['recommended']
    necro[:] = [{'magisch:rudelerschaffung': 'magisch:rudelerschaffung-untote'}.get(i, i) for i in necro]
    added = []

    def add(u, i, name, ap):
        if slug(name) in by_id: return by_id[slug(name)]
        p = profession(u, i, name, ap)
        professions.append(p); by_id[p['id']] = p; added.append(f'{name} ({ap})')
        rec['profession'][p['id']] = recommendations(view(fetch(u), i))
        return p

    def variant(base, u, i, name, ap, **extra):
        if any(v['id'] == slug(name) for v in base.get('variants', [])): return
        v = {'id': slug(name), 'name': name, **delta(base, read(u, i, f"{base['name']} / {name}", ap), f"{base['id']} / {name}"), **extra}
        base.setdefault('variants', []).append(v); added.append(f"{base['id']} / {name} ({v['apCost']})")

    for u, (title, packs, _) in pages.items():
        if u in (DRAKONIA, HOMUNCULUS): continue
        old = by_url.get(u, [])
        if not old:
            graded = title.endswith(SUFFIX)
            base = add(u, 0, title.replace(SUFFIX, ''), packs[0][1])
            for i, (name, ap) in enumerate(packs[1:], 1): variant(base, u, i, GRADES[i] if graded else name, ap, **({'erfahrungsgradId': GRADES[i].lower()} if graded else {}))
            continue
        if title.endswith(SUFFIX) and old[0]['id'] == slug(title.replace(SUFFIX, '')): continue  # schon von hier
        if any(p['id'] in SKIP_IDS or p['id'] in FROM_TEXT for p in old): continue
        # vorhandene Pakete: Name der Varianten oder das Grundpaket
        known = [PACKS.get((p['id'], v['name']), v['name']) for p in old for v in p.get('variants', [])] + [PAGES.get(p['id'], (0, None))[1] or p['name'] for p in old]
        for i, (name, ap) in enumerate(packs):
            if name in ('', 'Grundpaket', 'Erfahren', *FIRST) or name in SKIP or any(n == name or words(n) == words(name) for n in known): continue
            if title in SEPARATE:
                if name in SEPARATE[title]: add(u, i, SEPARATE[title][name] or name, ap)
                else: report.append(f'{title} / {name}: ausgelassen')
            else: variant(old[0], u, i, name, ap)
    dr = by_id['graumagier-des-konzils-der-elemente-zu-drakonia-erzelementarist']
    for k, element in enumerate(['Erz', 'Eis', 'Feuer', 'Humus', 'Luft', 'Wasser']):  # je Element drei Ansichten
        for j, way in enumerate(['', ' (Pfad des Experimentalisten)', ' (Pfad des Feldforschers)']):
            name = f'{element}elementarist{way}'
            if name == 'Erzelementarist': continue
            v = next((v for v in dr['variants'] if v['id'] == slug(name)), None)
            price = DRAKONIA_AP[k] + (0, -14, 3)[j]
            if v and len(v) == 3: v.update(delta(dr, read(DRAKONIA, 3 * k + j, name, price), name))  # bisher ohne Inhalt
            else: variant(dr, DRAKONIA, 3 * k + j, name, price)
    for i, (name, *prices) in enumerate(HOMUNCULI):
        base = add(HOMUNCULUS, 3 * i, f'Homunculusalchimist ({name})', prices[0])
        for g in (1, 2): variant(base, HOMUNCULUS, 3 * i + g, GRADES[g], prices[g], erfahrungsgradId=GRADES[g].lower())
    for pid, prices in COMPUTED.items():
        for o in [{'id': None}, *by_id[pid].get('variants', [])]:
            if o['id'] in prices: (o if o['id'] else by_id[pid])['apCost'] = prices[o['id']]
    professions.sort(key=lambda p: p['name'].lower())
    with open(path, 'w', encoding='utf-8') as f: f.write('[\n' + ',\n'.join(json.dumps(p, ensure_ascii=False, separators=(',', ':')) for p in professions) + '\n]\n')
    with open(rec_path, 'w', encoding='utf-8') as f: f.write(json.dumps(rec, ensure_ascii=False, indent=1) + '\n')
    print(f'NEU {len(added)}', *added, 'BERICHT', *report, sep='\n', file=sys.stderr)


if __name__ == '__main__':
    main()

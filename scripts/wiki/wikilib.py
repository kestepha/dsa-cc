"""Gemeinsame Helfer für die Regel-Wiki-Skripte: Download mit Cache und Text aus den Seiten-Templates."""
import hashlib, html, os, re, time, urllib.parse, urllib.request

BASE = 'https://dsa.ulisses-regelwiki.de/'
ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
CACHE = os.path.join(ROOT, '.wiki-cache')
DATA = os.path.join(ROOT, 'src', 'data')
ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII', 'XIII']


def cache_file(path):
    return os.path.join(CACHE, hashlib.md5(path.encode()).hexdigest() + '.html')


def fetch(path):
    """Seite relativ zur Wiki-Basis holen; bereits geladene Seiten kommen aus .wiki-cache/ (zum Aktualisieren löschen)."""
    f = cache_file(path)
    if os.path.exists(f):
        return decode(open(f, 'rb').read())
    os.makedirs(CACHE, exist_ok=True)
    url = BASE + urllib.parse.quote(path, safe='/%.-_?=&+')  # nicht vorher dekodieren: '%26' im Namen würde sonst zum Trennzeichen
    for attempt in range(3):
        try:
            with urllib.request.urlopen(url, timeout=30) as r:
                data = r.read()
            open(f, 'wb').write(data)
            time.sleep(0.2)  # das Wiki nicht fluten
            return decode(data)
        except Exception as e:
            err = e
            time.sleep(1)
    raise RuntimeError(f'{path}: {err}')


def decode(data):
    try:
        return data.decode('utf-8')
    except UnicodeDecodeError:  # einzelne Seiten sind cp1252
        return data.decode('cp1252', 'replace')


def clean(s):
    return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', s)).replace('\xa0', ' ')).strip()


def main_html(page):
    m = re.search(r'<div id="main">(.*?)<footer', page, re.S)
    return m.group(1) if m else ''


def page_lines(page):
    """(Titel, Zeilen) einer Eintragsseite; versteht das alte Absatz- und das neue Spalten-Template."""
    hd = re.search(r'<div class="header">(.*?)</div>', page, re.S)
    if hd:  # <div class="spalte1">Label:</div><div>Wert</div>
        pairs = re.findall(r'<div class="spalte1">(.*?)</div>\s*<div>(.*?)</div>', page, re.S)
        return clean(hd.group(1)), [f'{clean(l).rstrip(":")}: {clean(v)}' for l, v in pairs]
    b = main_html(page)
    h = re.search(r'<h[12][^>]*>(.*?)</h[12]>', b, re.S)
    title = clean(h.group(1)) if h else ''
    if not title:  # manche Seiten haben keine Überschrift, nur <title>Name - DSA Regel-Wiki</title>
        t = re.search(r'<title>(.*?)\s*-\s*DSA Regel-Wiki', page)
        title = clean(t.group(1)) if t else ''
    b = re.sub(r'<(style|script)[^>]*>.*?</\1>', '', b, flags=re.S)
    b = re.sub(r'<br\s*/?>|</p>|</h\d>|</li>|</div>', '\n', b)
    s = html.unescape(re.sub(r'<[^>]+>', '', b)).replace('\xa0', ' ')
    return title, [re.sub(r'\s+', ' ', l).strip() for l in s.split('\n') if l.strip()]


def field(lines, label):
    """Wert von 'Label: Wert' (oder der Folgezeile, wenn der Wert leer ist)."""
    for i, l in enumerate(lines):
        if re.match(re.escape(label) + r'\s*:?', l) and (l[len(label):len(label) + 2].strip().startswith(':') or l == label):
            v = l.split(':', 1)[1].strip() if ':' in l else ''
            if not v and i + 1 < len(lines):
                v = lines[i + 1]
            return v
    return ''


def split_top(s, seps=',;'):
    """An Trennzeichen außerhalb von Klammern teilen."""
    out, depth, cur = [], 0, ''
    for ch in s:
        depth += ch in '(['
        depth -= ch in ')]'
        if ch in seps and depth == 0:
            out.append(cur)
            cur = ''
        else:
            cur += ch
    out.append(cur)
    return [x.strip() for x in out if x.strip()]


def ts_str(s):
    return "'" + s.replace('\\', '\\\\').replace("'", "\\'") + "'"


def slug(name):
    """Stabile ID aus einem deutschen Namen ('Hügelzwerge' -> 'huegelzwerge')."""
    s = name.lower().replace('ä', 'ae').replace('ö', 'oe').replace('ü', 'ue').replace('ß', 'ss')
    return re.sub(r'[^a-z0-9]+', '-', s).strip('-')


def profession_packs(page):
    """(Überschrift, [(Paketname, AP)], Inhalt) einer Professionsseite; ohne Pakete ist es eine Übersicht."""
    m = re.sub(r'<(style|script)[^>]*>.*?</\1>', '', main_html(page), flags=re.S)
    h = re.search(r'<h[12][^>]*>(.*?)</h[12]>', m, re.S)
    packs = []
    nav = re.search(r'<nav[^>]*aria-label="[^"]*"[^>]*>(.*?)</nav>', m, re.S)
    for a in re.findall(r'<a [^>]*>(.*?)</a>', nav[1], re.S) if nav else []:
        if k := re.search(r'^(.*?)\s*(\d+) AP$', clean(a)): packs.append((k[1], int(k[2])))
    if not packs and (k := re.search(r'(?:Professionspaket|AP-Wert ?:?) (\d[\d ]*) A', clean(m))): packs = [('', int(k[1].replace(' ', '')))]  # einmal steht dort '29 6'
    return clean(h[1]) if h else '', packs, m

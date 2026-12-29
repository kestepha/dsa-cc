# Regel-Wiki-Skripte

Erzeugen die Spieldaten in `src/data/` aus dem [DSA Regel-Wiki](https://dsa.ulisses-regelwiki.de/). Nur Python-Standardbibliothek (getestet mit Python 3.13).

| Skript | liest | schreibt |
|---|---|---|
| `gen_cultures.py` | Kulturseiten, Talentgruppen | `talents.ts`, `cultureDetails.ts`, `apCost` in `cultures.ts` |
| `crawl.py traits` | Kategorieseiten Vor-/Nachteile, Sonderfertigkeiten | `.wiki-cache/traits.json` (Index) |
| `crawl.py professions` | Professionsseiten | `.wiki-cache/professions.json` (Index) |
| `gen_traits.py` | beide Indizes, `cultureDetails.ts` | `traits.json`, `traitRecommendations.json` |
| `gen_trait_options.py` | `traits.json`, `talents.ts`, Seiten zu Giften, Krankheiten, Berufsgeheimnissen, Talenten | Auswahlen und AP einzelner Einträge in `traits.json` |
| `gen_reference.py` | Kampftechniken, Sprachen/Schriften, Zauber-/Liturgielisten und jede Zauber-/Liturgieseite (Probe, Faktor, Merkmal/Aspekt, Verbreitung, Anfang der Wirkung) | `combatTechniques.json`, `languages.json`, `spells.json` |
| `gen_professions.py` | Professions-Index, `traits.json`, Referenzdaten, `talents.ts`, `species.ts`, `cultures.ts` | `professions.json` |

## Alles neu erzeugen

```bash
cd scripts/wiki
python3 gen_cultures.py          # zuerst: gen_traits.py liest cultureDetails.ts
python3 crawl.py traits
python3 crawl.py professions
python3 gen_traits.py 2> bericht.txt
python3 gen_trait_options.py 2> bericht_auswahlen.txt   # immer nach gen_traits.py
python3 gen_reference.py
python3 gen_professions.py 2> bericht_professionen.txt
cd ../.. && npm test && npm run build
```

Mit einem Zielordner als Argument (`python3 gen_traits.py /tmp/neu`) wird `src/data/` nicht angefasst, z. B. um vorher zu vergleichen.

## Cache

Jede geladene Seite liegt in `.wiki-cache/` (nicht im Git). Ein zweiter Lauf geht nicht mehr ans Wiki. Um Änderungen im Wiki zu übernehmen, den Ordner löschen; ein voller Lauf lädt dann rund 2 500 Seiten (mit Pause zwischen den Abrufen, einige Minuten).

## Handarbeit in den Skripten

- `gen_cultures.py`, `CULTURE_PAGES`: Zuordnung Kultur-ID → Wiki-Seite. Neue Kulturen hier und in `cultures.ts` eintragen.
- Professions-IDs sind der Wiki-Titel als Slug (`slug()` in `wikilib.py`); `gen_traits.py` und `gen_professions.py` müssen dieselben IDs erzeugen.
- `gen_trait_options.py`, `ITEMS`: Berufsgeheimnisse ohne AP in der Wiki-Tabelle → Seite des Gegenstands; `MOVED`: Ersatz für leere Krankheitsseiten.
- `gen_professions.py`, `SUBGROUPS`: Zuordnung der Kategorien (Kämpfer, Ordensleute, Profane, Zauberer, Geweihte).
- Der Bericht auf stderr listet Einträge ohne auswertbare AP (im Tool von Hand eingetragen) und Empfehlungen, die keinem Eintrag zugeordnet werden konnten.

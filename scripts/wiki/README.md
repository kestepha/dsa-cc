# Regel-Wiki-Skripte

Erzeugen die Spieldaten in `src/data/` aus dem [DSA Regel-Wiki](https://dsa.ulisses-regelwiki.de/). Nur Python-Standardbibliothek (getestet mit Python 3.13).

| Skript | liest | schreibt |
|---|---|---|
| `gen_cultures.py` | Kulturseiten, Talentgruppen | `talents.ts`, `cultureDetails.ts`, `apCost` in `cultures.ts` |
| `gen_species.py` | Speziesseiten | `species.json` |
| `crawl.py traits` | Kategorieseiten Vor-/Nachteile, Sonderfertigkeiten | `.wiki-cache/traits.json` (Index) |
| `crawl.py professions` | Übersichten und Professionsseiten | `.wiki-cache/professions.json` (Seite → Titel, Pakete) |
| `gen_traits.py` | Index der Vor-/Nachteile und SF, `cultureDetails.ts`, bisherige `traits.json` und `traitRecommendations.json` | `traits.json`, `traitRecommendations.json` |
| `gen_trait_options.py` | `traits.json`, `talents.ts`, Seiten zu Giften, Krankheiten, Berufsgeheimnissen, Talenten | Auswahlen und AP einzelner Einträge in `traits.json` |
| `gen_reference.py` | Kampftechniken, Sprachen/Schriften, Zauber-/Liturgielisten und jede Zauber-/Liturgieseite (Probe, Faktor, Merkmal/Aspekt, Verbreitung, Anfang der Wirkung) | `combatTechniques.json`, `languages.json`, `spells.json` |
| `gen_professions.py` (liest mit `profession_page.py`) | `professions_index.json`, Professionsseiten, `traits.json`, Referenzdaten, `talents.ts`, `species.ts`, `cultures.ts` | `professions.json`; Empfehlungen neuer Professionen in `traitRecommendations.json` |

## Alles neu erzeugen

```bash
cd scripts/wiki
python3 gen_cultures.py          # zuerst: gen_traits.py liest cultureDetails.ts
python3 gen_species.py
python3 crawl.py traits
python3 crawl.py professions
python3 gen_traits.py 2> bericht.txt
python3 gen_trait_options.py 2> bericht_auswahlen.txt   # immer nach gen_traits.py
python3 gen_reference.py
python3 gen_professions.py 2> bericht_professionen.txt   # zuletzt
cd ../.. && npm test && npm run build
```

Mit einem Zielordner als Argument (`python3 gen_traits.py /tmp/neu`) wird `src/data/` nicht angefasst, z. B. um vorher zu vergleichen.

## Cache

Jede geladene Seite liegt in `.wiki-cache/` (nicht im Git). Ein zweiter Lauf geht nicht mehr ans Wiki. Um Änderungen im Wiki zu übernehmen, den Ordner löschen; ein voller Lauf lädt dann rund 2 500 Seiten (mit Pause zwischen den Abrufen, einige Minuten).

## Handarbeit in den Skripten

- `gen_cultures.py`, `CULTURE_PAGES`: Zuordnung Kultur-ID → Wiki-Seite. Neue Kulturen hier und in `cultures.ts` eintragen. Nur einzelne Kulturen neu lesen: `gen_cultures.py src/data zahori tocamuyac` (aus dem Projektordner); danach `gen_species.py` und `gen_traits.py` für übliche Kulturen und Empfehlungen. `NAME_LABELS`: Überschriften bei den Namen, die im Wiki nicht hervorgehoben sind.
- `gen_species.py`, `PAGES` und `TRAITS`: Spezies-ID → Wiki-Seite, automatischer Vor-/Nachteil → Eintrag in `traits.json`. Der Bericht nennt übliche Kulturen, die im Tool fehlen. Welche Spezies eine Kultur wählen darf (`speciesIds`), steht von Hand in `cultures.ts`.
- `professions_index.json`: welche Profession und Variante (feste ID, Name) aus welchem Paket welcher Seite kommt. IDs nie ändern, Speicherstände verweisen darauf.
  - `pack`: Name des Pakets auf der Seite oder Nummer der Ansicht, wenn die Seite mehrere Umschalter hat; fehlt er, ist es das erste.
  - `names`: Kurznamen auf der Seite → Name des Eintrags („Rezept: Homunculus“).
  - `fixes`: Korrekturen je Feld, wenn das Wiki sich widerspricht, nicht zu lesen ist oder der Preis nicht zur Paketliste passt. `wiki` ist, was die Seite sagte, `app`, was gilt (`null`: Feld entfällt).
  - `skip`: Pakete, die absichtlich fehlen.
- Der Bericht von `gen_professions.py` nennt unter „PRÜFEN“ Korrekturen, unter denen sich die Seite geändert hat, und unter „NICHT IM INDEX“ neue Pakete im Wiki. Beides leer heißt: nichts zu tun. Neue Pakete mit neuer ID (`slug()` des Titels) in den Index eintragen. Ob ein Paket kostet, was seine Teile kosten, prüft der Test „charges for every package what its parts cost“.
- `gen_professions.py`, `FREE`: freie Zauber-Budgets, die die App nicht kennt und die deshalb nicht im Preis stehen. `profession_page.py`, `SF_ALIASES`/`SPELL_ALIASES`: abweichende Schreibweisen.
- `gen_traits.py`, `COMBINED`: Sammelseiten mit mehreren Einträgen (Paktgeschenke, Homunculusfähigkeiten); deren IDs kommen über die URL aus der bisherigen `traits.json`, weil Namen mehrfach vorkommen. Die Empfehlungen je Profession werden übernommen, nicht neu gelesen. Meldet der Bericht „nicht mehr im Wiki“, die alte ID in `RENAMED_TRAITS` (`src/data/traits.ts`) eintragen, sonst lassen sich alte Speicherstände nicht laden.
- `gen_traits.py`, `UNLISTED`: Vor-/Nachteile, die auf keiner Kategorieseite stehen und die `crawl.py` deshalb nicht findet.
- `gen_traits.py`, `IN_ARTICLES`/`THESIS`: SF, die nur in einem Regelartikel stehen (Zauberbindung, Artefaktthese der Effizienz …). `gen_reference.py`, `UNLISTED`: Liturgien, die in der Liste fehlen.
- `gen_traits.py`, Voraussetzungen: `parse_condition` macht aus dem Text prüfbare `checks`; was es nicht versteht, steht im Bericht unter „Voraussetzungen nur als Text“. `FIXES`: Schreibfehler im Wiki, `PHRASES`: feste Wendungen wie „Angst vor Blut“.
- `gen_trait_options.py`, `HOMUNCULI`: Rezepte der übrigen Homunculusarten; `ITEMS`: Berufsgeheimnisse ohne AP in der Wiki-Tabelle → Seite des Gegenstands; `MOVED`: Ersatz für leere Krankheitsseiten.
- Der Bericht auf stderr listet Einträge ohne auswertbare AP (im Tool von Hand eingetragen) und Empfehlungen, die keinem Eintrag zugeordnet werden konnten.

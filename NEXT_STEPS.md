# Nächste Schritte

Offene Aufgaben und Vorschläge für die Heldenerschaffung. Neue Einträge bekommen ein Datum; erledigte Einträge werden mit Datum abgehakt.

## Offen

- [ ] **Elementarist: Element wählen und AP-Guthaben** — _2026-12-12_
  „(Element-)faxius“, „(Element-)leib“ und „(Element-)wand“ stehen nur als Text im Paket, ohne Probe, Faktor und Link, und lassen sich nicht steigern. Vorschlag: je eine Auswahl im Paket mit den passenden Zaubern (z. B. Ignifaxius, Frostleib, Steinwand) auf dem Paketwert. Klären, ob alle drei dasselbe Element haben müssen. Das Guthaben von 7 AP beim Paket „Erfahren“ (für Dschinnenruf und Elementarer Diener) ist nur ein Hinweis und wird nicht verrechnet.
- [ ] **Kopfbereich auf dem Handy** — _2026-12-12_
  Bei 375 px liegen „Speichern“, „Laden“ und „Neu“ rechts außerhalb des Bildschirms, dadurch scrollt die ganze Seite seitlich. Vorschlag: Knöpfe umbrechen oder nur Symbole zeigen.
- [ ] **Neue Einträge im Wiki übernehmen** — _2026-12-12_
  Das Wiki listet inzwischen 79 weitere Zeremonialgegenstand-Sonderfertigkeiten und eine zum Traditionsartefakt; einzelne Links und Voraussetzungen haben sich geändert. `gen_traits.py` neu laufen lassen und vergleichen (ein Eintrag, „Aura der Friedfertigkeit (Zsahh)“, fällt dabei weg und würde alte Speicherstände ungültig machen).
- [ ] **Professionspakete: Rest als Text** — _2026-10-18_
  Nicht automatisch ausgewertet und nur als „Zusätzlich laut Wiki“ angezeigt: Elfenlieder im SF-Feld, Talentauswahlen („eines der folgenden Talente …“), Geschlecht, Talent-Mindestwerte als Voraussetzung, einige Variantentexte („statt Hiebwaffen auch …“). Bericht: `python3 scripts/wiki/gen_professions.py /tmp/x 2> bericht.txt`.
- [ ] **Übliche Professionen der Kultur markieren** — _2026-10-18_
  Die Kulturdaten enthalten „Übliche Professionen“ (z. B. „alle außer Gladiator“); in der Professionsliste noch nicht als „üblich“ hervorgehoben.
- [ ] **Eigenschaften nach Professionswechsel** — _2026-10-18_
  Angehobene Mindestwerte bleiben beim Wechsel der Profession als gekaufte Punkte stehen (kosten weiter AP); ggf. anbieten, sie zurückzusetzen.
- [ ] **Bedeutung der Basiswerte eintragen** — _2026-10-18_
  Tooltip-Texte in `src/data/derivedValues.ts` (Feld `info`) füllen; bis dahin steht dort „Beschreibung folgt.“
- [ ] **Vor-/Nachteile in die übrigen Basiswerte einrechnen** — _2026-12-13_
  AE und KE berücksichtigen Hohe/Niedrige Astral- und Karmalkraft; bei den übrigen Basiswerten fehlen die Modifikatoren noch (z. B. Hohe/Niedrige Lebenskraft ±1 LE je Stufe, Glück/Pech ±1 SchiP).
- [ ] **Automatische Vorteile der Spezies in die Liste aufnehmen** — _2026-10-18_
  Z. B. Elf: Zauberer. Sie sind in den Spezies-AP enthalten, werden aber noch nicht als gewählt geführt (wichtig für Voraussetzungen).
- [ ] **Freitext-Voraussetzungen** — _2026-10-18_
  Geprüft werden Eigenschaftsminima, benötigte und ausgeschlossene Vor-/Nachteile/SF. Talentwerte („Tierkunde 10“), „oder“-Bedingungen und Spezifikationen („für diese Fertigkeit“) stehen nur als Wiki-Text da.
- [ ] **17 Einträge ohne auswertbare AP** — _2026-10-18_
  Z. B. Persönlichkeitsschwäche, Schlechte Eigenschaft: AP werden von Hand eingetragen.
- [ ] **Stammesgoblins vervollständigen** — _2026-10-15_
  Die Wiki-Seite ist leer, daher fehlen Details und Kulturpaket (noch Platzhalter 25 AP). Quelle suchen.
- [ ] **Goblin-Kulturen „Bornland (Goblin)“ und „Nordaventurien (Goblin)“ prüfen** — _2026-10-15_
  Nicht im Regel-Wiki gelistet. Klären, ob sie bleiben, und ggf. Werte/Quelle ergänzen.
- [ ] **Tocamuyac und Brobim ergänzen** — _2026-10-15_
  Im Wiki gelistet, aber die Seiten sind leer. Aufnehmen, sobald Werte verfügbar sind.
- [ ] **Spezies-Zuordnung neuer Kulturen prüfen** — _2026-10-15_
  Das Wiki nennt keine Spezies; angenommen wurden Mensch für menschliche und Elf/Halbelf für elfische Kulturen.
- [ ] **Kulturbeschreibungen** — _2026-10-15_
  Die Kurzbeschreibungen der neuen Kulturen sind selbst formuliert (das Wiki hat keinen Fließtext).
- [ ] **Tastaturbedienung für Spezies-Karten** — _2026-10-15_
  Die Spezies-Karten sind nur per Maus wählbar; Erfahrungsgrad, Kultur und Profession sind per Tastatur bedienbar.
- [ ] **Speziesdaten mit dem Wiki abgleichen** — _2026-10-15_
  Vorschlag: AP-Kosten und Werte wie bei Kulturen und Professionen per Skript aus dem Regel-Wiki erzeugen.
- [ ] **Ansicht im Browser prüfen** — _2026-10-15_
  Headless-Chromium lädt auf dem Pi keine localhost-Seiten; die Layouts sind nur per Server-Rendering geprüft.
- [ ] **Bundle-Größe** — _2026-10-18_
  Die Wiki-Daten machen das JS-Bundle 1,77 MB groß (240 KB gzip); ggf. per dynamischem Import nachladen.

## Erledigt

- [x] Alle offenen Sonderfälle der Zauber und Liturgien geklärt, Details in [`ZAUBER_OFFENE_PUNKTE.md`](ZAUBER_OFFENE_PUNKTE.md) — _2026-12-13_
- [x] Keine doppelten Kosten mehr für selbst Gewähltes, das die Profession mitbringt: es ruht, solange sie gewählt ist, und gilt danach wieder; eine höhere Stufe kostet nur den Unterschied — _2026-12-13_
- [x] Rhodensteinerin mit Tradition (Rondrakirche) — _2026-12-13_
- [x] Fehlende Zauberstile ergänzt: Rashduler Dämonologe (Scholar der Rashduler Dämonologen), Schwarzmagierin zu Brabak (Scholar der Dunklen Halle der Geister zu Brabak), Gildenlose Magierin nach Halib abu’l Ketab (Scholar des Halib abu’l Ketab) und Belhankaner Magierin (Scholar der Akademie der Geistreisen zu Belhanka) — _2026-12-13_
- [x] „Bindung (Dämonen)“ bei fünf Professionen berichtigt: Adoru-Magier (Bindung des Stabes für das Adoru-Zepter), Rashduler Dämonologe, Schwarzmagier nach Shanada und Schwarzmagierin zu Brabak (Bindung des Bannschwerts, Schwerter), Weißmagier zu Methumis (Bindung des Stabes, dazu der fehlende Zauberstil) — _2026-12-13_
- [x] Bibliothek der Zauber und Liturgien sortierbar nach Name, Faktor und Merkmal/Gottheit, mit Kurztext der Wirkung — _2026-12-13_
- [x] AE und KE in den Basiswerten: 20 + Leiteigenschaft der Tradition (bei Animisten, Darna, Zauberalchimisten, Zauberbarden und Zaubertänzern nur die Hälfte, ohne Leiteigenschaft nichts) ± Hohe/Niedrige Astral- bzw. Karmalkraft. „Energien zukaufen“ gestrichen: laut Wiki erst nach Spielbeginn möglich — _2026-12-13_
- [x] Merkmals- und Aspektkenntnis: Auswahl von Merkmal/Aspekt, Voraussetzungen, 10/20/40 bzw. 15/25/45 AP, hebt die Grenze 14 auf — _2026-12-12_
- [x] Elementarist, Feenritter, Geisterbeschwörer und Nekromantin: das Paket (erfahren/kompetent/meisterlich) richtet sich automatisch nach dem Erfahrungsgrad — _2026-12-12_
- [x] Bannzeichnungskunde: bis zu 3 Bannzeichen für Druiden, Elfen, Gildenmagier und Hexen; Geisterbeschwörer mit beiden Ritualen — _2026-12-12_
- [x] Animistenkräfte „Mächtiger Patronruf“ und „Tierverwandlung“ mit Tierauswahl (Faktor und AsP je Tier), Voraussetzungen und einem primären Tierpatron — _2026-12-12_
- [x] Hexenflüche, Herrschafts-, Geoden- und Goblinrituale und Bannzeichen lernbar; Flüche-Budget der Hexen verrechnet; Animisten, Barden und Tänzer lernen nur Handlungen ihres Stammes bzw. ihrer Musiktradition; Paketmelodien der Sangara und Herrschaftsritual des Hüters der Kraft ergänzt — _2026-12-12_
- [x] Zauberbuch passt auf das Handy (Art, Probe, SF und AP unter dem Namen); Rückfrage vor „Auf Paket zurücksetzen“, wenn Gekauftes verloren ginge — _2026-12-12_
- [x] Lernregeln je Tradition: Geweihte nur allgemeine und eigene Liturgien, Animisten u. a. höchstens 3 Zauber, Barden und Tänzer keine Zauber, Schelme nur mit Imitationszauberei, Qabalyamagier lernen wie Gildenmagier; Verstöße rot markiert; Hinweis bei fehlender Tradition; Segnungen für Gravesh berichtigt — _2026-12-12_
- [x] Segnungen (1 AP, nach Verbreitung, Pflicht für Zwölfgöttergeweihte) und 151 magische Handlungen (Zaubertänze, Melodien, Animistenkräfte, Schelmenstreiche …) mit Probe und Faktor; abgeschnittene Voraussetzungen bei fünf Professionen ergänzt; „Windhose“ und „Schlangenruf“ als Zauber lernbar — _2026-12-12_
- [x] Professionsdaten für Magie korrigiert: richtige Tradition und AP bei 21 Professionen (z. B. Hexen, Elfen, Druiden), Zaubernamen wie im Wiki, mehrzeilige Zauberlisten und verlorene Paketzauber vollständig, „A oder B“ als Auswahl; Bericht bei abweichenden Traditionskosten — _2026-12-12_
- [x] Liste heißt „Mein Zauberbuch“ (Zauberer), „Mein Vademecum“ (Geweihte) oder „Mein Zauberbuch & Vademecum“ (beide) — _2026-12-12_
- [x] Paketzauber und -liturgien unter den Paketwert senken oder entfernen, mit AP-Gutschrift (Wiki Schritt 6b); ↺ holt sie zurück; die Zwölf Segnungen sind Pflicht — _2026-12-12_
- [x] Schritt 8 heißt je nach Vorteil „Zauber & Rituale“, „Liturgien & Zeremonien“ oder „Magie & Götterwirken“ (beide); gleicher Name in Überschrift, Zähler und AP-Bilanz — _2026-12-12_
- [x] Zauberbuch: gelernte Zauber mit ✕ entfernen, gesteigerte Paketzauber mit ↺ auf den Paketwert, Knopf „Auf Paket zurücksetzen“ für alle — _2026-12-08_
- [x] Zauber & Liturgien lernen und steigern: Zauberbuch mit Paket und Zukäufen, Bibliothek mit Suche, Art-, Merkmal-/Gottheits- und Traditionsfilter; Aktivierung 1× Faktor, Kostentabelle, Zaubertricks 1 AP, Höchstwert EG bzw. 14, Anzahl und Fremdzauber nach Erfahrungsgrad; `spells.json` mit Probe, Faktor, Merkmal/Aspekt, Verbreitung — _2026-12-08_
- [x] Kampftechniken mit AP steigern: Kostentabelle ab Start 6 bzw. Paketwert, Grenze `maxCombatTechnique`, in der AP-Bilanz — _2026-12-08_
- [x] Talente mit AP steigern: Kosten nach Steigerungsfaktor über dem Paketwert, Grenze `maxSkill`, in der AP-Bilanz — _2026-12-03_
- [x] Schritt „Zauber & Liturgien“ nur mit Vorteil Zauberer oder Geweihter sichtbar — _2026-12-03_
- [x] Kampftechniken in Nahkampf (AT/PA) und Fernkampf (FK) getrennt — _2026-12-03_
- [x] AP-Bilanz ausgeblendet und per AP-Knopf im Kopfbereich aufklappbar; Name und Basiswerte links neben den Schritten, Basiswerte auf kleinen Bildschirmen aufklappbar; Talente-Leiste entfernt — _2026-12-03_
- [x] Eigenschaftswerte als Leiste im Kopfbereich in jedem Schritt sichtbar; Eigenschaftskosten in der AP-Bilanz einklappbar — _2026-12-02_
- [x] Alle 295 Wiki-Professionen mit 184 Varianten: Paket (Talente, Kampftechniken, SF, Zauber/Liturgien, Sprachen-Budget) beim Wählen eingerechnet, Mindestwerte angehoben und gesperrt, Voraussetzungen als gesperrte Vor-/Nachteile/SF mit eigenen AP, Paket-SF kostenlos, Empfehlungen für alle Professionen — _2026-10-18_
- [x] Neue Tabs Kampftechniken (AT/FK/PA), Zauber & Liturgien, Sprachen & Schriften (Muttersprache frei, Paket-Budget) mit Auswahlen aus dem Professionspaket — _2026-10-18_
- [x] Wiki-Crawler und Generatoren unter `scripts/wiki/` (Kulturen, Talente, Vor-/Nachteile, SF, Empfehlungen; erzeugen die aktuellen Daten bytegleich) — _2026-10-18_
- [x] Schritte „Vor- & Nachteile“ und „Sonderfertigkeiten“ (allgemein, Kampf, magisch, klerikal) mit allen Wiki-Einträgen, Kosten, prüfbaren Voraussetzungen, 80-AP-Grenzen, Empfehlungen nach Kultur/Profession und Wiki-Links — _2026-10-18_
- [x] Basiswerte LE, SK, ZK, AW, INI, GS, WS, SchiP in der Seitenleiste mit Tooltip-Platzhalter — _2026-10-18_
- [x] Erfahrungsgrad als Karten wie Spezies/Kultur — _2026-10-15_
- [x] Kartenraster: Umbrüche, max. zwei Spezies pro Zeile — _2026-10-15_
- [x] Kultur-Dropdown mit Vorschau beim Überfahren — _2026-10-15_
- [x] Alle Wiki-Kulturen mit vollständigen Werten, Link und echten Kulturpaket-AP — _2026-10-15_
- [x] Talente-Schritt und einklappbare Talente-Leiste, Kulturpaket eingerechnet — _2026-10-15_

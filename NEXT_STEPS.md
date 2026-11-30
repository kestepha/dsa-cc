# Nächste Schritte

Offene Aufgaben und Vorschläge für die Heldenerschaffung. Neue Einträge bekommen ein Datum; erledigte Einträge werden mit Datum abgehakt.

## Offen

- [ ] **Talente mit AP steigern** — _2026-10-15_
  Fertigkeitswerte über Kultur- und Professionspaket hinaus kaufen: Kosten nach Steigerungsfaktor A–D, Obergrenze `maxSkill` des Erfahrungsgrads, in die AP-Bilanz aufnehmen.
  _2026-10-18:_ Formel aus Blanco.pdf (`TalentKosten`): Faktor A=1…D=4; FW ≤ 11 kostet FW × Faktor, darüber (11 + (FW−11)(FW−10)/2) × Faktor.
- [ ] **Kampftechniken mit AP steigern** — _2026-10-18_
  Der Tab zeigt Start 6, Paketwerte, AT/FK/PA. Zukauf fehlt: Kosten ab 7: (KtW−6) × Faktor, über 11: (5 + (KtW−11)(KtW−10)/2) × Faktor (Blanco.pdf); Obergrenze `maxCombatTechnique`.
- [ ] **Zauber und Liturgien zukaufen** — _2026-10-18_
  Der Tab zeigt nur das Professionspaket. Für Zukäufe fehlen je Zauber Steigerungsfaktor und Probe (787 Namen mit Wiki-Link sind in `spells.json`). Kosten nach Blanco.pdf (`ZauberLiturgieKosten`): FW ≤ 11: (FW+1) × Faktor, darüber (12 + (FW−11)(FW−10)/2) × Faktor; Obergrenze Zauberzahl des Erfahrungsgrads.
- [ ] **Professionspakete: Rest als Text** — _2026-10-18_
  Nicht automatisch ausgewertet und nur als „Zusätzlich laut Wiki“ angezeigt: Flüche-Budgets der Hexen, Elfenlieder im SF-Feld, Talentauswahlen („eines der folgenden Talente …“), Geschlecht, Talent-Mindestwerte als Voraussetzung, einige Variantentexte („statt Hiebwaffen auch …“). Bericht: `python3 scripts/wiki/gen_professions.py /tmp/x 2> bericht.txt`.
- [ ] **Übliche Professionen der Kultur markieren** — _2026-10-18_
  Die Kulturdaten enthalten „Übliche Professionen“ (z. B. „alle außer Gladiator“); in der Professionsliste noch nicht als „üblich“ hervorgehoben.
- [ ] **Eigenschaften nach Professionswechsel** — _2026-10-18_
  Angehobene Mindestwerte bleiben beim Wechsel der Profession als gekaufte Punkte stehen (kosten weiter AP); ggf. anbieten, sie zurückzusetzen.
- [ ] **Bedeutung der Basiswerte eintragen** — _2026-10-18_
  Tooltip-Texte in `src/data/derivedValues.ts` (Feld `info`) füllen; bis dahin steht dort „Beschreibung folgt.“
- [ ] **AE/KE und Modifikatoren der Basiswerte** — _2026-10-18_
  Vorteil Zauberer/Geweihter und Tradition werden jetzt über die Profession eingetragen; `getDerivedValues` rechnet AE/KE (20 + Leiteigenschaft) und Vor-/Nachteil-Modifikatoren (z. B. Hohe Lebenskraft ±1 LE je Stufe, Glück/Pech ±1 SchiP) aber noch nicht ein.
- [ ] **Energien zukaufen (LE/AE/KE)** — _2026-10-18_
  Vorschlag nach Blanco.pdf (`EnergieKosten`): n Punkte kosten n × 4, über 11: 44 + (n−11)(n−10) × 2.
- [ ] **Automatische Vorteile der Spezies in die Liste aufnehmen** — _2026-10-18_
  Z. B. Elf: Zauberer. Sie sind in den Spezies-AP enthalten, werden aber noch nicht als gewählt geführt (wichtig für Voraussetzungen).
- [ ] **Freitext-Voraussetzungen** — _2026-10-18_
  Geprüft werden Eigenschaftsminima, benötigte und ausgeschlossene Vor-/Nachteile/SF. Talentwerte („Tierkunde 10“), „oder“-Bedingungen und Spezifikationen („für diese Fertigkeit“) stehen nur als Wiki-Text da.
- [ ] **18 Einträge ohne auswertbare AP** — _2026-10-18_
  Z. B. Persönlichkeitsschwäche, Schlechte Eigenschaft, Merkmalskenntnis: AP werden von Hand eingetragen.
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

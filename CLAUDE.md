# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A single-page character creator ("Heldenerschaffung") for **Das Schwarze Auge (DSA)**, the German pen-and-paper RPG. Built with Vite, React 18, TypeScript, TailwindCSS, and Zustand. All UI text, data, and domain terminology (property names, step labels, etc.) are in German — match that when adding features.

## Commands

```bash
npm install       # install dependencies
npm run dev       # start dev server with HMR at http://localhost:5173
npm run build     # type-check (tsc -b) then production build via Vite
npm run preview   # preview the production build locally
npm test          # run the vitest suite once (src/utils/apCalculator.test.ts)
```

Keep `NEXT_STEPS.md` current: add new next steps and proposals with a date, move finished ones to "Erledigt" with the date.

There is no lint script. Run `npm test` and `npm run build` (TypeScript compiler in `--build` mode followed by Vite build) after making changes.

Run npm inside WSL (Ubuntu), not Windows: `node_modules` holds Linux binaries, so don't run `npm install` from Windows. `package-lock.json` must list the native Rollup/esbuild packages for all platforms, not just the one it was created on. The wiki scripts need Python 3 (stdlib only).

The store is not persisted: a page reload loses the character; JSON export/import is the only save. Deferred work is marked with `// shortcut:` comments in the code.

## Architecture

The app is a single Zustand store (`src/store/characterStore.ts`) driving an 11-step wizard rendered by `App.tsx`. Each step is a standalone component in `src/components/` that reads/writes the store directly (no prop drilling): `ErfahrungsgradSelector` → `SpeciesSelector` → `CultureSelector` → `ProfessionSelector` → `PropertyEditor` → `TalentList` → `CombatTechniques` → `Spells` (named by `getSpellsTitle` after the hero's Vorteil: Zauberer, Geweihter or both; hidden if it returns an empty string) → `Languages` → `VorNachteile` → `Sonderfertigkeiten` (the last two built from `TraitSection`), (`ProfessionSelector` uses `ProfessionDetails` for the package view and `ProfessionChoice` for package picks), plus the hero name input in `App.tsx` (top of the left sidebar), `PropertyBar` (the eight values, display only) and `APCostSummary` (hidden until opened with the AP button) in the sticky header, `DerivedValues` (Basiswerte from `getDerivedValues`, tooltip texts in `src/data/derivedValues.ts`) as a left sidebar (toggleable below `lg`).

**Data flow for rule logic:** static game data lives in `src/data/*.ts` (`erfahrungsgrade.ts`, `species.ts`, `cultures.ts`, `professions.ts`, `talents.ts`, `cultureDetails.ts`, `derivedValues.ts`, `traits.ts` wrapping the generated `traits.json`/`traitRecommendations.json`, `professions.ts` wrapping `professions.json`, `reference.ts` wrapping `combatTechniques.json`/`languages.json`/`spells.json`) as plain typed arrays — this is the place to add/edit game content. All derived calculations (AP costs, property sums, min/max checks) live in `src/utils/apCalculator.ts` and are pure functions that take IDs/values and look up the data arrays themselves; the store never computes these inline, it just calls into `apCalculator`. Types for both the data shapes and the live character state are centralized in `src/types/character.ts`.

**Key domain mechanics to preserve when touching this code:**
- Properties (MU, KL, IN, CH, FF, GE, KO, KK) start at a base value of 8. AP cost to raise a property is non-linear: 15 AP/point up to 14, then increasing cost per point above 14 (see `getPropertyCostFromBase`). Only bought points cost AP: species mods are free, so `getPropertyCost(value, speciesBaseValue)` prices the value without the species modifier.
- Species apply `propertyMods` to the base properties, including `CHOICE` mods where the player picks which property receives a modifier (tracked via `speciesChoice.propertyChoices`, keyed by a deterministic `${speciesId}_${pos|neg}_${sortedChoices}` string built only by `getChoiceKey` in `apCalculator.ts`). Changing a species choice moves the mod but keeps the bought points.
- `Erfahrungsgrad` (experience level) caps total AP, max single property value (shifted by the species mod via `getPropertyMax`: Mensch with KK +1 at Erfahren may reach KK 15), and max property sum — enforced, together with the remaining AP, in `canIncreaseProperty`, which both the store and the + button use. Re-selecting the current Erfahrungsgrad/species/culture is a no-op; a real Erfahrungsgrad change keeps properties unless they break the new caps.
- Professions (295 wiki entries with variants) carry their whole package. Everything the profession contributes is derived, never stored: `getProfessionPackage(character)` merges profession, variant (`professionVariant`) and package choices (`professionChoices`, keys `kt:<i>`/`spell:<i>`) into AP, talents, combat techniques, spells, language budget and traits. Four professions have a package per Erfahrungsgrad (variants with `erfahrungsgradId`): `getGradeVariant` picks it automatically, `professionVariant` is ignored there. Required Vor-/Nachteile/SF (`requiredTraits`) cost AP, package SF are `free`; `getAllTraits` = profession traits + `character.traits` (own picks the profession already brings stay stored but are ignored, a higher level costs only the difference: `getOwnTrait`) and is what costs and prerequisite checks use. `setProfession` raises properties to `minProperties`, `canDecreaseProperty` keeps them there. Talents add culture + profession package; combat techniques start at 6 or the package value, plus bought points (`character.combatTechniques`, priced like talents with `getStepCost`, capped by `maxCombatTechnique`; the wiki's in-play limit, lead property + 2, is not applied) (`getCombatTechniqueValues`, AT/FK/PA per wiki step 9); spells: package spells are free, learned ones are stored in `character.spells` (name → FW; `getSpellEntries`, `canLearnSpell`, `canRaiseSpell`; package spells lowered or removed (-1) are stored in `character.spellCuts` and refund their AP, cleared when the profession changes; `resetSpell`/`resetSpells` go back to the package): activation 1× factor, then the cost table, Zaubertricks and Segnungen 1 AP without FW and not counted; `Segnung` and `Magische Handlung` (dances, melodies, Animistenkräfte …) need the matching tradition (and tribe, music tradition or Geoden school, derived from culture/profession in `SCHOOLS`) and can't be learned as foreign; Animistenkräfte that vary by animal are one entry per animal (`animal`, `asp`), shown as one card with a dropdown, and limited to one Tierpatron and their prerequisite (`needs` at FW 10) by `getPowerProblem`; the SF Bannzeichnungskunde opens up to 3 Bannzeichen to four traditions (`isLearnableAction`); some Hexen professions carry a budget for Flüche (`curseAP`, `getCurseAP`); FW cap `getSpellMax(character, spell)` = min(`maxSkill`, 14), or `maxSkill` once Merkmals-/Aspektkenntnis is chosen for the spell's Merkmal/Aspekt (stored in the trait's `spec`, choices and prerequisites from `getKnowledgeThemes`, `ranked` costs rise with each pick; pass the list to `getTraitCost`), count and foreign spells (`isOwnSpell`: Verbreitung vs. the hero's tradition SF) capped by `maxSpells`/`maxForeignSpells`; liturgies of other churches can't be learned; per-tradition learning rules are in `TRADITION_RULES`, checked by `getSpellProblem` (already learned spells that break one stay and are marked, package spells never); languages cost 2 AP/level, scripts 2–8 AP, mother tongue (culture `Sprache`) free, profession budget first (`getLanguageAP`).
- Culture and Profession selectors filter available options by `speciesIds`/`speciesConstraint`/`cultureConstraint` (`canSelectProfession`) on the data entries — changing species resets culture/profession selection in the store (`setSpecies`), and changing culture resets the profession (`setCultura`).
- Culture `apCost` is the Kulturpaket AP from the wiki. `cultureDetails.ts` (wiki link, complete values, `packageTalents`) was scraped from the wiki; only bought talent points are stored (`character.talents`): `getTalentValues(character)` = Kultur- plus Professionspaket plus bought points for each of the 59 talents. Bought points are priced step by step above the package (`getTalentAP`, factor A–D) and capped by `getTalentMax` (`maxSkill` of the Erfahrungsgrad; the wiki's in-play limit, highest Probe property + 2, is deliberately not applied at creation); points above the cap are ignored and cost nothing.
- Vorteile, Nachteile and Sonderfertigkeiten (2078 wiki entries in `traits.json`, kinds `vorteil`/`nachteil`/`allgemein`/`kampf`/`magisch`/`karmal`) are stored as `character.traits` (`{ id, level, option?, spec?, ap? }`). `getTraitCost` prices them (Nachteile count as a refund), `canAddTrait` blocks duplicates, unmet parsed prerequisites (`checks`) and the 80-AP caps; `getTraitRecommendation` reads culture/profession recommendations.
- Character import/export (in `App.tsx`) round-trips the `Character` shape as JSON; imports are checked by `isValidCharacter` (known ids incl. trait ids/levels, `traits` may be missing in older files, every property an integer between its species base and the Erfahrungsgrad maximum).

**Styling:** Tailwind utility classes plus a themed component layer defined in `src/index.css` (`@layer components`): `dark-panel`, `parchment-panel`, `fantasy-btn`/`fantasy-btn-outline`/`fantasy-btn-danger`, `selection-card`/`selection-card-active`, `property-btn-increase`/`-decrease`, `ap-badge*`, `section-title`/`subsection-title`. Prefer reusing these over writing new ad-hoc utility chains — they encode the fantasy/parchment visual theme (colors `parchment`, `abyss`, `gold`, `blood`, `forest` defined in `tailwind.config.js`).

## Rule reference

The implemented rules follow the official DSA rules wiki:
- https://dsa.ulisses-regelwiki.de/Heldenerschaffung.html
- https://dsa.ulisses-regelwiki.de/Erfahrung.html

When adding or changing game mechanics, check these as the source of truth rather than guessing at DSA rules.

The generated data files (`talents.ts`, `cultureDetails.ts`, culture `apCost`, `traits.json`, `traitRecommendations.json`, `professions.json`, `combatTechniques.json`, `languages.json`, `spells.json`) come from the Python scripts in `scripts/wiki/` (see its README; pages are cached in `.wiki-cache/`). Regenerate them with the scripts instead of editing by hand.

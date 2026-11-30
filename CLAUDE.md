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

## Architecture

The app is a single Zustand store (`src/store/characterStore.ts`) driving an 11-step wizard rendered by `App.tsx`. Each step is a standalone component in `src/components/` that reads/writes the store directly (no prop drilling): `ErfahrungsgradSelector` → `SpeciesSelector` → `CultureSelector` → `ProfessionSelector` → `PropertyEditor` → `TalentList` → `CombatTechniques` → `Spells` → `Languages` → `VorNachteile` → `Sonderfertigkeiten` (the last two built from `TraitSection`), plus `APCostSummary`, `DerivedValues` (Basiswerte from `getDerivedValues`, tooltip texts in `src/data/derivedValues.ts`) and a collapsible talent panel (`TalentGroups compact`) as a persistent sidebar.

**Data flow for rule logic:** static game data lives in `src/data/*.ts` (`erfahrungsgrade.ts`, `species.ts`, `cultures.ts`, `professions.ts`, `talents.ts`, `cultureDetails.ts`, `derivedValues.ts`, `traits.ts` wrapping the generated `traits.json`/`traitRecommendations.json`, `professions.ts` wrapping `professions.json`, `reference.ts` wrapping `combatTechniques.json`/`languages.json`/`spells.json`) as plain typed arrays — this is the place to add/edit game content. All derived calculations (AP costs, property sums, min/max checks) live in `src/utils/apCalculator.ts` and are pure functions that take IDs/values and look up the data arrays themselves; the store never computes these inline, it just calls into `apCalculator`. Types for both the data shapes and the live character state are centralized in `src/types/character.ts`.

**Key domain mechanics to preserve when touching this code:**
- Properties (MU, KL, IN, CH, FF, GE, KO, KK) start at a base value of 8. AP cost to raise a property is non-linear: 15 AP/point up to 14, then increasing cost per point above 14 (see `getPropertyCostFromBase`). Only bought points cost AP: species mods are free, so `getPropertyCost(value, speciesBaseValue)` prices the value without the species modifier.
- Species apply `propertyMods` to the base properties, including `CHOICE` mods where the player picks which property receives a modifier (tracked via `speciesChoice.propertyChoices`, keyed by a deterministic `${speciesId}_${pos|neg}_${sortedChoices}` string built only by `getChoiceKey` in `apCalculator.ts`). Changing a species choice moves the mod but keeps the bought points.
- `Erfahrungsgrad` (experience level) caps total AP, max single property value (shifted by the species mod via `getPropertyMax`: Mensch with KK +1 at Erfahren may reach KK 15), and max property sum — enforced, together with the remaining AP, in `canIncreaseProperty`, which both the store and the + button use. Re-selecting the current Erfahrungsgrad/species/culture is a no-op; a real Erfahrungsgrad change keeps properties unless they break the new caps.
- Professions (295 wiki entries with variants) carry their whole package. Everything the profession contributes is derived, never stored: `getProfessionPackage(character)` merges profession, variant (`professionVariant`) and package choices (`professionChoices`, keys `kt:<i>`/`spell:<i>`) into AP, talents, combat techniques, spells, language budget and traits. Required Vor-/Nachteile/SF (`requiredTraits`) cost AP, package SF are `free`; `getAllTraits` = profession traits + `character.traits` and is what costs and prerequisite checks use. `setProfession` raises properties to `minProperties`, `canDecreaseProperty` keeps them there. Talents add culture + profession package; combat techniques start at 6 (`getCombatTechniqueValues`, AT/FK/PA per wiki step 9); languages cost 2 AP/level, scripts 2–8 AP, mother tongue (culture `Sprache`) free, profession budget first (`getLanguageAP`).
- Culture and Profession selectors filter available options by `speciesIds`/`speciesConstraint`/`cultureConstraint` (`canSelectProfession`) on the data entries — changing species resets culture/profession selection in the store (`setSpecies`), and changing culture resets the profession (`setCultura`).
- Culture `apCost` is the Kulturpaket AP from the wiki. `cultureDetails.ts` (wiki link, complete values, `packageTalents`) was scraped from the wiki; talents are derived, not stored: `getTalentValues(cultureId)` = 0 for each of the 59 talents plus the Kulturpaket.
- Vorteile, Nachteile and Sonderfertigkeiten (2078 wiki entries in `traits.json`, kinds `vorteil`/`nachteil`/`allgemein`/`kampf`/`magisch`/`karmal`) are stored as `character.traits` (`{ id, level, option?, spec?, ap? }`). `getTraitCost` prices them (Nachteile count as a refund), `canAddTrait` blocks duplicates, unmet parsed prerequisites (`checks`) and the 80-AP caps; `getTraitRecommendation` reads culture/profession recommendations.
- Character import/export (in `App.tsx`) round-trips the `Character` shape as JSON; imports are checked by `isValidCharacter` (known ids incl. trait ids/levels, `traits` may be missing in older files, every property an integer between its species base and the Erfahrungsgrad maximum).

**Styling:** Tailwind utility classes plus a themed component layer defined in `src/index.css` (`@layer components`): `dark-panel`, `parchment-panel`, `fantasy-btn`/`fantasy-btn-outline`/`fantasy-btn-danger`, `selection-card`/`selection-card-active`, `property-btn-increase`/`-decrease`, `ap-badge*`, `section-title`/`subsection-title`. Prefer reusing these over writing new ad-hoc utility chains — they encode the fantasy/parchment visual theme (colors `parchment`, `abyss`, `gold`, `blood`, `forest` defined in `tailwind.config.js`).

## Rule reference

The implemented rules follow the official DSA rules wiki:
- https://dsa.ulisses-regelwiki.de/Heldenerschaffung.html
- https://dsa.ulisses-regelwiki.de/Erfahrung.html

When adding or changing game mechanics, check these as the source of truth rather than guessing at DSA rules.

The generated data files (`talents.ts`, `cultureDetails.ts`, culture `apCost`, `traits.json`, `traitRecommendations.json`, `professions.json`, `combatTechniques.json`, `languages.json`, `spells.json`) come from the Python scripts in `scripts/wiki/` (see its README; pages are cached in `.wiki-cache/`). Regenerate them with the scripts instead of editing by hand.

# Proposal

## Why

The children's funniest idea is sneaking out of the classroom and being chased by the teacher (`docs/ideas-kinder.md`, story B). Today nothing happens when the player leaves Mathe without permission. This change builds the first experiment from `docs/verfolgung.md`: Frau Zahl chases the player, who can run away or hide.

## What Changes

- Leaving "Klassenzimmer Mathe" through the door without permission starts a chase by Frau Zahl. With permission (flag `erlaubnis`) nothing changes.
- She walks straight towards the player, slightly slower and deliberately not clever.
- The HUD shows who is chasing and a meter that drains while the player is escaping.
- Being caught leads to a funny click-through speech, a fade to black and a restart in the classroom. Nothing is lost.
- Chases continue through doors: she arrives after a delay based on her distance. Leaving again before she arrives shakes her off.
- Marked objects in the maps (plants, lockers, trees) become hiding places during a chase. Staying hidden for 30 seconds ends the chase.
- Chase, trigger, texts and all timings are data. Text-based debug commands and tests cover the feature.

It is delivered in three playable phases: (1) one room, (2) room changes, (3) hiding.

### Out of scope (possible future changes)

- Spending stars, the Hexenbüro and disguises (phase 4 of `docs/verfolgung.md`).
- Chases by pupils or police, several chasers at once, and other triggers.

## Capabilities

### New Capabilities

- `chase`: how a chase starts, moves, shows itself, crosses rooms and ends by escape or capture.
- `hiding`: marked hiding places, and how hiding ends a chase.

### Modified Capabilities

None. The project has no specs yet.

## Impact

- **New files:** `src/chase.ts` (rules and state), `public/story/verfolgung.json` (config, chase, texts), `tests/chase.unit.test.mjs`, `tests/chase.test.mjs`.
- **Changed code:** `src/WorldScene.ts`, `src/UIScene.ts`, `src/BootScene.ts`, `src/controls.ts`, `src/maps.ts`, `src/debug.ts`, `scripts/gallery.mjs`.
- **Changed data:** optional `hides` lists in `public/maps/*.json`. No tile rows or exits change.
- **Docs:** `docs/verfolgung.md`, `docs/prototype-notes.md`, `docs/testing.md`.
- **Mission 1:** still completable. A player who skips the excuse is now chased.
- No new dependencies.

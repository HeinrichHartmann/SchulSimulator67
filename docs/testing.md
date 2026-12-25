# Testing and debugging as text

The game can be inspected and driven as **text** instead of screenshots: every screen renders as
ASCII plus a HUD/dialogue summary, and tests use high-level actions (teleport, interact, choose)
instead of key presses. Meant for humans and LLM agents alike.

Dev only: `src/debug.ts` is loaded by `src/main.ts` through a dynamic import behind
`import.meta.env.DEV`, so it is not in the production bundle.

## Run

All commands need the Vite dev server on http://localhost:5173 (`npm run dev`; override with
`GAME_URL=...`). They drive headless Chrome over the DevTools protocol (`tests/lib/browser.mjs`,
no extra dependencies; Chrome path via `CHROME=...`, CDP port via `CDP_PORT`, default 9333).

| Command | What |
|---|---|
| `npm test` | Whole suite (`node:test`, `tests/*.test.mjs`): maps, exits, dialogue nodes, Mission 1 end to end, swimming, `scripts/check-mazes.mjs`. About 10 s. |
| `npm run probe -- '<cmd>; <cmd>'` | Run commands, print the ASCII state at the end. `-v` prints the state after each command, `--shot name` saves `tests/gallery/probe/name.png`. Also accepts a file (`.txt` one command per line, or `.json`). |
| `npm run gallery [-- filter]` | Gallery run: every map, key dialogues, palace stages, the swim minigame; saves `NN-name.png` + `NN-name.txt` (ASCII) into `tests/gallery/`. About 15 s. |
| `npm run browser` | Optional: keep one headless Chrome running; probes and tests reuse it (saves ~1 s each). |

`tests/gallery/` is gitignored (generated output; regenerate any time).

Browser: open the game with `?debug` for a read-only text panel (top right), and use
`__game` in the dev console, e.g. `await __game.run('goto schulhof 12 12 down')`, `__game.describe()`.

Example:
```sh
npm run probe -- 'setup {"map":"eg_mathe","x":8,"y":2,"face":"up"}; interact; choose 1; describe'
```

## Start manifest

`setup <json>` resets the story state and UI (closes dialogue, bag and minigame), then teleports:
```json
{ "map": "schulhof", "x": 12, "y": 12, "face": "down",
  "flags": ["erlaubnis", "palast_1"], "items": { "eisblock": 2, "stern": 4 },
  "talk": "intro", "enter": false }
```
`face` defaults to `down`; `talk` plays a dialogue node on arrival; `enter: true` plays the
room's `enter` dialogue (off by default so tests start quiet). A probe `.json` file may be a
manifest, an array of commands, or `{ "setup": {manifest}, "steps": ["interact", ...] }`.

## Commands (`__game.run(cmd)`; same names exist as functions on `window.__game`)

| Command | Effect |
|---|---|
| `setup {json}` | Reset and teleport (above). |
| `goto map x y [face]` | Teleport. Same map: just move; other map: reload the room (no enter dialogue). |
| `face up\|down\|left\|right` | Turn. |
| `interact` | Action key in the world (talk, examine, build, jump into the pool). Fails if a dialogue is open. |
| `press` | Raw action key: also advances dialogue / confirms the swim result. |
| `advance [n]` | Next dialogue line (fails at choices). |
| `choose n` | Pick choice n (1-based, as on screen). |
| `skip` | Advance until the dialogue closes or shows choices; returns all lines seen. |
| `step dir [n]` | Mechanical walk via the D-pad state (collision, doors and exits really fire). |
| `walk uurrd` | Several steps (`u d l r`, or `up up right`). |
| `wait ms` | Real time (the game loop runs at normal speed; there is no virtual time). |
| `bag` | Toggle the backpack. |
| `flag name`, `give item [n]` | Change story state. |
| `chase-start [id] [x y]` | Start a chase in the current room (default `zahl_klasse`); she appears at x,y, by default where the classroom door leads (`eg_flur` only). |
| `chase-stop` | End the chase silently and unfreeze. `setup` and `goto` to another map do the same. |
| `chase-freeze [on\|off]` | Frozen: real time no longer advances the chase, only `chase-tick` does. The player can still walk. |
| `chase-tick ms` | Advance the chase in fixed 50 ms steps (deterministic when frozen). |
| `chase-place x y` | Put the chaser on a tile, following and without grace time. |
| `swim-start [level]` | Open the swim minigame (optionally a fixed level index). |
| `swim-go` | Skip the "Tief Luft holen!" countdown. |
| `swim-rings [n]` | Teleport the diver onto the next n rings (default all); the game collects them. |
| `swim-to x y` | Put the diver into a maze cell. |
| `swim-close` | Confirm the result (or abort if still diving); the world resumes, result dialogue starts. |
| `complete id score` | Shortcut: report a minigame result without playing. |
| `describe` / `info` | ASCII state / structured JSON state. |

Other functions: `__game.info()` (map, x, y, face, flags, items, stars, mission, target, palace,
dialog {speaker, line, choices, more}, chase {phase, chaser, waitMs, ...}, chaseHud {text, level}, swim {phase, air, rings, total, level, banner}),
`tile(map,x,y)`, `maps()`, `mapDef(id)`, `nodes()`, `node(id)`, `waitFor(fn)`, `swimLevel(n)`.

## ASCII legend

World view: the map's own tile chars (legend of `TILES` in `src/art.ts`; the render lists the chars
used, `*` = solid), with overlays and column/row rulers:

| Char | Meaning |
|---|---|
| `@` | Player (position and facing in the legend) |
| `&` | Chaser (position and facing in the legend) |
| `1`..`9`, `0` | NPCs, numbered in map order (name, look, current talk node in the legend) |
| `?` | Examinable thing (current talk node) |
| `>` / `x` | Exit, open / closed by its condition (target map and tile in the legend) |
| `%` | Palace building site (stage 0..3 in the legend); its door is an exit, so `>`/`x` |

Below: HUD (room, mission tracker text, stars, backpack, flags, action-key label and target tile)
and, if open, `== DIALOG` with speaker, current line, choices (`>` = selected) or `[▼ weiter]`.

Swim view: `#` rock, `.` water, `@` diver, `R` ring, `f` fish; plus level name, phase
(`ready`/`play`/`over`), air left, rings, banner text.

## Adding tests
Add `test(...)` blocks to `tests/game.test.mjs` (one shared browser session; `s.setup()`,
`s.run()`, `s.info()`, `s.describe()`), or a new `tests/*.test.mjs` file with its own `Session`.
Static data checks that need no browser can read `public/` directly.

- Gallery view: `npm run gallery:view` serves `tests/gallery` on port 5174 (all interfaces).
- Publish: `npm run gallery && npm run gallery:export`, then commit `site/` and push (GitHub Pages serves `site/`).
- Publish the game: `npm run build:site` builds the static game into `site/game/` (relative paths, served at /game/); commit `site/` and push.

# Prototype notes

First playable look-and-feel: a small school with two floors, NPCs with dialogue. Phaser 4 + TypeScript + Vite.

## Run
- `npm install`, then `npm run dev` (binds all interfaces, port 5173: localhost, LAN and Tailscale). Open on desktop or phone.
- Dev URL params: `?start=map,x,y[&talk=nodeId]` jump somewhere, `?flags=a,b` and `?items=eisblock:2` preset story state, `?bag` open the backpack, `?nofade` skip the fade (screenshots).
- `npm run build` type-checks and builds into `dist/`.
- Testing/debugging as text (ASCII render, high-level actions, `npm test`, `npm run probe`, `npm run gallery`, `?debug`): see `docs/testing.md`.

## Controls
- Desktop: arrow keys/WASD walk, Space/Enter talks / advances dialogue.
- Touch: on-screen D-pad (bottom left) and A button (bottom right). Tapping/holding on the map also walks towards that spot.
- Movement is tile by tile (grid-based).

## File layout
- `src/main.ts`: game config (RESIZE scale mode, pixel art).
- `src/BootScene.ts`: loads `maps/world.json` and every map listed there, generates the art, starts the world and UI scenes.
- `src/WorldScene.ts`: renders one map, the player and NPCs; movement, collision, doors/stairs, talking. Changing maps restarts this scene.
- `src/UIScene.ts`: screen-space overlay (own unzoomed camera): hint text, room name, dialogue box, D-pad and A button.
- `src/art.ts`: all placeholder art drawn in code: the tile legend (`TILES`: char, name, solid, draw function) and character looks (`LOOKS`).
- `src/scenery.ts`: adds corridor mosaics, bunting, wall edges, window light, shadows and chalk writing between the tile layers. No extra map data or assets needed.
- `src/story.ts`: story state (flags, inventory), dialogue/mission types, conditions and effects.
- Data files under `public/` are requested as `?v=<content hash>` (`vite.config.ts`), so a deploy is never mixed with cached old data. Load new data files the same way (`versioned()` in `src/BootScene.ts`). Restart the dev server after changing `vite.config.ts`.
- `public/story/eispalast.json`: mission steps, items, flavour texts for examinable objects, all dialogue nodes.
- `src/chase.ts`: chase rules and state, without Phaser (it survives room changes). `public/story/verfolgung.json`: its values, texts and dialogue nodes; the fields are explained in `docs/verfolgung.md` and typed in `chase.ts`.
- `src/maps.ts`: map data types and conversion of ASCII rows into tile layers plus a collision grid.
- `src/controls.ts`: small shared state/events between the two scenes.
- `src/devmenu.ts`: tuning panel (F2 or `?dev`): game and chase speed in ticks (1/60 s) per tile. Changes last for the browser tab.
- `public/maps/world.json`: start position and list of maps. `public/maps/<id>.json`: one file per room.

## Map format
```json
{ "id": "eg_mathe", "name": "Klassenzimmer Mathe", "floor": ".",
  "rows": ["##W##BBBB##W##", "#P....K.....P#", "..."],
  "exits": [{ "x": 7, "y": 9, "to": "eg_flur", "tx": 6, "ty": 1, "face": "down" }],
  "npcs": [{ "name": "Frau Zahl", "look": "lehrerin", "x": 8, "y": 1, "face": "down", "lines": ["Hallo!"] }] }
```
- Each char in `rows` is one 16x16 tile; the legend is `TILES` in `src/art.ts`. Ground: `.` Holz, `,` Fliesen, `_` Teppich, `;` Gras, `:` Pflaster, `~`/`-` Sportplatz, `#` Wand, `W` Fenster, `A` Bild, `B` Tafel, `D` Tür, `T`/`V` Treppe hoch/runter. Objects: `t` Tisch, `h` Stuhl, `K` Lehrerpult, `R` Regal, `P` Pflanze, `G` Baum, `b` Beet, `X` Spind, `E` Staffelei, `M` Kaffeemaschine, `O` Tor, `Q` Bank, `Z` Zaun, `F` Blumen.
- Object tiles are drawn over the ground of a neighbouring tile (or `floor`).
- An exit fires when the player steps onto tile (x, y) and moves them to (tx, ty) in map `to`. Put the arrival tile next to the door, not on it.

## Story format (mission 1: Der Eispalast)
- State is a set of **flags** plus an **inventory** (`state` in `src/story.ts`); nothing is saved yet.
- A **dialogue node** (in `public/story/*.json`) has `lines`, optional `choices` (`text`, `next`, effects), `next`, and effects `set` (flags), `give`/`take` (items). Effects run when the node starts (choices: when picked). `who` overrides the speaker.
- NPCs and `things` (examinable object tiles) use `talk` rules: `[{ "if": { "has": [...], "not": [...] }, "node": "id" }]`, first match wins. NPCs may still use plain `lines`.
- Map files: `things` (x, y, talk), `enter` (rules played on entering), `exits[].if` (conditional exit), `site` (building site: footprint and door; palace stage = number of `palast_N` flags, art `palast0..3` in `src/art.ts`).
- Object tiles without a `thing` give a random line from `flavor[tileChar]`.
- `mission.steps` drive the tracker top-left: the first step whose flags are not all set (or `need` of them) is shown.
- Flow: Mathe (intro, pick an excuse at Frau Zahl) -> find an Eisblock in Lehrerzimmer (Kaffeemaschine), Sekretariat (Schreibtisch), Direktion (Regal) -> place them on the meadow in the Schulhof (3 stages) -> walk through the gate into the Eispalast (Flocke).

## How to add things
- **Room**: create `public/maps/<id>.json`, add `<id>` to `maps` in `world.json`, and add a door tile plus exit in an existing map (and one back).
- **NPC**: add an entry to `npcs` in the map JSON. New looks go into `LOOKS` in `src/art.ts` (skin/hair/shirt/pants colours, options long/bald/glasses).
- **Tile type**: add an entry to `TILES` in `src/art.ts` with a new unused char.

## Placeholder
Tiles and characters are drawn in code. Dialogue uses the speaker's front-facing sprite as a portrait. Room banners fade away after entry. There is no sound; dialogue is static text per NPC.

## Known issues / not done
- No quests, inventory, saving yet.
- Tapping on the map walks in a straight line towards the pointer, with no pathfinding.
- Zoom can be fractional on small phones (about 18 tiles across), so pixels may scale unevenly.
- Multi-tile tables are still repeated tiles.
- Vite reports a large chunk (Phaser itself); fine for now.

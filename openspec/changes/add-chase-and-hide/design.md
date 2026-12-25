# Design

## Context

See `proposal.md` for motivation. These facts in the current code shape the approach:

- `WorldScene` restarts on every room change (`checkExit` → `scene.restart`), so chase state cannot live in it.
- Movement is grid-based. `tx/ty` jump to the target tile when a 150 ms tween starts (`STEP_MS`).
- `UIScene.openDialog` clears the held D-pad direction and the finger must be put down again. A dialogue at the start of a chase would therefore stop a touch player.
- `controls.dialogOpen` is true for both dialogue and backpack. A minigame pauses the whole world scene.
- NPCs are static, and Frau Zahl is an NPC in `eg_mathe`. Its only exit (7,9) works without `erlaubnis`.
- Most rooms have one door. `eg_flur` and `og_flur` are the hubs where a two-room lead is possible.
- Tests drive the game through `window.__game` and currently have no virtual time.

## Goals / Non-Goals

**Goals:** chase rules that run without Phaser and are deterministic; small hooks in the scenes; each phase playable on its own.

**Non-Goals:** pathfinding, saving a chase, several simultaneous chasers, a general NPC movement system, a generic effect for starting chases from dialogues.

## Decisions

### 1. Rules in `src/chase.ts`, rendering in the scenes

`chase.ts` holds one module-level `chase` state (or `null`), like `state` in `story.ts`. It exposes plain functions: `startChase`, `changeRoom`, `tick(dt, room)`, `hide`, `comeOut`, `endChase`. `tick` receives the player's tile and a `blocked(x, y)` function and returns events (`arrived`, `step`, `caught`, `gaveUp`, `bubble`). `WorldScene` draws them.

The module uses only `import type`, so Node 26 can import the `.ts` file directly in unit tests without a browser. Config is passed in through an init function.

*Alternative:* logic in `WorldScene`. Rejected because it is lost on restart and testable only in Chrome.

### 2. State

```ts
phase: 'arriving' | 'following' | 'lost' | 'hidden' | 'caught'
map; from;              // where the player is / which room the chaser came from
door: { x, y };         // arrival tile
chaser: { x, y, face } | null;   // null until she has arrived
waitMs; stepMs; graceMs; // countdowns
```

- `arriving` → `following` when `waitMs` runs out.
- `arriving` + player leaves for a third room → `lost`; `map` stays the room she is waiting in.
- `lost` + player enters that room → `following` at `door`, with grace time.
- `arriving` or `following` → `hidden`; `comeOut` returns to `following`, or to `arriving` if she has not arrived. The arrival countdown keeps running while hidden.
- `following` → `caught`. Any phase → `null` on escape, return to class or debug reset.

### 3. Room changes are registered in `checkExit`

`checkExit` evaluates the trigger and calls `changeRoom` before the fade. The delay is `clamp(distance × schrittMs, ankunftMinMs, ankunftMaxMs)`, using horizontal plus vertical distance from the chaser to the exit tile. A trigger exit uses `startMs` instead.

`WorldScene.create` clears any chase whose expected player map differs from the map being opened. Debug teleports do not use `checkExit`, so they cannot carry over a stale chase or trigger one.

Going A → B → A before she arrives is treated as a normal room change with the minimum delay. Otherwise hopping through one door would always count as an escape.

### 4. Time counts only while the world runs

`WorldScene.update(time, delta)` calls `tick` before its early return for `moving`, but not while `leaving` or `dialogOpen`. `delta` is capped at 100 ms so a background tab cannot cause a jump. No wall-clock timestamps are stored. Minigames need no special handling because they pause the scene.

### 5. Movement and capture

On each step she tries the axis with the larger distance, then the other axis towards the player, then a sideways step. She keeps the chosen side until the direct step is free, which avoids jitter. If nothing is free she stands with a "?" bubble. Exits count as blocked for her.

She catches the player when her due step would enter the player's tile, or when the player steps onto hers. Being adjacent alone is not enough, which leaves about one step to react. She arrives on `door`, or on the nearest free tile if the player stands there.

### 6. No dialogue at the start

The opening call is a floating bubble above the chaser, or at the door until she has arrived. The capture speech uses the normal dialogue box. While the phase is `caught`, `update` waits until `dialogOpen` is false, sets `leaving`, fades out and restarts in the classroom. This needs no new dialogue effect.

Returning to the classroom clears the chase and passes a short node through the existing `Arrival.talk`.

### 7. One data file

`public/story/verfolgung.json` holds the settings, the chase and its dialogue nodes. `BootScene` loads it and merges its nodes into the story, so `getNode` and the test that checks nodes keep working. A duplicate node id logs a warning.

```json
{
  "config": {
    "startMs": 500, "schrittMs": 200, "schutzMs": 800,
    "ankunftMinMs": 1000, "ankunftMaxMs": 6000, "aufgebenMs": 4000,
    "versteckMs": 30000, "sichtFelder": 2
  },
  "verfolgungen": {
    "zahl_klasse": {
      "ausloeser": { "map": "eg_mathe", "if": { "not": ["erlaubnis"] } },
      "verfolger": { "name": "Frau Zahl", "look": "lehrerin", "npcMap": "eg_mathe" },
      "sicher": { "map": "eg_mathe", "node": "jagd_zurueck" },
      "erwischt": { "node": "jagd_erwischt", "map": "eg_mathe", "x": 3, "y": 4, "face": "up" },
      "rufe": {
        "start": ["Halt! Wo willst du denn hin?"],
        "suche": ["Nanu? Wo steckst du denn?", "Eben war hier doch noch jemand!"],
        "aufgeben": ["Na so was. Dann rechne ich eben allein weiter."]
      }
    }
  }
}
```

`ausloeser` matches any exit of the map. The NPC named in `verfolger` is hidden in `npcMap` while the chase is active.

`startMs` is short on purpose: the Sekretariat door is only about four steps from the classroom door, and a longer delay would make the first escape automatic. The concept gives no numbers for the door and give-up times, so these are starting values for play-testing. The 30 seconds come from the concept.

### 8. HUD

`UIScene` gets the display state through a new `EV.chase` event (`{ text, level } | null`), sent only when the text or the visible meter segment changes. The display takes the place of the mission tracker (top left) during a chase, which keeps it clear of the touch controls. The meter has five warm orange segments. The chaser gets an orange ring on the ground. No flashing screen, no red alarm.

| Phase | Text |
|---|---|
| `arriving` | Frau Zahl kommt gleich durch die Tür! |
| `following` | Frau Zahl verfolgt dich! |
| `lost` | Abgehängt! Frau Zahl sucht dich … |
| `hidden` | Psst! Noch 23 Sekunden … |

### 9. Hiding places

`MapDef.hides?: { x, y }[]`. `target()` and `interact()` check them first, but only in `arriving` and `following`. In `lost` hiding is pointless because the chase ends sooner anyway.

When hidden, the player sprite disappears, the object wiggles now and then and the logical tile stays unchanged. Direction input is ignored, because a D-pad still held from running would otherwise end the hiding at once. Only the action key brings the player out.

The chaser walks to the last seen tile and then wanders using an injectable random source. She avoids the player's logical tile.

Proposed spots, checked against the current maps (solid object, free neighbour, no `things` entry):

| Map | Spots |
|---|---|
| `eg_flur` | lockers (1,4), (22,4); plant (22,7) |
| `og_flur` | lockers (1,3), (22,3); plant (22,1) |
| `schulhof` | trees (1,1), (24,1); plants (4,17), (20,17) |
| `eg_lehrerzimmer`, `eg_sekretariat` | plants (1,7), (10,7) |
| `eg_direktion` | plants (2,6), (9,6) |
| `schwimmbad` | shower (3,1); plants (1,11), (22,11) |
| `og_kunst` | easel (3,1); plant (12,8) |
| `og_bibliothek` | plants (11,5), (12,8) |

### 10. Capture speech (draft, for the owner to edit)

> „Hab ich dich! Puh … warte … ich muss kurz Luft holen.“
> „Einfach aus dem Unterricht spazieren! In meinen 27 Jahren als Lehrerin habe ich so etwas erst … na gut, ungefähr 400 Mal erlebt.“
> „Weißt du eigentlich, wie viele Schritte das waren? Ich schon. Ich habe mitgezählt. Das ist ja das Schöne an Mathe!“
> „Wenn du mal rausmusst, dann frag mich einfach. Ich beiße nicht. Ich rechne nur.“
> „So, und jetzt gehen wir zusammen zurück. Wir waren gerade bei den Malaufgaben!“

### 11. Testing

- **Unit tests** (`tests/chase.unit.test.mjs`, no browser): movement, detours, capture, delays, give-up, hiding, pausing.
- **Browser tests** (`tests/chase.test.mjs`): real door trigger, HUD, capture sequence, room changes, hiding with the action key.
- **Debug commands:** `chase-start id`, `chase-stop`, `chase-place x y`, `chase-freeze on|off`, `chase-tick ms`. When frozen, only `chase-tick` advances the chase, in fixed 50 ms steps and with a seeded random source. The player can still walk.
- `describe()` draws the chaser as `&` and hiding places as `^` (neither is a tile char) and adds a chase line to the HUD. `info()` gets a `chase` object.
- `setup` and teleports to another map clear the chase and unfreeze it. A `goto` within the same map keeps it.

### 12. Decided while building phase 1

- **Permission counts for one exit** (owner's decision). The mission flag `erlaubnis` is never removed. A separate flag `darf_raus` is set by Frau Zahl's dialogue nodes and used up by every walk through the classroom door (`ausloeser.verbraucht`). The trigger checks `darf_raus`.
- **Sneaking out counts for Mission 1.** An escape sets `rausgeschlichen`; mission step 1 needs one of `erlaubnis` and `rausgeschlichen`. Otherwise the tracker would stay on step 1 forever.
- **`startMs` is 700**, counted in the hall. With the door fade this is about one second after the call.
- The opening call is one text (`ruf`); HUD texts are data too (`anzeige`). The `rufe` lists in decision 7 follow with phases 2 and 3.

### 13. Decided while building phase 2

- **Escape is a phase.** `lost` counts down `aufgebenMs` and becomes `escaped`; `WorldScene` then shows "Entwischt!" and sets `rausgeschlichen`.
- **Rooms are compared, not exit tiles**, so both halves of a double door are the same way.
- **Safe places** (`zuflucht`, owner's decision) are checked in `checkExit` before `changeRoom`. The palace door only opens when the palace is finished, so an unfinished one needs no extra rule.
- Messages that hide by themselves only count down while the HUD is visible, because the palace opens with a dialogue.

## Risks / Trade-offs

- [The chase makes the opening of Mission 1 harder for small children] → capture costs only seconds, the speech tells them to ask, and all timings are data.
- [Simple movement can leave her stuck behind furniture] → intended. She keeps trying as the player moves.
- [30 seconds of waiting may bore] → wandering, bubbles and a visible countdown; tunable.
- [Touch steering may feel imprecise while fleeing] → checked on a real phone at the end of phase 1, before building further.
- [Players can pause a chase with the backpack or a minigame] → accepted, it is kind to children.

## Open Questions

None of these change the specs or tasks:

- Are the starting values right? To be decided by playing with the children.
- Is the wording of the speech and bubbles right?

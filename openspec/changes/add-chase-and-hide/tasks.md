# Tasks

Each group ends in a playable state. Browser tests need `npm run dev` running.

## 1. Phase 1: Frau Zahl chases in one room

In this phase leaving the Eingangshalle simply ends the chase.

Note on 1.5: hiding her NPC in the classroom is not needed yet, because entering the classroom always ends the chase. The same holds for phase 2.

- [x] 1.1 Add `public/story/verfolgung.json` (design 7 and 10), load it in `src/BootScene.ts` and merge its nodes into the story; verify `npm run build` and the "every dialogue node" test pass, extended to cover the nodes named in the new file
- [x] 1.2 Add `src/chase.ts` with state, `startChase`, `tick` for arriving and stepping, and `endChase`, using only type imports; verify `tests/chase.unit.test.mjs` covers start delay, free path, detour, standing still and never entering solid tiles
- [x] 1.3 Add capture (chaser steps onto the player and the reverse) and grace time to `src/chase.ts`; verify unit tests cover both directions and no capture during grace time
- [x] 1.4 Trigger the chase in `WorldScene.checkExit`, tick it in `update` with capped delta, and clear stale chases in `create`; verify browser tests show a chase without `erlaubnis`, none with it, and no progress while the backpack is open
- [x] 1.5 Draw the chaser with walking animation, orange ring and floating bubbles, and hide her NPC in the classroom during the chase; verify with a probe screenshot in `eg_flur`
- [x] 1.6 Add chase support to `src/debug.ts` (design 11: commands, `&` in `describe()`, `info().chase`, reset in `setup`) and document it in `docs/testing.md`; verify two identical frozen `chase-tick` runs give the same `info().chase`
- [x] 1.7 Add `EV.chase` and the HUD display with meter in place of the mission tracker; verify a browser test for text and disappearance, and screenshots at desktop and portrait phone size without overlaps
- [x] 1.8 Add the capture sequence: speech, fade to black, back in the classroom; verify a browser test that flags, items and stars are unchanged and Frau Zahl can be spoken to
- [x] 1.9 End the chase peacefully on returning to the classroom, and end it with "Entwischt!" when leaving the hall to another room; verify browser tests for both exits
- [x] 1.10 Update `docs/prototype-notes.md` (file layout, data format) and the status in `docs/verfolgung.md`; verify the described fields match `verfolgung.json`
- [ ] 1.11 Play phase 1 on desktop and on a real phone with D-pad and tap-to-walk, tune the values in `verfolgung.json`; verify escaping is possible, standing still gets caught, a held direction keeps working through the door, and `npm test` passes

## 2. Phase 2: Through doors and giving up

- [x] 2.1 Add `changeRoom` with the distance-based arrival delay to `src/chase.ts`; verify unit tests for the minimum, the maximum and a value in between
- [x] 2.2 Add losing the trail, giving up, meeting the waiting chaser again and turning back through the same door; verify a unit test for each scenario in `specs/chase/spec.md`
- [x] 2.3 Connect `checkExit` and `create` to `changeRoom`, replacing the phase 1 rule that leaving the hall ends the chase; verify a browser test in which Frau Zahl follows from `eg_flur` into `eg_sekretariat`
- [x] 2.4 Place the arriving chaser on a free tile when the player blocks the door; verify a browser test that waits at the door and is not caught during grace time
- [x] 2.5 Show the arriving and lost texts, drain the meter and show "Entwischt!" after giving up; verify a browser test that escapes through two rooms using `chase-tick`
- [x] 2.6 Update `docs/verfolgung.md` and add a chase scene to `scripts/gallery.mjs`; verify `npm run gallery` produces the image and text file
- [x] 2.8 Make the finished Eispalast a safe place (`zuflucht`); verify browser tests for the finished and the unfinished palace
- [x] 2.9 Make clear that permission counts once (dialogue and reminder call); verify browser tests that ask with real keyboard and mouse input
- [ ] 2.7 Play a chase through both floors and tune the delays; verify a two-room escape is possible but not automatic, and `npm test` passes

## 3. Phase 3: Hiding

- [ ] 3.1 Add `hides` to `MapDef` and the spots from design 9 to the map files; verify a new map test checks that each is solid, reachable and not a `things` entry
- [ ] 3.2 Add `hide`, `comeOut`, sight distance, the hiding countdown and the searching movement to `src/chase.ts`; verify unit tests for too close, not yet arrived, never caught, countdown restart and the end of the chase
- [ ] 3.3 Add "Verstecken" and "Rauskommen" to `target()` and `interact()` in `src/WorldScene.ts`, ignoring directions while hidden; verify browser tests, including the unchanged "Untersuchen" without a chase
- [ ] 3.4 Show hiding: player disappears, object wiggles, searching bubbles, "Zu nah!" hint, chaser leaves at the end; verify with probe screenshots
- [ ] 3.5 Show the remaining seconds and draining meter in the HUD; verify a browser test that waits 30 seconds through `chase-tick` and sees "Entwischt!"
- [ ] 3.6 Show hiding places as `^` in `describe()` and document `hides` in `docs/prototype-notes.md` and `docs/testing.md`; verify `npm run probe` shows them in `eg_flur`
- [ ] 3.7 Play hiding on desktop and on a real phone and tune sight distance and waiting time; verify a locker in the Eingangshalle can be reached in time

## 4. Integration

- [ ] 4.1 Play Mission 1 from start to finish twice, once with the excuse and once sneaking out; verify both can be completed
- [ ] 4.2 Run `npm test` and `npm run build`; verify both pass and `chase-tick` does not occur in `dist/`

## Workflow follow-up

- Publish with `npm run build:site` when the owner wants the feature on the website.
- Consider a separate change for stars, Hexenbüro and disguises.

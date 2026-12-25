import type { Dir } from './art';

// Shared state between the UI scene (touch controls, dialogue) and the world scene.
export const controls = {
  /** Time to walk one tile; the dev menu changes it (game speed). */
  stepMs: 195,
  /** Direction currently held on the on-screen D-pad. */
  padDir: null as Dir | null,
  /** True while a dialogue box is open (world freezes the player). */
  dialogOpen: false,
  /** Screen-space hit test for on-screen buttons, so taps on them do not walk. */
  hitsUI: (_x: number, _y: number) => false,
  /** downTime of the last pointer press the UI already handled (e.g. closing a dialogue). */
  consumedDown: -1,
  /** set once the UI scene exists (events sent earlier would be lost) */
  uiReady: false,
  /** True while a minigame scene runs on top of the (paused) world. */
  minigame: false,
};

// Game-wide event names (on game.events).
export const EV = {
  action: 'action', // UI -> world: player pressed action
  dialog: 'dialog', // world -> UI: { name, look, node }
  target: 'target', // world -> UI: label of what the action key would do now (or null)
  ready: 'ui-ready', // UI -> world: UI scene is up
  room: 'room', // world -> UI: room display name
  chase: 'chase', // world -> UI: { text, level 0..5, ms? } while chased (ms: hide by itself), null when over
  play: 'play', // UI -> world: start a minigame by id (after a dialogue with a `play` effect)
  miniDone: 'mini-done', // minigame -> world: { id, score 0..3, finished }
};

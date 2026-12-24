import type { Dir } from './art';

// Shared state between the UI scene (touch controls, dialogue) and the world scene.
export const controls = {
  /** Direction currently held on the on-screen D-pad. */
  padDir: null as Dir | null,
  /** True while a dialogue box is open (world freezes the player). */
  dialogOpen: false,
  /** Screen-space hit test for on-screen buttons, so taps on them do not walk. */
  hitsUI: (_x: number, _y: number) => false,
  /** downTime of the last pointer press the UI already handled (e.g. closing a dialogue). */
  consumedDown: -1,
};

// Game-wide event names (on game.events).
export const EV = {
  action: 'action', // UI -> world: player pressed action
  dialog: 'dialog', // world -> UI: { name, lines }
  room: 'room', // world -> UI: room display name
};

// Story state and content: flags, inventory, dialogue nodes, mission steps.
// Content lives in public/story/*.json (see docs/prototype-notes.md).

/** Condition on flags: all of `has` set, none of `not` set. */
export interface Cond { has?: string[]; not?: string[] }

export interface Effects {
  set?: string[];
  /** flags to remove (e.g. a permission that has been used up) */
  unset?: string[];
  give?: Record<string, number>;
  take?: Record<string, number>;
  /** minigame to start once the dialogue is closed (see docs/minispiele.md) */
  play?: string;
}

export interface Who { name: string; look?: string }

export interface Choice extends Effects { text: string; next?: string }

export interface DialogNode extends Effects {
  who?: Who;
  lines: string[];
  choices?: Choice[];
  next?: string;
}

/** First rule whose condition holds wins. */
export interface TalkRule { if?: Cond; node: string }

export interface MissionStep { text: string; flags: string[]; need?: number }

export interface Story {
  mission: { title: string; steps: MissionStep[]; doneText: string };
  items: Record<string, { name: string; desc: string }>;
  flavor: Record<string, string[]>;
  nodes: Record<string, DialogNode>;
}

export const state = {
  flags: new Set<string>(),
  items: {} as Record<string, number>,
};

let story: Story;
export const initStory = (s: Story) => { story = s; };
export const getStory = () => story;
export const getNode = (id: string): DialogNode => {
  const n = story.nodes[id];
  if (!n) console.warn(`unknown dialogue node '${id}'`);
  return n ?? { lines: ['...'] };
};

const listeners = new Set<() => void>();
export function onStateChange(fn: () => void) {
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
const changed = () => listeners.forEach((f) => f());

export function holds(c?: Cond) {
  return !c || ((c.has ?? []).every((f) => state.flags.has(f)) && !(c.not ?? []).some((f) => state.flags.has(f)));
}

export const pickNode = (rules?: TalkRule[]) => rules?.find((r) => holds(r.if))?.node;

export function applyEffects(e: Effects) {
  e.unset?.forEach((f) => state.flags.delete(f));
  e.set?.forEach((f) => state.flags.add(f));
  for (const [k, n] of Object.entries(e.give ?? {})) state.items[k] = (state.items[k] ?? 0) + n;
  for (const [k, n] of Object.entries(e.take ?? {})) state.items[k] = Math.max(0, (state.items[k] ?? 0) - n);
  changed();
}

/** Palace build stage 0..3, derived from the palast_N flags. */
export const palaceStage = () => [1, 2, 3].filter((n) => state.flags.has(`palast_${n}`)).length;

export function missionStatus(): { title: string; text: string; done: boolean } {
  const m = story.mission;
  for (const s of m.steps) {
    const n = s.flags.filter((f) => state.flags.has(f)).length;
    const need = s.need ?? s.flags.length;
    if (n < need) return { title: m.title, text: need > 1 ? `${s.text} (${n}/${need})` : s.text, done: false };
  }
  return { title: m.title, text: m.doneText, done: true };
}

/** Dev helper: ?flags=a,b&items=eisblock:2 preset the state. */
export function presetFromUrl() {
  const q = new URLSearchParams(location.search);
  q.get('flags')?.split(',').filter(Boolean).forEach((f) => state.flags.add(f));
  q.get('items')?.split(',').filter(Boolean).forEach((p) => {
    const [k, n] = p.split(':');
    state.items[k] = Number(n ?? 1);
  });
}

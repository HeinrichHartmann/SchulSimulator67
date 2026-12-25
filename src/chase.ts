// Chase rules and state ("Verfolgung", docs/verfolgung.md). No Phaser and only type imports, so the
// unit tests run this file directly in Node. WorldScene draws the state, UIScene shows the HUD.
// Content and all numbers live in public/story/verfolgung.json.

import type { Dir } from './art';
import type { Cond, DialogNode } from './story';

export interface ChaseConfig {
  /** time in the new room until the chaser comes through the door */
  startMs: number;
  /** time the chaser needs for one tile (player: 150) */
  schrittMs: number;
  /** no capture for this long after she has arrived */
  schutzMs: number;
  /** how long the opening call stays visible */
  rufMs: number;
  /** how long the "Entwischt!" message stays visible */
  entwischtMs: number;
}

export interface ChaseDef {
  /** leaving `map` while `if` holds starts the chase; every exit uses up the flags in `verbraucht` */
  ausloeser: { map: string; if?: Cond; verbraucht?: string[] };
  verfolger: { name: string; look: string };
  ruf: string;
  anzeige: { kommt: string; verfolgt: string; entwischt: string };
  /** entering this map ends the chase peacefully */
  sicher: { map: string; node: string };
  /** story flags set after an escape */
  entwischt: { set?: string[] };
  /** speech, then the place where the player is brought back to */
  erwischt: { node: string; map: string; x: number; y: number; face?: Dir };
}

export interface ChaseData {
  config: ChaseConfig;
  verfolgungen: Record<string, ChaseDef>;
  nodes: Record<string, DialogNode>;
}

export interface Pos { x: number; y: number }

export interface Chase {
  id: string;
  def: ChaseDef;
  phase: 'arriving' | 'following' | 'caught';
  /** room in which the chase takes place */
  map: string;
  /** tile where the chaser appears */
  door: Pos;
  /** null until she has arrived */
  chaser: (Pos & { face: Dir; step: number }) | null;
  // countdowns
  waitMs: number;
  stepMs: number;
  graceMs: number;
  callMs: number;
  /** side chosen to get around an obstacle, kept until the direct way is free */
  side: Dir | null;
  /** she cannot move at all right now */
  stuck: boolean;
}

/** What a tick needs to know about the room. `blocked` must include exits and other characters. */
export interface Room { player: Pos; blocked: (x: number, y: number) => boolean }

export const METER = 5; // segments of the HUD meter
const DELTA: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

let data: ChaseData;
export const initChases = (d: ChaseData) => { data = d; run.chase = null; };
export const chaseConfig = () => data.config;

/** `frozen` is for tests: the world no longer advances the chase by itself. */
export const run = { chase: null as Chase | null, frozen: false };

/** The chase triggered by leaving `map`, plus the flags this exit uses up. */
export function leaveMap(map: string, holds: (c?: Cond) => boolean): { start: string | null; used: string[] } {
  const rules = Object.entries(data.verfolgungen).filter(([, d]) => d.ausloeser.map === map);
  return {
    start: rules.find(([, d]) => holds(d.ausloeser.if))?.[0] ?? null,
    used: rules.flatMap(([, d]) => d.ausloeser.verbraucht ?? []),
  };
}

/** Start chase `id` in room `map`; the chaser will appear at `door`. A running chase continues. */
export function startChase(id: string, map: string, door: Pos): Chase {
  if (run.chase) return run.chase;
  const def = data.verfolgungen[id];
  if (!def) throw new Error(`unknown chase '${id}'`);
  const c = data.config;
  return run.chase = {
    id, def, map, door: { x: door.x, y: door.y }, phase: 'arriving', chaser: null,
    waitMs: c.startMs, stepMs: c.schrittMs, graceMs: c.schutzMs, callMs: c.rufMs, side: null, stuck: false,
  };
}

export function endChase() { run.chase = null; }

/** Advance the running chase. Phase 'caught' afterwards means: the player was just caught. */
export function tick(dt: number, room: Room) {
  const c = run.chase;
  if (!c || c.phase === 'caught') return;
  c.callMs = Math.max(0, c.callMs - dt);
  if (c.phase === 'arriving') {
    c.waitMs -= dt;
    if (c.waitMs > 0) return;
    dt = -c.waitMs; // the rest of this tick already counts for walking
    c.waitMs = 0;
    c.chaser = { ...arrivalTile(c.door, room), face: 'down', step: 0 };
    c.phase = 'following';
  }
  c.graceMs = Math.max(0, c.graceMs - dt);
  if (touches(c, room)) return void (c.phase = 'caught');
  c.stepMs -= dt;
  while (c.stepMs <= 0) {
    c.stepMs += Math.max(1, data.config.schrittMs);
    walk(c, room);
    if (touches(c, room)) return void (c.phase = 'caught');
  }
}

const touches = (c: Chase, { player }: Room) => c.graceMs <= 0 && c.chaser?.x === player.x && c.chaser.y === player.y;

/** The door tile, or a free tile beside it if the player stands there. */
function arrivalTile(door: Pos, { player, blocked }: Room): Pos {
  if (door.x !== player.x || door.y !== player.y) return door;
  const free = Object.values(DELTA).map(([dx, dy]) => ({ x: door.x + dx, y: door.y + dy })).find((p) => !blocked(p.x, p.y));
  return free ?? door;
}

/** One simple step towards the player: long axis, else around the obstacle. No pathfinding on purpose. */
function walk(c: Chase, { player, blocked }: Room) {
  const me = c.chaser!;
  const dx = player.x - me.x, dy = player.y - me.y;
  if (!dx && !dy) return;
  const h: Dir = dx < 0 ? 'left' : 'right', v: Dir = dy < 0 ? 'up' : 'down';
  const alongX = Math.abs(dx) > Math.abs(dy);
  const direct = alongX ? h : v;
  const sides: Dir[] = alongX ? [v, v === 'up' ? 'down' : 'up'] : [h, h === 'left' ? 'right' : 'left'];
  if (c.side && !sides.includes(c.side)) c.side = null;

  const free = (d: Dir) => !blocked(me.x + DELTA[d][0], me.y + DELTA[d][1]);
  const dir = [direct, ...(c.side ? [c.side] : []), ...sides].find(free);
  c.stuck = !dir;
  me.face = dir ?? direct;
  if (!dir) return;
  c.side = dir === direct ? null : dir;
  const nx = me.x + DELTA[dir][0], ny = me.y + DELTA[dir][1];
  if (c.graceMs > 0 && nx === player.x && ny === player.y) return; // still protected: wait in front of the player
  me.x = nx;
  me.y = ny;
  me.step ^= 1;
}

export interface ChaseHud { text: string; level: number }

/** HUD text and meter. The meter fills while she is coming and stays full while she follows. */
export function chaseHud(): ChaseHud | null {
  const c = run.chase;
  if (!c) return null;
  if (c.phase !== 'arriving') return { text: c.def.anzeige.verfolgt, level: METER };
  const done = 1 - c.waitMs / Math.max(1, data.config.startMs);
  return { text: c.def.anzeige.kommt, level: Math.min(METER, 1 + Math.floor(done * METER)) };
}

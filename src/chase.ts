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
  /** delay after a room change: her distance to the door x schrittMs, kept within these limits */
  ankunftMinMs: number;
  ankunftMaxMs: number;
  /** how long she searches after losing the trail */
  aufgebenMs: number;
  /** how long her calls stay visible */
  rufMs: number;
  /** how long the "Entwischt!" message stays visible */
  entwischtMs: number;
}

export interface ChaseDef {
  /**
   * Leaving `map` while `if` holds starts the chase; every exit uses up the flags in `verbraucht`.
   * `erinnerung`: what the chaser calls when the player comes back from a permitted trip.
   */
  ausloeser: { map: string; if?: Cond; verbraucht?: string[]; erinnerung?: string };
  verfolger: { name: string; look: string };
  ruf: string;
  /** call when she comes through the next door */
  rufTuer: string;
  anzeige: { kommt: string; verfolgt: string; abgehaengt: string; entwischt: string };
  /** entering this map ends the chase peacefully */
  sicher: { map: string; node: string };
  /** safe places: getting in there ends the chase as an escape, with this message */
  zuflucht?: { map: string; text: string }[];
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
  /** lost: she waits in room `waitsIn`; escaped: she gave up */
  phase: 'arriving' | 'following' | 'lost' | 'caught' | 'escaped';
  /** room the player is in */
  map: string;
  /** room she comes from while arriving */
  from: string;
  /** room she waits in while lost */
  waitsIn: string | null;
  /** tile where the chaser appears (in `waitsIn` while lost, else in `map`) */
  door: Pos;
  /** null until she has arrived */
  chaser: (Pos & { face: Dir; step: number }) | null;
  /** what she calls out while callMs runs */
  call: string;
  // countdowns
  waitMs: number;
  /** full length of the current wait, for the meter */
  waitTotal: number;
  giveUpMs: number;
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

/** Who calls what when the player walks into `map` without being chased (permission is used up). */
export function reminder(map: string): { name: string; text: string } | null {
  const d = Object.values(data.verfolgungen).find((v) => v.ausloeser.map === map && v.ausloeser.erinnerung);
  return d ? { name: d.verfolger.name, text: d.ausloeser.erinnerung! } : null;
}

/** Start chase `id` in room `map`; the chaser will appear at `door`. A running chase continues. */
export function startChase(id: string, map: string, door: Pos): Chase {
  if (run.chase) return run.chase;
  const def = data.verfolgungen[id];
  if (!def) throw new Error(`unknown chase '${id}'`);
  const c = data.config;
  return run.chase = {
    id, def, map, from: def.ausloeser.map, waitsIn: null, door: { x: door.x, y: door.y }, phase: 'arriving', chaser: null,
    call: def.ruf, waitMs: c.startMs, waitTotal: c.startMs, giveUpMs: 0, stepMs: c.schrittMs, graceMs: c.schutzMs, callMs: c.rufMs, side: null, stuck: false,
  };
}

export function endChase() { run.chase = null; }

/**
 * The player walks through `exit` into room `map`, arriving at `door`. Rooms are compared, not
 * tiles, so both halves of a double door count as the same way.
 */
export function changeRoom(exit: Pos, map: string, door: Pos) {
  const c = run.chase;
  if (!c) return;
  const left = c.map, { schrittMs, ankunftMinMs, ankunftMaxMs, aufgebenMs } = data.config;
  c.map = map;
  c.callMs = 0;
  if (c.phase === 'lost') {
    // ran back into the room she waits in: she stands there right away
    if (map === c.waitsIn) comeThrough(c, left, c.door, 0);
  } else if (c.phase === 'following' && c.chaser) {
    const way = Math.abs(c.chaser.x - exit.x) + Math.abs(c.chaser.y - exit.y);
    comeThrough(c, left, door, Math.min(ankunftMaxMs, Math.max(ankunftMinMs, way * schrittMs)));
  } else if (c.phase === 'arriving') {
    if (map === c.from) return comeThrough(c, left, door, ankunftMinMs); // turned back
    c.phase = 'lost'; // two rooms ahead
    c.waitsIn = left;
    c.giveUpMs = aufgebenMs;
  }
}

function comeThrough(c: Chase, from: string, door: Pos, waitMs: number) {
  Object.assign(c, {
    phase: 'arriving', from, waitsIn: null, door: { x: door.x, y: door.y }, chaser: null, call: c.def.rufTuer,
    waitMs, waitTotal: waitMs, stepMs: data.config.schrittMs, graceMs: data.config.schutzMs, side: null, stuck: false,
  } satisfies Partial<Chase>);
}

/** Advance the running chase. It is over when the phase is 'caught' or 'escaped' afterwards. */
export function tick(dt: number, room: Room) {
  const c = run.chase;
  if (!c || c.phase === 'caught' || c.phase === 'escaped') return;
  if (c.phase === 'lost') {
    c.giveUpMs = Math.max(0, c.giveUpMs - dt);
    if (!c.giveUpMs) c.phase = 'escaped';
    return;
  }
  c.callMs = Math.max(0, c.callMs - dt);
  if (c.phase === 'arriving') {
    c.waitMs -= dt;
    if (c.waitMs > 0) return;
    dt = -c.waitMs; // the rest of this tick already counts for walking
    c.waitMs = 0;
    c.chaser = { ...arrivalTile(c.door, room), face: 'down', step: 0 };
    c.phase = 'following';
    if (c.call !== c.def.ruf) c.callMs = data.config.rufMs; // the opening call was already heard before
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

/** HUD text and meter. The meter fills while she is coming, is full while she follows and drains while she searches. */
export function chaseHud(): ChaseHud | null {
  const c = run.chase;
  if (!c) return null;
  if (c.phase === 'lost' || c.phase === 'escaped') {
    return { text: c.def.anzeige.abgehaengt, level: Math.ceil(METER * c.giveUpMs / Math.max(1, data.config.aufgebenMs)) };
  }
  if (c.phase !== 'arriving' || !c.waitMs) return { text: c.def.anzeige.verfolgt, level: METER };
  const done = 1 - c.waitMs / Math.max(1, c.waitTotal);
  return { text: c.def.anzeige.kommt, level: Math.min(METER, 1 + Math.floor(done * METER)) };
}

import { TILE_BY_CHAR, type Dir } from './art';
import type { Cond, TalkRule } from './story';

// Content format (public/maps/*.json). See docs/prototype-notes.md.

export interface Exit {
  x: number;
  y: number;
  /** target map id */
  to: string;
  tx: number;
  ty: number;
  face?: Dir;
  /** exit only works while this condition holds */
  if?: Cond;
}

export interface NpcDef {
  name: string;
  look: string;
  x: number;
  y: number;
  face?: Dir;
  /** plain lines, or story rules (first matching rule wins) */
  lines?: string[];
  talk?: TalkRule[];
}

/** A spot on an object tile that can be examined (story dialogue). */
export interface ThingDef {
  x: number;
  y: number;
  talk: TalkRule[];
}

/** Building site on the meadow: footprint x,y,w,h; the door tile is walkable once built. */
export interface SiteDef {
  x: number;
  y: number;
  w: number;
  h: number;
  door: { x: number; y: number };
}

export interface MapDef {
  id: string;
  /** German display name, shown when entering. */
  name: string;
  /** Default ground under objects when no neighbour ground is found. */
  floor: string;
  rows: string[];
  exits: Exit[];
  npcs: NpcDef[];
  things?: ThingDef[];
  site?: SiteDef;
  /** facing this tile character and pressing the action key starts a minigame */
  play?: { tile: string; id: string; label: string };
  /** dialogue played when entering the room */
  enter?: TalkRule[];
}

export interface WorldDef {
  start: { map: string; x: number; y: number; face?: Dir; intro?: string };
  maps: string[];
}

export interface BuiltMap {
  def: MapDef;
  width: number;
  height: number;
  ground: number[][];
  objects: number[][];
  solid: boolean[][];
}

/** Turn the ASCII rows into two tile layers plus a collision grid. */
export function buildMap(def: MapDef): BuiltMap {
  const height = def.rows.length;
  const width = Math.max(...def.rows.map((r) => r.length));
  const at = (x: number, y: number) => TILE_BY_CHAR.get(def.rows[y]?.[x] ?? '');
  const ground: number[][] = [];
  const objects: number[][] = [];
  const solid: boolean[][] = [];

  for (let y = 0; y < height; y++) {
    ground.push([]); objects.push([]); solid.push([]);
    for (let x = 0; x < width; x++) {
      const t = at(x, y) ?? TILE_BY_CHAR.get(def.floor)!;
      if (!at(x, y)) console.warn(`${def.id}: unknown tile '${def.rows[y][x]}' at ${x},${y}`);
      solid[y].push(t.solid);
      if (t.kind === 'ground') {
        ground[y].push(t.index);
        objects[y].push(-1);
      } else {
        // ground under an object: first walkable ground neighbour, else the map floor
        const n = [[0, 1], [0, -1], [-1, 0], [1, 0]]
          .map(([dx, dy]) => at(x + dx, y + dy))
          .find((nt) => nt && nt.kind === 'ground' && !nt.solid);
        ground[y].push((n ?? TILE_BY_CHAR.get(def.floor)!).index);
        objects[y].push(t.index);
      }
    }
  }
  return { def, width, height, ground, objects, solid };
}

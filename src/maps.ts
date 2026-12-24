import { TILE_BY_CHAR, type Dir } from './art';

// Content format (public/maps/*.json). See docs/prototype-notes.md.

export interface Exit {
  x: number;
  y: number;
  /** target map id */
  to: string;
  tx: number;
  ty: number;
  face?: Dir;
}

export interface NpcDef {
  name: string;
  look: string;
  x: number;
  y: number;
  face?: Dir;
  lines: string[];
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
}

export interface WorldDef {
  start: { map: string; x: number; y: number; face?: Dir };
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

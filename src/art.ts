import Phaser from 'phaser';

// All placeholder art is drawn here in code onto canvas textures (no image files).
// Tiles are 16x16. One char in a map row = one tile (see TILES below).

export const TILE = 16;
const COLS = 16;

type Ctx = CanvasRenderingContext2D;

// Shared palette so everything looks coherent.
const C = {
  ink: '#2b2135',
  woodL: '#d39a5f', woodM: '#b97f48', woodD: '#8c5a32', woodDD: '#5e3b22',
  tileL: '#e3ded2', tileD: '#cbc4b3', grout: '#b0a894',
  carpet: '#5f84b0', carpetD: '#4f7099', carpetL: '#7a9cc4',
  wall: '#efe4c8', wallD: '#d6c7a2', wallCap: '#7d6450',
  grass: '#72c04c', grassD: '#5aa23a', grassL: '#93d468',
  asphalt: '#a3a1a6', asphaltD: '#8d8b92', asphaltL: '#b8b6bb',
  turf: '#4fae4c', turfD: '#459c43', line: '#f3f3ec',
  glass: '#9fd8f0', glassL: '#d4f1fb',
  board: '#2f5e47', boardL: '#3c7259', chalk: '#e8f0e8',
  metal: '#7f97ad', metalD: '#64798d', metalL: '#a5bacb',
  soil: '#7a4f30', soilD: '#5f3a22',
  leaf: '#3f9a45', leafD: '#2c7535', leafL: '#66c06a',
  pot: '#c8643c', stone: '#9b9aa3', stoneL: '#c3c2c9', stoneD: '#77767f',
  red: '#e0524a', yellow: '#f2c94c', blue: '#4f8fdc', purple: '#9b6ad6', orange: '#f08a3c', pink: '#f29ac1',
};

const r = (c: Ctx, x: number, y: number, w: number, h: number, col: string) => {
  c.fillStyle = col;
  c.fillRect(x, y, w, h);
};

// Deterministic pseudo-random so tiles look the same each run.
let seed = 1;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const speckle = (c: Ctx, n: number, cols: string[]) => {
  for (let i = 0; i < n; i++) r(c, Math.floor(rnd() * 16), Math.floor(rnd() * 16), 1, 1, cols[i % cols.length]);
};

function wallBase(c: Ctx) {
  r(c, 0, 0, 16, 16, C.wall);
  r(c, 0, 0, 16, 3, C.wallCap);
  r(c, 0, 3, 16, 1, C.wallD);
  r(c, 0, 13, 16, 3, C.woodD);
  r(c, 0, 13, 16, 1, C.woodDD);
}

function stairs(c: Ctx, up: boolean) {
  for (let i = 0; i < 4; i++) {
    const shade = up ? [C.stoneL, C.stone, C.stone, C.stoneD][3 - i] : [C.stoneL, C.stone, C.stone, C.stoneD][i];
    r(c, 0, i * 4, 16, 4, shade);
    r(c, 0, i * 4 + 3, 16, 1, C.stoneD);
  }
  r(c, 0, 0, 1, 16, C.woodD);
  r(c, 15, 0, 1, 16, C.woodD);
  // small arrow: up or down
  c.fillStyle = C.yellow;
  if (up) { r(c, 7, 4, 2, 7, C.yellow); r(c, 5, 6, 6, 1, C.yellow); r(c, 6, 5, 4, 1, C.yellow); }
  else { r(c, 7, 5, 2, 7, C.yellow); r(c, 5, 10, 6, 1, C.yellow); r(c, 6, 11, 4, 1, C.yellow); }
}

export interface TileDef {
  ch: string;
  name: string;
  solid: boolean;
  /** 'ground' tiles fill the cell; 'object' tiles are drawn on top of the ground of their neighbours. */
  kind: 'ground' | 'object';
  draw: (c: Ctx) => void;
}

// The legend. Order = tile index in the tileset texture.
export const TILES: TileDef[] = [
  { ch: '.', name: 'Holzboden', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.woodL);
    for (let y = 0; y < 16; y += 4) {
      r(c, 0, y + 3, 16, 1, C.woodM);
      r(c, (y * 5) % 16, y, 1, 3, C.woodM);
    }
    speckle(c, 6, [C.woodM]);
  } },
  { ch: ',', name: 'Fliesen', solid: false, kind: 'ground', draw: (c) => {
    for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) r(c, x * 8, y * 8, 8, 8, (x + y) % 2 ? C.tileD : C.tileL);
    r(c, 0, 0, 16, 1, C.grout); r(c, 0, 0, 1, 16, C.grout);
  } },
  { ch: '_', name: 'Teppich', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.carpet);
    for (let y = 1; y < 16; y += 4) for (let x = (y % 8 === 1 ? 1 : 3); x < 16; x += 4) r(c, x, y, 1, 1, C.carpetL);
    speckle(c, 8, [C.carpetD]);
  } },
  { ch: ';', name: 'Gras', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.grass);
    for (let i = 0; i < 7; i++) {
      const x = Math.floor(rnd() * 14), y = Math.floor(rnd() * 14) + 1;
      r(c, x, y, 1, 2, C.grassD); r(c, x + 1, y - 1, 1, 2, C.grassD);
    }
    speckle(c, 5, [C.grassL]);
  } },
  { ch: ':', name: 'Pflaster', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.asphalt);
    r(c, 0, 7, 16, 1, C.asphaltD); r(c, 0, 15, 16, 1, C.asphaltD);
    r(c, 7, 0, 1, 7, C.asphaltD); r(c, 15, 8, 1, 7, C.asphaltD);
    speckle(c, 8, [C.asphaltL, C.asphaltD]);
  } },
  { ch: '~', name: 'Sportplatz', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 8, C.turf); r(c, 0, 8, 16, 8, C.turfD);
    speckle(c, 6, [C.grassD, C.grassL]);
  } },
  { ch: '-', name: 'Mittellinie', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 8, C.turf); r(c, 0, 8, 16, 8, C.turfD);
    r(c, 0, 7, 16, 2, C.line);
  } },
  { ch: '#', name: 'Wand', solid: true, kind: 'ground', draw: (c) => {
    wallBase(c);
    speckle(c, 4, [C.wallD]);
  } },
  { ch: 'W', name: 'Fenster', solid: true, kind: 'ground', draw: (c) => {
    wallBase(c);
    r(c, 2, 4, 12, 8, C.woodDD);
    r(c, 3, 5, 10, 6, C.glass);
    r(c, 7, 5, 2, 6, C.woodDD);
    r(c, 4, 6, 2, 2, C.glassL); r(c, 10, 6, 1, 3, C.glassL);
  } },
  { ch: 'A', name: 'Bild', solid: true, kind: 'ground', draw: (c) => {
    wallBase(c);
    r(c, 3, 4, 10, 8, C.woodD);
    r(c, 4, 5, 8, 6, '#fdf6e3');
    r(c, 5, 8, 3, 2, C.red); r(c, 8, 6, 3, 3, C.yellow); r(c, 6, 6, 2, 2, C.blue);
  } },
  { ch: 'B', name: 'Tafel', solid: true, kind: 'ground', draw: (c) => {
    wallBase(c);
    r(c, 0, 4, 16, 1, C.woodDD);
    r(c, 0, 5, 16, 7, C.board);
    r(c, 0, 11, 16, 1, C.boardL);
    r(c, 0, 12, 16, 1, C.woodDD);
    for (let i = 0; i < 5; i++) r(c, 1 + Math.floor(rnd() * 12), 6 + Math.floor(rnd() * 4), 1 + Math.floor(rnd() * 3), 1, C.chalk);
  } },
  { ch: 'D', name: 'Tür', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.woodDD);
    r(c, 2, 1, 12, 15, C.woodM);
    r(c, 3, 2, 10, 5, C.woodL);
    r(c, 3, 9, 10, 6, C.woodL);
    r(c, 5, 3, 6, 3, C.glass);
    r(c, 11, 9, 2, 2, C.yellow);
  } },
  { ch: 'T', name: 'Treppe hoch', solid: false, kind: 'ground', draw: (c) => stairs(c, true) },
  { ch: 'V', name: 'Treppe runter', solid: false, kind: 'ground', draw: (c) => stairs(c, false) },

  // ---- objects (transparent background, ground comes from neighbours) ----
  { ch: 't', name: 'Schultisch', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 2, 16, 9, C.woodL);
    r(c, 0, 2, 16, 1, C.woodM);
    r(c, 0, 11, 16, 2, C.woodD);
    r(c, 1, 13, 2, 2, C.metalD); r(c, 13, 13, 2, 2, C.metalD);
    r(c, 4, 5, 5, 4, '#fdf6e3'); r(c, 5, 6, 3, 1, C.metalD); r(c, 10, 6, 4, 1, C.red);
  } },
  { ch: 'h', name: 'Stuhl', solid: false, kind: 'object', draw: (c) => {
    r(c, 4, 3, 8, 7, C.blue);
    r(c, 4, 3, 8, 1, C.metalL);
    r(c, 3, 10, 10, 3, C.metalD);
    r(c, 4, 13, 1, 2, C.metalD); r(c, 11, 13, 1, 2, C.metalD);
  } },
  { ch: 'K', name: 'Lehrerpult', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 1, 16, 11, C.woodD);
    r(c, 1, 2, 14, 8, C.woodM);
    r(c, 0, 12, 16, 3, C.woodDD);
    r(c, 2, 3, 6, 5, '#fdf6e3'); r(c, 3, 4, 4, 1, C.ink); r(c, 3, 6, 3, 1, C.ink);
    r(c, 11, 4, 3, 3, C.red); r(c, 12, 3, 1, 1, C.leaf);
  } },
  { ch: 'R', name: 'Regal', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 0, 16, 16, C.woodDD);
    const books = [C.red, C.blue, C.yellow, C.leaf, C.purple, C.orange, C.pink];
    for (let row = 0; row < 3; row++) {
      r(c, 1, 1 + row * 5, 14, 4, C.woodD);
      for (let x = 1; x < 15;) {
        const w = 1 + Math.floor(rnd() * 2);
        const h = 2 + Math.floor(rnd() * 2);
        r(c, x, 1 + row * 5 + (4 - h), w, h, books[Math.floor(rnd() * books.length)]);
        x += w + (rnd() < 0.2 ? 1 : 0);
      }
    }
  } },
  { ch: 'P', name: 'Pflanze', solid: true, kind: 'object', draw: (c) => {
    r(c, 5, 10, 6, 5, C.pot); r(c, 4, 10, 8, 1, '#a44e2c');
    r(c, 3, 3, 10, 7, C.leaf); r(c, 5, 1, 6, 3, C.leaf);
    r(c, 4, 4, 2, 2, C.leafL); r(c, 8, 2, 2, 2, C.leafL); r(c, 9, 7, 3, 2, C.leafD);
  } },
  { ch: 'G', name: 'Baum', solid: true, kind: 'object', draw: (c) => {
    r(c, 1, 2, 14, 11, C.leafD); r(c, 3, 0, 10, 15, C.leafD);
    r(c, 2, 3, 12, 8, C.leaf); r(c, 4, 1, 8, 12, C.leaf);
    r(c, 4, 3, 3, 3, C.leafL); r(c, 9, 2, 2, 2, C.leafL); r(c, 6, 7, 2, 2, C.leafL);
    r(c, 7, 13, 2, 3, C.woodDD);
  } },
  { ch: 'b', name: 'Beet', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 0, 16, 16, C.woodD);
    r(c, 1, 1, 14, 14, C.soil);
    for (let y = 3; y < 15; y += 4) r(c, 2, y, 12, 1, C.soilD);
    for (let i = 0; i < 4; i++) { const x = 3 + i * 3, y = 4 + (i % 2) * 6; r(c, x, y, 1, 2, C.leafL); r(c, x - 1, y, 1, 1, C.leaf); r(c, x + 1, y, 1, 1, C.leaf); }
  } },
  { ch: 'X', name: 'Spind', solid: true, kind: 'object', draw: (c) => {
    r(c, 1, 0, 14, 16, C.metal);
    r(c, 1, 0, 14, 1, C.metalL);
    r(c, 8, 0, 1, 16, C.metalD);
    for (let y = 2; y < 6; y += 2) { r(c, 3, y, 3, 1, C.metalD); r(c, 10, y, 3, 1, C.metalD); }
    r(c, 6, 8, 1, 3, C.ink); r(c, 10, 8, 1, 3, C.ink);
    r(c, 1, 15, 14, 1, C.metalD);
  } },
  { ch: 'E', name: 'Staffelei', solid: true, kind: 'object', draw: (c) => {
    r(c, 3, 13, 1, 3, C.woodD); r(c, 12, 13, 1, 3, C.woodD); r(c, 7, 0, 2, 16, C.woodD);
    r(c, 2, 2, 12, 10, '#fdf6e3'); r(c, 2, 12, 12, 1, C.woodDD);
    r(c, 4, 4, 4, 4, C.yellow); r(c, 8, 7, 4, 3, C.blue); r(c, 5, 8, 3, 2, C.red);
  } },
  { ch: 'M', name: 'Kaffeemaschine', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 4, 16, 10, C.woodM); r(c, 0, 13, 16, 2, C.woodDD);
    r(c, 2, 1, 6, 9, C.ink); r(c, 3, 2, 4, 2, C.red); r(c, 4, 7, 2, 2, '#ffffff');
    r(c, 10, 6, 4, 4, '#ffffff'); r(c, 14, 7, 1, 2, '#ffffff'); r(c, 11, 7, 2, 1, C.woodDD);
  } },
  { ch: 'O', name: 'Tor', solid: true, kind: 'object', draw: (c) => {
    for (let i = 2; i < 14; i += 3) { r(c, 0, i, 16, 1, '#d9d9d9'); r(c, i, 2, 1, 12, '#d9d9d9'); }
    r(c, 0, 1, 16, 2, C.line); r(c, 0, 13, 16, 2, C.line);
  } },
  { ch: 'Q', name: 'Bank', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 4, 16, 3, C.woodM); r(c, 0, 8, 16, 3, C.woodM);
    r(c, 0, 6, 16, 1, C.woodD); r(c, 0, 10, 16, 1, C.woodD);
    r(c, 2, 11, 2, 3, C.metalD); r(c, 12, 11, 2, 3, C.metalD);
  } },
  { ch: 'Z', name: 'Zaun', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 5, 16, 2, C.woodM); r(c, 0, 10, 16, 2, C.woodM);
    r(c, 2, 2, 3, 13, C.woodL); r(c, 11, 2, 3, 13, C.woodL);
    r(c, 2, 14, 3, 1, C.woodD); r(c, 11, 14, 3, 1, C.woodD);
  } },
  { ch: 'F', name: 'Blumen', solid: false, kind: 'object', draw: (c) => {
    const cols = [C.red, C.yellow, C.pink, C.purple, '#ffffff'];
    for (let i = 0; i < 6; i++) {
      const x = 1 + Math.floor(rnd() * 12), y = 1 + Math.floor(rnd() * 11);
      r(c, x + 1, y + 2, 1, 2, C.leafD);
      r(c, x, y, 3, 1, cols[i % cols.length]); r(c, x + 1, y - 1, 1, 3, cols[i % cols.length]);
      r(c, x + 1, y, 1, 1, C.yellow);
    }
  } },
];

export const TILE_BY_CHAR = new Map(TILES.map((t, i) => [t.ch, { ...t, index: i }]));

export function makeTileset(scene: Phaser.Scene) {
  if (scene.textures.exists('tiles')) return;
  const rows = Math.ceil(TILES.length / COLS);
  const tex = scene.textures.createCanvas('tiles', COLS * TILE, rows * TILE)!;
  const ctx = tex.getContext();
  seed = 7;
  TILES.forEach((t, i) => {
    ctx.save();
    ctx.translate((i % COLS) * TILE, Math.floor(i / COLS) * TILE);
    ctx.beginPath();
    ctx.rect(0, 0, TILE, TILE);
    ctx.clip();
    t.draw(ctx);
    ctx.restore();
  });
  tex.refresh();
}

// ---------------- characters ----------------

export interface Look {
  skin: string;
  hair: string;
  shirt: string;
  pants: string;
  long?: boolean;
  bald?: boolean;
  glasses?: boolean;
}

// Character looks used by the player and NPCs (referenced by name in map JSON).
export const LOOKS: Record<string, Look> = {
  spieler: { skin: '#f6c9a0', hair: '#6b3e1f', shirt: C.red, pants: '#3a4f8a' },
  lehrerin: { skin: '#f1c29a', hair: '#c9772c', shirt: C.purple, pants: '#3b3b4f', long: true, glasses: true },
  lehrer: { skin: '#d9a679', hair: '#3a2a20', shirt: '#4f9a8a', pants: '#4a3a2a', glasses: true },
  hausmeister: { skin: '#f0c49b', hair: '#9a9a9a', shirt: '#3c6fb4', pants: '#2f4f7f', bald: true },
  kind1: { skin: '#8d5a3b', hair: '#1f1a18', shirt: C.yellow, pants: '#2f6b3a', long: true },
  kind2: { skin: '#f6d2b0', hair: '#e8c560', shirt: C.leaf, pants: '#5a4a8a' },
  bibliothekarin: { skin: '#c98d62', hair: '#ececec', shirt: '#b04a6a', pants: '#3b3b4f', long: true, glasses: true },
};

export type Dir = 'down' | 'up' | 'left' | 'right';
export const DIRS: Dir[] = ['down', 'up', 'left', 'right'];

function drawChar(c: Ctx, l: Look, dir: Dir, step: number) {
  const side = dir === 'left' || dir === 'right';
  // legs
  const legY = 12;
  const lLeg = step && !side ? 2 : 3, rLeg = step && !side ? 3 : 2;
  if (side) {
    r(c, 6, legY, 2, step ? 3 : 4, l.pants); r(c, 8, legY, 2, step ? 4 : 3, l.pants);
  } else {
    r(c, 5, legY, 2, lLeg + 1, l.pants); r(c, 9, legY, 2, rLeg + 1, l.pants);
  }
  // body + arms
  r(c, side ? 5 : 4, 8, side ? 6 : 8, 5, l.shirt);
  if (!side) { r(c, 3, 9, 1, 3, l.skin); r(c, 12, 9, 1, 3, l.skin); }
  else r(c, dir === 'left' ? 9 : 6, 9, 1, 3, l.skin);
  // head
  r(c, 4, 2, 8, 6, l.skin);
  if (!l.bald) {
    r(c, 4, 1, 8, 2, l.hair);
    if (dir === 'up') r(c, 4, 1, 8, 6, l.hair);
    if (dir === 'left') r(c, 8, 1, 4, 5, l.hair);
    if (dir === 'right') r(c, 4, 1, 4, 5, l.hair);
    if (l.long) { r(c, 3, 2, 1, 7, l.hair); r(c, 12, 2, 1, 7, l.hair); if (dir === 'up') r(c, 4, 7, 8, 2, l.hair); }
  } else {
    r(c, 3, 3, 1, 3, l.hair); r(c, 12, 3, 1, 3, l.hair);
  }
  // face
  const eye = (x: number) => {
    r(c, x, 4, 1, 2, C.ink);
    if (l.glasses) { c.strokeStyle = C.ink; c.lineWidth = 1; c.strokeRect(x - 0.5, 3.5, 2, 3); }
  };
  if (dir === 'down') { eye(6); eye(9); r(c, 7, 6, 2, 1, '#c0605a'); }
  if (dir === 'left') eye(5);
  if (dir === 'right') eye(10);
}

// Add a dark 1px outline around the opaque pixels of a frame.
function outline(c: Ctx, ox: number, oy: number) {
  const img = c.getImageData(ox, oy, TILE, TILE);
  const d = img.data;
  const solid = (x: number, y: number) => x >= 0 && y >= 0 && x < TILE && y < TILE && d[(y * TILE + x) * 4 + 3] > 0;
  const add: number[] = [];
  for (let y = 0; y < TILE; y++)
    for (let x = 0; x < TILE; x++)
      if (!solid(x, y) && (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1))) add.push(x, y);
  c.fillStyle = 'rgba(43,33,53,0.9)';
  for (let i = 0; i < add.length; i += 2) c.fillRect(ox + add[i], oy + add[i + 1], 1, 1);
}

/** One texture 'chars'; frame names are `${look}-${dir}-${step}` (step 0 or 1). */
export function makeCharacters(scene: Phaser.Scene) {
  if (scene.textures.exists('chars')) return;
  const names = Object.keys(LOOKS);
  const tex = scene.textures.createCanvas('chars', TILE * 8, TILE * names.length)!;
  const ctx = tex.getContext();
  names.forEach((name, row) => {
    DIRS.forEach((dir, di) => {
      for (let step = 0; step < 2; step++) {
        const x = (di * 2 + step) * TILE, y = row * TILE;
        ctx.save();
        ctx.translate(x, y);
        drawChar(ctx, LOOKS[name], dir, step);
        ctx.restore();
        outline(ctx, x, y);
        tex.add(`${name}-${dir}-${step}`, 0, x, y, TILE, TILE);
      }
    });
  });
  tex.refresh();
}

import Phaser from 'phaser';

// All placeholder art is drawn here in code onto canvas textures (no image files).
// Tiles are 16x16. One char in a map row = one tile (see TILES below).

export const TILE = 16;
const COLS = 16;

type Ctx = CanvasRenderingContext2D;

// Shared palette so everything looks coherent.
const C = {
  ink: '#2b2135',
  woodL: '#f6c47e', woodM: '#db8b51', woodD: '#a25843', woodDD: '#603948',
  tileL: '#fff1cf', tileD: '#f6e5c4', grout: '#e5ceae',
  carpet: '#5f84b0', carpetD: '#4f7099', carpetL: '#7a9cc4',
  wall: '#ffedbd', wallD: '#ebbf90', wallCap: '#435173',
  grass: '#91d675', grassD: '#76c475', grassL: '#c6ec86',
  asphalt: '#a3a1a6', asphaltD: '#8d8b92', asphaltL: '#b8b6bb',
  turf: '#4fae4c', turfD: '#459c43', line: '#f3f3ec',
  glass: '#9fd8f0', glassL: '#d4f1fb',
  board: '#2f5e47', boardL: '#3c7259', chalk: '#e8f0e8',
  metal: '#7f97ad', metalD: '#64798d', metalL: '#a5bacb',
  soil: '#7a4f30', soilD: '#5f3a22',
  leaf: '#39a774', leafD: '#22655e', leafL: '#9bdf68',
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

function pixels(c: Ctx, rows: string[], palette: Record<string, string>, x = 0, y = 0) {
  rows.forEach((row, j) => [...row].forEach((key, i) => {
    if (palette[key]) r(c, x + i, y + j, 1, 1, palette[key]);
  }));
}

function wallBase(c: Ctx) {
  r(c, 0, 0, 16, 16, C.wall);
  r(c, 0, 0, 16, 4, C.wallCap);
  r(c, 0, 1, 16, 1, '#7483a0');
  r(c, 0, 3, 16, 1, C.ink);
  r(c, 0, 4, 16, 1, C.wallD);
  r(c, 0, 11, 16, 5, '#40787e');
  r(c, 0, 11, 16, 1, '#78c9b6');
  for (let x = 0; x < 16; x += 4) r(c, x, 12, 3, 2, '#559d97');
  r(c, 0, 15, 16, 1, '#343452');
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
    for (let y = 0; y < 16; y += 8) {
      r(c, 0, y, 16, 1, '#ffe09b');
      r(c, 0, y + 7, 16, 1, '#db9b64');
      r(c, y, y, 1, 7, '#db9b64');
      r(c, y + 2, y + 2, 5, 1, '#ffd591');
      r(c, 11 - y, y + 5, 3, 1, '#ecae72');
    }
  } },
  { ch: ',', name: 'Fliesen', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.grout);
    r(c, 0, 0, 15, 15, '#fff8dd');
    r(c, 1, 1, 14, 14, C.tileL);
    r(c, 1, 14, 14, 1, C.tileD);
    r(c, 14, 1, 1, 13, C.tileD);
    for (const x of [0, 14]) for (const y of [0, 14]) r(c, x, y, 2, 2, C.grout);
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
    r(c, 1, 3, 14, 10, C.wallCap);
    for (const x of [2, 9]) {
      r(c, x, 4, 5, 7, '#62bde6');
      r(c, x, 7, 5, 4, C.glass);
      for (let i = 0; i < 4; i++) r(c, x + i, 8 - i, 2, 1, C.glassL);
    }
    r(c, 0, 12, 16, 1, '#fffbdf');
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
    r(c, 1, 12, 3, 1, C.chalk);
  } },
  { ch: 'D', name: 'Tür', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, C.woodDD);
    r(c, 1, 1, 14, 15, C.woodL);
    r(c, 2, 2, 12, 14, C.woodD);
    r(c, 3, 3, 10, 12, C.woodM);
    r(c, 4, 4, 8, 5, C.woodDD);
    r(c, 5, 5, 6, 3, C.glass);
    for (let i = 0; i < 3; i++) r(c, 5 + i, 7 - i, 2, 1, C.glassL);
    r(c, 4, 11, 6, 3, C.woodD);
    r(c, 5, 12, 4, 2, '#ec9d58');
    r(c, 11, 10, 2, 3, C.woodDD);
    r(c, 10, 10, 2, 2, '#ffea75');
  } },
  { ch: 'T', name: 'Treppe hoch', solid: false, kind: 'ground', draw: (c) => stairs(c, true) },
  { ch: 'V', name: 'Treppe runter', solid: false, kind: 'ground', draw: (c) => stairs(c, false) },

  // ---- objects (transparent background, ground comes from neighbours) ----
  { ch: 't', name: 'Schultisch', solid: true, kind: 'object', draw: (c) => {
    r(c, 0, 1, 16, 12, C.woodDD);
    r(c, 1, 2, 14, 9, C.woodL);
    r(c, 1, 2, 14, 1, '#ffeca3');
    r(c, 1, 11, 14, 1, C.woodD);
    for (const x of [1, 13]) r(c, x, 13, 2, 2, C.wallCap);
    r(c, 3, 4, 6, 6, C.blue); r(c, 4, 4, 5, 5, '#fffdeb');
    for (const y of [5, 7]) r(c, 5, y, 3, 1, C.metalL);
    r(c, 11, 5, 1, 4, C.red); r(c, 11, 9, 1, 1, C.ink);
  } },
  { ch: 'h', name: 'Stuhl', solid: false, kind: 'object', draw: (c) => {
    pixels(c, [
      '.dddddddd.', '.dlllllld.', '.dbbbbbbd.', '.dbbbbbbd.', '.dddddddd.',
      '.d......d.', 'dddddddddd', 'dllbbbbbbd', 'dbbbbbbbbd', 'dddddddddd',
      '.d......d.', '.d......d.',
    ], { d:C.wallCap, l:'#8ed3ed', b:C.blue }, 3, 3);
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
    pixels(c, [
      '......dd.....','.....dlgd....','.ddd.dlggd...','.dllgdggdddd.',
      '..dlggdgdlggd','...ddggdlggd.','..dllgddgdd..','.dlggdgdlggd.',
      '.dggddgd.dgd.','..dkkkkkkkd..','...khooook...','....kccck....',
      '....khock....','....koock....','.....kkk.....',
    ], { d:C.leafD, g:C.leaf, l:C.leafL, k:C.woodDD, h:'#ffce85', o:'#ff9055', c:C.pot }, 1);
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
    r(c, 1, 0, 14, 16, C.wallCap);
    for (const x of [2, 9]) {
      r(c, x, 1, 5, 13, '#5994be');
      r(c, x, 1, 5, 1, '#c6f5ed');
      r(c, x, 2, 4, 10, '#7bc4da');
      for (const y of [3, 5]) r(c, x + 1, y, 3, 1, C.wallCap);
      r(c, x, 8, 1, 3, C.ink);
      r(c, x + 2, 8, 2, 2, x === 2 ? C.yellow : '#fffce2');
    }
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

  // ---- ice palace ----
  { ch: 'w', name: 'Wasser', solid: true, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, '#4fb4e6');
    for (const [x, y] of [[1, 3], [9, 1], [5, 8], [11, 12], [2, 13]]) { r(c, x, y, 5, 1, '#8fd8f4'); r(c, x + 2, y + 1, 4, 1, '#3a9fd4'); }
    r(c, 0, 15, 16, 1, '#3a9fd4');
  } },
  { ch: 'q', name: 'Planschbecken', solid: true, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, '#7fe0e8');
    for (const [x, y] of [[2, 3], [9, 2], [5, 9], [11, 12]]) { r(c, x, y, 4, 1, '#c5f6f8'); r(c, x + 1, y + 1, 3, 1, '#5cc8d6'); }
    r(c, 0, 15, 16, 1, '#5cc8d6');
  } },
  { ch: 'U', name: 'Dusche', solid: true, kind: 'object', draw: (c) => {
    r(c, 7, 0, 2, 5, C.metalD); r(c, 7, 0, 1, 5, C.metalL);
    r(c, 3, 4, 10, 3, C.metal); r(c, 3, 4, 10, 1, C.metalL); r(c, 3, 6, 10, 1, C.metalD);
    for (const [x, y] of [[4, 8], [7, 10], [10, 8], [5, 12], [9, 13], [12, 11]]) r(c, x, y, 1, 2, '#8fd8f4');
    r(c, 2, 14, 12, 1, '#bfeaf7');
  } },
  { ch: 'i', name: 'Eisboden', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, '#d7f4fc');
    r(c, 0, 0, 16, 1, '#ffffff'); r(c, 0, 8, 16, 1, '#c3ebf6');
    r(c, 7, 0, 1, 8, '#c3ebf6'); r(c, 15, 8, 1, 8, '#c3ebf6');
    for (let i = 0; i < 5; i++) r(c, 2 + i, 12 - i, 1, 1, '#ffffff');
    speckle(c, 6, ['#ffffff', '#b3e3f2']);
  } },
  { ch: 'I', name: 'Eiswand', solid: true, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, '#9ad8ee');
    r(c, 0, 0, 16, 4, '#4f86b8'); r(c, 0, 1, 16, 1, '#8fb7de'); r(c, 0, 3, 16, 1, C.ink);
    for (const y of [4, 10]) r(c, 0, y, 16, 1, '#6fb7da');
    r(c, 7, 4, 1, 6, '#6fb7da'); r(c, 3, 10, 1, 5, '#6fb7da'); r(c, 12, 10, 1, 5, '#6fb7da');
    r(c, 1, 5, 4, 1, '#e8fbff'); r(c, 9, 5, 3, 1, '#e8fbff'); r(c, 5, 11, 4, 1, '#e8fbff');
    r(c, 0, 15, 16, 1, '#343452');
  } },
  { ch: 'j', name: 'Eistor', solid: false, kind: 'ground', draw: (c) => {
    r(c, 0, 0, 16, 16, '#d7f4fc');
    r(c, 2, 0, 12, 16, '#fff3b0'); r(c, 4, 0, 8, 16, '#ffe98a');
    r(c, 0, 0, 2, 16, '#9ad8ee'); r(c, 14, 0, 2, 16, '#9ad8ee');
  } },
  { ch: 'c', name: 'Eiskristall', solid: true, kind: 'object', draw: (c) => {
    pixels(c, [
      '.......bb.......', '......blwb......', '.....blwwwb.....', '.....blwwcb.....',
      '..bb.blwccdb.bb.', '.blwb.blcddb.blb', '.blwwbblcddbblwb', '.blwcdblcdddblwb',
      '..blcdbblcdbbcdb', '..bbcdddbbbddbb.', '...bbccddddcbb..', '....bbbbbbbbb...',
    ], { b: '#4f86b8', l: '#e8fbff', w: '#ffffff', c: '#9ad8ee', d: '#6fb7da' }, 0, 2);
    r(c, 2, 14, 12, 1, 'rgba(43,33,53,0.18)');
  } },
  { ch: 'J', name: 'Eisthron', solid: true, kind: 'object', draw: (c) => {
    r(c, 2, 0, 12, 12, '#4f86b8'); r(c, 3, 1, 10, 10, '#9ad8ee');
    r(c, 4, 2, 8, 1, '#e8fbff'); r(c, 3, 1, 1, 9, '#e8fbff');
    r(c, 0, 8, 16, 6, '#4f86b8'); r(c, 1, 9, 14, 4, '#bfeaf7'); r(c, 1, 9, 14, 1, '#ffffff');
    r(c, 6, 3, 4, 4, '#e0524a'); r(c, 7, 4, 2, 2, '#f2c94c');
    r(c, 1, 14, 14, 1, '#343452');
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
  spieler: { skin: '#ffcca0', hair: '#884134', shirt: '#fa4948', pants: '#3a4f8a' },
  lehrerin: { skin: '#f1c29a', hair: '#c9772c', shirt: C.purple, pants: '#3b3b4f', long: true, glasses: true },
  lehrer: { skin: '#d9a679', hair: '#3a2a20', shirt: '#4f9a8a', pants: '#4a3a2a', glasses: true },
  hausmeister: { skin: '#f0c49b', hair: '#9a9a9a', shirt: '#3c6fb4', pants: '#2f4f7f', bald: true },
  kind1: { skin: '#8d5a3b', hair: '#1f1a18', shirt: C.yellow, pants: '#2f6b3a', long: true },
  kind2: { skin: '#f6d2b0', hair: '#e8c560', shirt: C.leaf, pants: '#5a4a8a' },
  schneemann: { skin: '#f6fcff', hair: '#bfe3f2', shirt: '#e0524a', pants: '#e3f4fb', bald: true },
  bademeister: { skin: '#f0c49b', hair: '#d9a441', shirt: '#ff8a3c', pants: '#2f6fb4' },
  bibliothekarin: { skin: '#c98d62', hair: '#ececec', shirt: '#b04a6a', pants: '#3b3b4f', long: true, glasses: true },
};

export type Dir = 'down' | 'up' | 'left' | 'right';
export const DIRS: Dir[] = ['down', 'up', 'left', 'right'];

function drawChar(c: Ctx, l: Look, dir: Dir, step: number) {
  const side = dir === 'left' || dir === 'right';
  if (dir === 'left') { c.translate(16, 0); c.scale(-1, 1); }
  const back = dir === 'up';
  const palette = { h:l.hair, s:l.skin, e:C.ink, b:'#ec816d', t:l.shirt, w:'#fff7dc' };
  for (const x of [5, 9]) {
    const foot = x + (side && step ? (x === 5 ? -1 : 1) : 0);
    r(c, foot, 13, 2, 2, l.pants);
    r(c, foot, 14 - Number(step && x === 5), 2, 1, C.ink);
  }
  if (l.long) r(c, 2, 4, side ? 6 : 12, 6, l.hair);
  pixels(c, side ? ['..tttt..','..ttttt.','..ssttt.','..ttttt.'] :
    ['.ttwwtt.','tttttttt','stttttts','.tttttt.'], palette, 4, 9);
  r(c, 5, 12, 6, 1, '#43194344');
  if (l === LOOKS.spieler) {
    if (side || back) {
      const x = side ? 3 : 5, w = side ? 3 : 6;
      r(c, x, 9, w, 4, C.woodDD);
      r(c, x, 9, w - 1, 3, '#ffac39');
      r(c, x, 10, w - 1, 1, '#ffe983');
    } else {
      for (const x of [5, 10]) r(c, x, 9, 1, 3, '#ffcf52');
    }
  }
  pixels(c, ['..hhhhhh..','.hhhhhhhh.','hhhhhhhhhh','hhhsshhssh',
    'hhsssssssh','ssssssssss','.sbssssbs.','..ssssss..'], palette, 3, 1);
  if (l.bald) r(c, 4, 2, 8, 4, l.skin);
  r(c, 5, 2, 3, 1, '#ffffff50');
  r(c, 4, 3, 1, 1, '#ffffff50');
  if (back) {
    r(c, 3, 4, 10, 4, l.hair);
    r(c, 4, 8, 8, 1, l.hair);
    r(c, 4, 8, 8, 1, '#33194755');
    return;
  }
  if (side) {
    r(c, 3, 4, 5, 4, l.hair);
    r(c, 7, 6, 1, 1, l.skin);
    r(c, 9, 7, 1, 1, palette.b);
  }
  for (const x of side ? [11] : [5, 10]) {
    if (l.glasses) pixels(c, ['eee','ewe','eee'], palette, x - 1, 5);
    else r(c, x, 5, 1, 2, C.ink);
  }
  if (!side && l.glasses) r(c, 7, 6, 2, 1, C.ink);
  if (!side) r(c, 7, 7, 2, 1, '#a64d4b');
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

// ---------------- items and the ice palace ----------------

/** Item icons, one 16x16 frame per item id (see story JSON `items`). */
export function makeItems(scene: Phaser.Scene) {
  if (scene.textures.exists('items')) return;
  const ids = ['eisblock', 'stern'];
  const tex = scene.textures.createCanvas('items', TILE * ids.length, TILE)!;
  const c = tex.getContext();
  ids.forEach((id, i) => {
    c.save();
    c.translate(i * TILE, 0);
    if (id === 'eisblock') {
      r(c, 2, 4, 12, 11, '#2b2135');
      r(c, 3, 3, 10, 12, '#2b2135');
      r(c, 3, 4, 10, 10, '#9ad8ee');
      r(c, 3, 4, 10, 2, '#e8fbff');
      r(c, 3, 4, 2, 9, '#cdf1fa');
      r(c, 10, 8, 3, 5, '#6fb7da');
      r(c, 6, 8, 2, 2, '#ffffff');
      r(c, 11, 1, 1, 3, '#ffffff'); r(c, 10, 2, 3, 1, '#ffffff');
    }
    if (id === 'stern') {
      pixels(c, [
        '......oo......',
        '......oo......',
        '.....oyyo.....',
        '.....oyyo.....',
        'oooooyyyyooooo',
        '.oyyyyyyyyyyo.',
        '..oyyyyyyyyo..',
        '...oyyyyyyo...',
        '...oyyyyyyo...',
        '..oyyyooyyyo..',
        '..oyyo..oyyo..',
        '.ooyo....oyoo.',
        '.oo........oo.',
      ], { o: '#b9731e', y: '#ffd84a' }, 1, 1);
      r(c, 6, 5, 2, 1, '#fff3a8');
    }
    c.restore();
    tex.add(id, 0, i * TILE, 0, TILE, TILE);
  });
  tex.refresh();
}

const ICE = { hi: '#ffffff', l: '#e8fbff', m: '#bfeaf7', d: '#8fd2ea', dd: '#5fa8d0', line: '#3d6fa0' };

/** Ice brick wall block spanning [x, x+w) x [y, y+h) in pixels. */
function iceWall(c: Ctx, x: number, y: number, w: number, h: number) {
  r(c, x, y, w, h, ICE.m);
  r(c, x, y, w, 2, ICE.hi);
  for (let row = 0, yy = y + 2; yy < y + h; row++, yy += 8) {
    r(c, x, yy + 6 > y + h ? y + h - 1 : yy + 6, w, 1, ICE.dd);
    for (let xx = x + (row % 2 ? 4 : 0); xx < x + w; xx += 8) r(c, xx, yy, 1, Math.min(6, y + h - yy), ICE.dd);
    for (let xx = x + 1 + (row % 2 ? 4 : 0); xx < x + w; xx += 8) r(c, xx, yy + 1, 3, 1, ICE.l);
  }
  r(c, x, y + h - 2, w, 2, ICE.d);
  r(c, x, y, 1, h, ICE.l);
  r(c, x + w - 1, y, 1, h, ICE.dd);
}

function iceTower(c: Ctx, x: number, top: number) {
  iceWall(c, x, top + 12, 16, 64 - top - 12);
  r(c, x - 1, top + 10, 18, 3, ICE.line); r(c, x, top + 11, 16, 1, ICE.hi);
  for (let i = 0; i < 9; i++) r(c, x + 8 - i, top + 10 - i * 1, i * 2, 1, i % 2 ? '#5fa8d0' : '#7fc1e0');
  r(c, x + 7, top, 2, 4, ICE.line);
  r(c, x + 9, top, 4, 3, '#e0524a');
  r(c, x + 5, top + 22, 6, 8, ICE.line); r(c, x + 6, top + 23, 4, 6, '#6fa0e8'); r(c, x + 6, top + 23, 4, 1, '#bcd6ff');
}

/** Palace textures 'palast0'..'palast3', 5x4 tiles (80x64). Stage 0 is just the building site. */
export function makePalace(scene: Phaser.Scene) {
  for (let stage = 0; stage <= 3; stage++) {
    const key = `palast${stage}`;
    if (scene.textures.exists(key)) continue;
    const tex = scene.textures.createCanvas(key, 80, 64)!;
    const c = tex.getContext();
    if (stage === 0) {
      c.fillStyle = 'rgba(190,234,247,0.55)';
      c.fillRect(2, 2, 76, 60);
      c.strokeStyle = '#ffffff'; c.lineWidth = 2; c.setLineDash([6, 4]);
      c.strokeRect(3, 3, 74, 58);
      c.setLineDash([]);
      // big snowflake in the middle
      c.strokeStyle = '#5fa8d0'; c.lineWidth = 2;
      for (let a = 0; a < 6; a++) {
        const ang = (a * Math.PI) / 3;
        c.beginPath(); c.moveTo(40, 32); c.lineTo(40 + Math.cos(ang) * 14, 32 + Math.sin(ang) * 14); c.stroke();
        c.beginPath(); c.moveTo(40 + Math.cos(ang) * 8, 32 + Math.sin(ang) * 8);
        c.lineTo(40 + Math.cos(ang + 0.6) * 12, 32 + Math.sin(ang + 0.6) * 12); c.stroke();
      }
      for (const [x, y] of [[12, 12], [64, 14], [14, 50], [66, 48]]) { r(c, x, y, 1, 5, '#ffffff'); r(c, x - 2, y + 2, 5, 1, '#ffffff'); }
    }
    if (stage >= 1) {
      iceWall(c, 4, stage === 1 ? 36 : 20, 72, stage === 1 ? 28 : 44);
      if (stage === 1) {
        for (let x = 4; x < 76; x += 12) { r(c, x, 33, 8, 3, ICE.hi); r(c, x, 35, 8, 1, ICE.d); }
      }
    }
    if (stage >= 2) {
      for (let x = 4; x < 76; x += 12) { r(c, x, 15, 8, 5, ICE.m); r(c, x, 15, 8, 1, ICE.hi); r(c, x + 7, 15, 1, 5, ICE.dd); }
      for (const x of [18, 54]) {
        r(c, x - 1, 28, 12, 12, ICE.line); r(c, x, 29, 10, 10, '#6fa0e8'); r(c, x, 29, 10, 3, '#bcd6ff');
        r(c, x + 4, 29, 2, 10, ICE.line); r(c, x, 33, 10, 1, ICE.line);
      }
    }
    if (stage >= 3) {
      iceTower(c, 0, 0);
      iceTower(c, 64, 0);
      // central gate (door tile = x 32..48)
      r(c, 30, 40, 20, 24, ICE.line);
      r(c, 32, 44, 16, 20, '#ffe98a'); r(c, 34, 42, 12, 4, '#ffe98a'); r(c, 36, 40, 8, 3, ICE.line);
      r(c, 34, 44, 12, 20, '#fff3b0');
      r(c, 36, 38, 8, 2, ICE.hi);
      // flag
      r(c, 39, 6, 2, 16, ICE.line); r(c, 41, 6, 9, 6, '#e0524a'); r(c, 41, 6, 9, 1, '#ff8a80');
    }
    tex.refresh();
  }
}

// ---------------- minigame art ----------------

/** Textures for the swimming minigame: 'fisch' (faces right), 'ring' (swim ring). */
export function makeSwimArt(scene: Phaser.Scene) {
  if (scene.textures.exists('fisch')) return;
  const f = scene.textures.createCanvas('fisch', 16, 16)!;
  const fc = f.getContext();
  pixels(fc, [
    '..........',
    '....ooo...',
    '.f.ooooo..',
    'fffoooooo.',
    'fffoooowo.',
    '.f.ooooooo',
    '...ooooo..',
    '....lll...',
  ], { o: '#f2873c', l: '#ffc27a', f: '#d65a2a', w: '#ffffff' }, 3, 4);
  r(fc, 10, 8, 1, 1, '#2b2135');
  r(fc, 7, 6, 2, 1, '#ffb066');
  f.refresh();

  const t = scene.textures.createCanvas('ring', 16, 16)!;
  const c = t.getContext();
  c.lineWidth = 3;
  c.strokeStyle = '#2b2135'; c.beginPath(); c.arc(8, 8, 5.5, 0, Math.PI * 2); c.stroke();
  c.lineWidth = 2;
  c.strokeStyle = '#ff6b4a'; c.beginPath(); c.arc(8, 8, 5.5, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = '#ffffff'; c.beginPath(); c.arc(8, 8, 5.5, 0.3, 1.2); c.stroke();
  c.beginPath(); c.arc(8, 8, 5.5, Math.PI + 0.3, Math.PI + 1.2); c.stroke();
  t.refresh();
}

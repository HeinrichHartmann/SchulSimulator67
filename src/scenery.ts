import type Phaser from 'phaser';
import { TILE, TILE_BY_CHAR } from './art';
import type { MapDef } from './maps';

// Between ground and furniture. All details are derived from existing tiles.
export function decorate(scene: Phaser.Scene, map: MapDef) {
  const g = scene.add.graphics();
  const { rows } = map;
  const hall = map.floor === ',';
  const navy = 0x353050;
  const gold = 0xffce64;
  const rect = (x: number, y: number, w: number, h: number, color: number, alpha = 1) =>
    g.fillStyle(color, alpha).fillRect(x, y, w, h);

  rows.forEach((row, j) => [...row].forEach((tile, i) => {
    const x = i * TILE, y = j * TILE;
    const last = rows.length - 1;
    if (hall && j > 0 && j < last && tile !== '#') {
      // Inlaid border and alternating cream squares.
      if ((i + j) % 2) rect(x + 1, y + 1, 14, 14, 0xe8ae78, 0.14);
      if (j === Math.floor(last / 2) && (i === 5 || i === row.length - 6)) {
        // Compass roses in the floor mosaic.
        for (let k = -13; k <= 13; k++) {
          const radius = Math.abs(k);
          const reach = Math.max(13 - 2 * radius, Math.floor((13 - radius) / 2));
          rect(x + 7 - reach, y + 7 + k, reach * 2 + 1, 1, 0x73b6ad);
          if (radius <= 5) rect(x + 2 + radius, y + 7 + k, 11 - radius * 2, 1, gold);
        }
        for (const dx of [-8, 8]) for (const dy of [-8, 8]) rect(x + 6 + dx, y + 6 + dy, 3, 3, 0xe5ab61);
      }
      for (const [offset, size, color] of [[0, 5, 0x46868c], [1, 3, 0x7ac7b8], [6, 1, 0xd99757]]) {
        if (j === 1 || j === last - 1) rect(x, y + (j === 1 ? offset : 16 - offset - size), 16, size, color);
        if (i === 1 || i === row.length - 2) rect(x + (i === 1 ? offset : 16 - offset - size), y, size, 16, color);
      }
      if (rows[j - 1][i] === 'D' || rows[j + 1][i] === 'D') {
        const top = y + (j === 1 ? 0 : 7);
        rect(x - 1, top, 18, 9, 0x993e49);
        rect(x, top + 1, 16, 7, 0xe86451);
        rect(x + 1, top + 3, 14, 1, gold);
        rect(x + 1, top + 5, 14, 1, gold);
      }
    }
    if (tile === '#' && j > 0 && j < last && (i === 0 || i === row.length - 1)) {
      rect(x, y, 16, 16, 0x435173);
      rect(x + (i ? 1 : 13), y, 2, 16, 0x7483a0);
      rect(x + (i ? 0 : 15), y, 1, 16, navy);
    }
    if (hall && tile === '#' && j === 0 && i > 0 && i < row.length - 1) {
      // Paper bunting along the corridor.
      const color = [0xec6b59, gold, 0x48afa3, 0x7486d5][i % 4];
      const top = 4 + i % 2;
      rect(x, top, 16, 1, 0x926056);
      for (let k = 0; k < 4; k++) rect(x + 4 + k, top + k, 8 - k * 2, 1, color);
    }
    if (j === 0) {
      rect(x, 16, 16, 5, navy, 0.09);
      rect(x, 16, 16, 2, navy, 0.12);
    }
    if (tile === 'B' && row[i - 1] !== 'B' && row.startsWith('BBBB', i)) {
      // Write across the whole blackboard rather than repeating each cell.
      const chalk = ['111000000111000000000010111','001000100100001110000110001',
        '010001110111000000000010111','010000100001001110000010100','010000000111000000000010111'];
      chalk.forEach((line, dy) => [...line].forEach((bit, dx) => {
        if (bit === '1') rect(x + 18 + dx, y + 6 + dy, 1, 1, 0xfffbe2);
      }));
    }
    if (tile === 'W' && map.floor !== ':') {
      for (let k = 0; k < 32; k++) {
        const left = x + 2 + Math.floor(k / 3);
        const alpha = (32 - k) / 85;
        for (const dx of [0, 7]) rect(left + dx, y + 16 + k, 5, 1, 0xfffece, alpha);
      }
    }
    const def = TILE_BY_CHAR.get(tile);
    if (def?.kind === 'object' && def.solid) {
      rect(x + 2, y + 11, 14, 6, navy, 0.12);
      rect(x + 3, y + 13, 11, 3, navy, 0.16);
    }
  }));
}

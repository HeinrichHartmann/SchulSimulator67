// Pathfinder check for the swimming minigame levels (public/minigames/schwimmen.json).
// Prints per level: reachability, shortest tour (start -> all rings), estimated seconds, free swim lanes for fish.
import { readFileSync } from 'node:fs';

const SPEED = 3.2; // keep in sync with src/SwimScene.ts
const def = JSON.parse(readFileSync(new URL('../public/minigames/schwimmen.json', import.meta.url)));

const bfs = (rows, s) => {
  const dist = new Map([[s.join(), 0]]);
  const q = [s];
  while (q.length) {
    const [x, y] = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = [x + dx, y + dy];
      if (rows[n[1]]?.[n[0]] && rows[n[1]][n[0]] !== '#' && !dist.has(n.join())) {
        dist.set(n.join(), dist.get(`${x},${y}`) + 1);
        q.push(n);
      }
    }
  }
  return dist;
};
const perms = (a) => (a.length < 2 ? [a] : a.flatMap((v, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [v, ...p])));
/** Straight runs of open cells (length >= min) where a fish can patrol. */
export const lanes = (rows, min = 5) => {
  const out = [];
  const open = (x, y) => rows[y]?.[x] && rows[y][x] !== '#';
  for (let y = 0; y < rows.length; y++) {
    for (let x = 0; x < rows[0].length; x++) {
      if (open(x, y) && !open(x - 1, y)) { let n = 0; while (open(x + n, y)) n++; if (n >= min) out.push({ x, y, len: n, dir: 'h' }); }
      if (open(x, y) && !open(x, y - 1)) { let n = 0; while (open(x, y + n)) n++; if (n >= min) out.push({ x, y, len: n, dir: 'v' }); }
    }
  }
  return out;
};

let bad = 0;
def.levels.forEach((lv, i) => {
  const rows = lv.rows;
  const find = (ch) => rows.flatMap((r, y) => [...r].flatMap((c, x) => (c === ch ? [[x, y]] : [])));
  const [s] = find('S');
  const rings = find('R');
  const from = new Map([[s.join(), bfs(rows, s)], ...rings.map((r) => [r.join(), bfs(rows, r)])]);
  const ok = rings.every((r) => from.get(s.join()).has(r.join()));
  let best = Infinity;
  if (ok) for (const p of perms(rings)) best = Math.min(best, [s, ...p].slice(1).reduce((a, r, k) => a + from.get([s, ...p][k].join()).get(r.join()), 0));
  const secs = (best / SPEED) * 1.25; // ~25% for corners and wiggling
  const ln = lanes(rows);
  // every open cell must belong to a fully open 2x2 block, so a fish can always be passed
  const isOpen = (x, y) => rows[y]?.[x] && rows[y][x] !== '#';
  const wide = rows.every((r, y) => [...r].every((c, x) => c === '#' || [[0, 0], [-1, 0], [0, -1], [-1, -1]].some(([ox, oy]) => isOpen(x + ox, y + oy) && isOpen(x + ox + 1, y + oy) && isOpen(x + ox, y + oy + 1) && isOpen(x + ox + 1, y + oy + 1))));
  const fine = wide && ok && secs < def.air * 0.85 && secs > def.air * 0.4 && ln.length >= 3;
  if (!fine) bad++;
  console.log(`${fine ? 'OK ' : 'BAD'} level ${i} "${lv.name}": rings ${rings.length}, reachable ${ok}, all paths 2 wide ${wide}, tour ${best} cells, ~${secs.toFixed(1)}s of ${def.air}s air, ${ln.length} fish lanes, fish ${lv.fish ?? 0}`);
});
process.exit(bad ? 1 : 0);

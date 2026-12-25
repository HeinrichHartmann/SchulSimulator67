// Gallery run: visits every map, the key dialogues and the swimming minigame once and saves
// a PNG screenshot plus the ASCII describe() text for each into tests/gallery/ (gitignored).
// Usage: npm run gallery [-- filter]   (filter: only shots whose name contains it)
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { Session } from '../tests/lib/browser.mjs';

const OUT = new URL('../tests/gallery/', import.meta.url).pathname;
const filter = process.argv[2] ?? '';
const t0 = Date.now();
if (!filter) rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const s = await Session.open();
let n = 0;
async function shot(name, ...cmds) {
  if (!name.includes(filter)) return;
  for (const c of cmds) await s.run(c);
  await new Promise((r) => setTimeout(r, 250)); // let tweens/banners settle a bit
  await s.screenshot(`${OUT}${name}.png`);
  writeFileSync(`${OUT}${name}.txt`, (await s.describe()) + '\n');
  n++;
  console.log(`  ${name}`);
}
const setup = (m) => `setup ${JSON.stringify(m)}`;

// every map, entered where its first incoming door puts you
const ids = await s.call('maps');
const defs = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await s.call('mapDef', id)])));
const world = await s.eval(`game.cache.json.get('world')`);
let i = 0;
for (const id of ids) {
  const into = ids.flatMap((o) => defs[o].exits.filter((e) => e.to === id))[0];
  const at = id === world.start.map ? { x: world.start.x, y: world.start.y, face: world.start.face } : { x: into.tx, y: into.ty, face: into.face };
  await shot(`${String(++i).padStart(2, '0')}-map-${id}`, setup({ map: id, ...at, flags: id === 'eispalast' ? ['palast_betreten'] : [] }));
}

// dialogues and mission 1
await shot('20-intro', setup({ map: 'eg_mathe', x: 3, y: 4, face: 'up', talk: 'intro' }));
await shot('21-dialog-choices', setup({ map: 'eg_mathe', x: 8, y: 2, face: 'up' }), 'interact');
await shot('22-eisblock-found', setup({ map: 'eg_lehrerzimmer', x: 8, y: 2, face: 'up', flags: ['erlaubnis'] }), 'interact', 'advance');
await shot('23-bag', setup({ map: 'eg_flur', x: 10, y: 5, flags: ['erlaubnis'], items: { eisblock: 3, stern: 2 } }), 'bag');
for (const st of [0, 1, 2, 3]) {
  const flags = ['erlaubnis', 'found_lehrerzimmer', 'found_sekretariat', 'found_direktion', ...[1, 2, 3].slice(0, st).map((k) => `palast_${k}`)];
  await shot(`2${4 + st}-palace-stage${st}`, setup({ map: 'schulhof', x: 12, y: 12, face: 'down', flags, items: { eisblock: 3 - st } }));
}
await shot('28-palace-welcome', setup({ map: 'eispalast', x: 6, y: 6, face: 'up', flags: ['palast_1', 'palast_2', 'palast_3'], enter: true }));

// chase: following through a door, trail lost
await shot('40-chase-hall', setup({ map: 'eg_flur', x: 12, y: 5 }), 'chase-freeze on', 'chase-start', 'chase-place 8 5');
await shot('41-chase-yard', 'goto eg_flur 11 7 down', 'chase-place 11 3', 'step down', 'step down 2', 'chase-tick 1400');
await shot('42-chase-lost', setup({ map: 'eg_flur', x: 13, y: 1, face: 'up' }), 'chase-freeze on', 'chase-start', 'step up', 'chase-tick 1500');
await s.run('chase-stop');

// swimming minigame
await shot('30-swim-npc', setup({ map: 'schwimmbad', x: 18, y: 8, face: 'right' }), 'interact');
await shot('31-swim-start', setup({ map: 'schwimmbad', x: 5, y: 9, face: 'up' }), 'swim-start 0');
await shot('32-swim-diving', 'swim-go', 'swim-rings 1');
await shot('33-swim-over', 'swim-rings');
await shot('34-swim-result', 'swim-close');

if (s.errors.length) console.error('page errors:\n  ' + s.errors.join('\n  '));
await s.close();
console.log(`${n} shots in ${OUT} (${Date.now() - t0} ms)`);

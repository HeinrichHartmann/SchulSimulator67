// Game tests on the text layer (window.__game, src/debug.ts) in headless Chrome.
// Needs the Vite dev server on http://localhost:5173. Run: npm test (docs/testing.md).
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from './lib/browser.mjs';

let s;
before(async () => { s = await Session.open(); });
after(async () => {
  if (s?.errors.length) console.error('page errors:', s.errors);
  await s?.close();
});

const maps = () => s.call('maps');
const dlg = async () => (await s.info()).dialog;

describe('maps', () => {
  test('every map loads, player can be teleported in, ASCII render is complete', async () => {
    for (const id of await maps()) {
      const def = await s.call('mapDef', id);
      // first walkable tile of the map
      let spot = null;
      for (let y = 0; y < def.rows.length && !spot; y++) {
        for (let x = 0; x < def.rows[y].length && !spot; x++) {
          const t = await s.call('tile', id, x, y);
          if (!t.solid && !t.npc && !def.exits.some((e) => e.x === x && e.y === y)) spot = { x, y };
        }
      }
      assert.ok(spot, `${id}: no walkable tile`);
      await s.setup({ map: id, ...spot });
      const info = await s.info();
      assert.equal(info.map, id);
      assert.deepEqual([info.x, info.y], [spot.x, spot.y]);
      assert.equal(info.room, def.name, `${id}: room banner`);
      const text = await s.describe();
      assert.match(text, new RegExp(`== WORLD: ${id} `));
      assert.match(text, /@ {2}\(/, `${id}: player in legend`);
      assert.equal(text.split('\n').filter((l) => /^ *\d+ \S/.test(l)).length, def.rows.length, `${id}: one text row per map row`);
      for (const n of def.npcs) assert.ok(text.includes(n.name), `${id}: NPC ${n.name} listed`);
      for (const e of def.exits) assert.ok(text.includes(`-> ${e.to} (${e.tx},${e.ty})`), `${id}: exit to ${e.to} listed`);
      if (def.site) assert.match(text, /Bauplatz Eispalast/);
    }
  });

  test('every exit tile is walkable and leads to a valid, walkable arrival tile', async () => {
    // palace built, so the conditional palace exit/door count as open
    await s.setup({ map: 'schulhof', x: 12, y: 8, flags: ['palast_1', 'palast_2', 'palast_3'] });
    const ids = await maps();
    for (const id of ids) {
      const def = await s.call('mapDef', id);
      for (const e of def.exits) {
        const where = `${id} (${e.x},${e.y}) -> ${e.to} (${e.tx},${e.ty})`;
        assert.ok(ids.includes(e.to), `${where}: unknown target map`);
        const from = await s.call('tile', id, e.x, e.y);
        assert.ok(from.inside && !from.solid, `${where}: exit tile not walkable (${from.name})`);
        const to = await s.call('tile', e.to, e.tx, e.ty);
        assert.ok(to.inside, `${where}: arrival outside the map`);
        assert.ok(!to.solid && !to.npc, `${where}: arrival blocked (${to.name}${to.npc ? ', ' + to.npc : ''})`);
        const tdef = await s.call('mapDef', e.to);
        assert.ok(!tdef.exits.some((x) => x.x === e.tx && x.y === e.ty), `${where}: arrival is itself an exit`);
      }
    }
  });

  test('walking through a door changes the map (mechanical step)', async () => {
    await s.setup({ map: 'eg_mathe', x: 7, y: 8, face: 'down' });
    await s.run('step down');
    const i = await s.info();
    assert.equal(i.map, 'eg_flur');
    assert.deepEqual([i.x, i.y], [6, 1]);
  });

  test('walls block movement', async () => {
    await s.setup({ map: 'eg_mathe', x: 1, y: 1, face: 'down' });
    await s.run('step up');
    const i = await s.info();
    assert.deepEqual([i.x, i.y, i.face], [1, 1, 'up']);
  });
});

describe('story data', () => {
  test('every dialogue node referenced by maps and story exists', async () => {
    const nodes = new Set(await s.call('nodes'));
    const missing = [];
    const check = (id, where) => { if (id && !nodes.has(id)) missing.push(`${id} (${where})`); };
    for (const id of await maps()) {
      const def = await s.call('mapDef', id);
      for (const n of def.npcs) for (const r of n.talk ?? []) check(r.node, `${id} npc ${n.name}`);
      for (const t of def.things ?? []) for (const r of t.talk) check(r.node, `${id} thing ${t.x},${t.y}`);
      for (const r of def.enter ?? []) check(r.node, `${id} enter`);
    }
    for (const id of nodes) {
      const n = await s.call('node', id);
      check(n.next, `${id}.next`);
      for (const c of n.choices ?? []) check(c.next, `${id} choice`);
    }
    for (const n of [1, 2, 3]) check(`bau_${n}`, 'WorldScene build');
    check('bau_kein', 'WorldScene build');
    for (const n of [0, 1, 2, 3]) check(`play_schwimmen_${n}`, 'minigame result');
    for (const [id, c] of Object.entries(await s.eval(`game.cache.json.get('verfolgung').verfolgungen`))) {
      check(c.sicher.node, `${id} sicher`);
      check(c.erwischt.node, `${id} erwischt`);
      const ids = await maps();
      for (const z of c.zuflucht) assert.ok(ids.includes(z.map), `${id} zuflucht: ${z.map}`);
    }
    assert.deepEqual(missing, []);
  });
});

describe('mission 1: Der Eispalast', () => {
  test('intro plays at the start position', async () => {
    await s.setup({ map: 'eg_mathe', x: 3, y: 4, face: 'up', talk: 'intro' });
    const d = await dlg();
    assert.equal(d.speaker, 'Du');
    assert.match(d.line, /Mathestunde/);
    await s.run('skip');
    assert.equal(await dlg(), null);
  });

  test('end to end: erlaubnis -> three Eisblöcke -> palace -> enter', async () => {
    await s.setup({ map: 'eg_mathe', x: 8, y: 2, face: 'up' });
    assert.match((await s.info()).mission.text, /Frau Zahl/);
    await s.run('interact');
    assert.equal((await dlg()).choices.length, 3);
    await s.run('choose 1');
    assert.match((await dlg()).line, /Klo/);
    await s.run('skip');
    let i = await s.info();
    assert.ok(i.flags.includes('erlaubnis'));
    assert.match(i.mission.text, /Eisblöcke.*\(0\/3\)/);

    // Eisblöcke: Lehrerzimmer (Kaffeemaschine 8,1), Sekretariat (Pult 6,1), Direktion (Regal 1,1)
    for (const [map, x, y, face] of [['eg_lehrerzimmer', 8, 2, 'up'], ['eg_sekretariat', 6, 2, 'up'], ['eg_direktion', 1, 2, 'up']]) {
      await s.run(`goto ${map} ${x} ${y} ${face}`);
      assert.equal((await s.info()).target, 'Untersuchen', `${map}: target label`);
      await s.run('interact');
      assert.match((await s.describe()), /Eisblock|Eis/);
      await s.run('skip');
    }
    i = await s.info();
    assert.equal(i.items.eisblock, 3);
    assert.match(i.mission.text, /Eispalast.*\(0\/3\)/);
    assert.match(await s.describe(), /Rucksack: .*x3/);

    // second look finds nothing new
    await s.run('goto eg_direktion 1 2 up');
    await s.run('interact');
    await s.run('skip');
    assert.equal((await s.info()).items.eisblock, 3);

    // build on the meadow (site 10,13 5x4), standing above it facing down
    await s.run('goto schulhof 12 12 down');
    assert.equal((await s.info()).target, 'Bauen');
    for (const stage of [1, 2, 3]) {
      await s.run('interact');
      await s.run('skip');
      i = await s.info();
      assert.equal(i.palace, stage);
      assert.equal(i.items.eisblock, 3 - stage);
    }
    assert.match(await s.describe(), /Stufe 3\/3/);
    assert.match(i.mission.text, /hinein/);

    // walk through the palace door (12,16) from below
    await s.run('goto schulhof 12 17 up');
    await s.run('step up');
    i = await s.info();
    assert.equal(i.map, 'eispalast');
    assert.match(i.dialog.line, /Eispalast/);
    const seen = await s.run('skip');
    assert.match(seen, /Flocke: /);
    i = await s.info();
    assert.ok(i.flags.includes('palast_betreten'));
    assert.equal(i.mission.done, true);
  });

  test('palace door stays closed before stage 3; building without blocks', async () => {
    await s.setup({ map: 'schulhof', x: 12, y: 17, face: 'up', flags: ['palast_1'] });
    await s.run('step up');
    assert.equal((await s.info()).map, 'schulhof');
    await s.run('goto schulhof 12 12 down');
    await s.run('interact');
    assert.match((await dlg()).line, /Eispalast entstehen/);
  });
});

describe('minigame: schwimmen', () => {
  test('pool tile starts the dive; 3 rings by teleport; result gives 3 stars', async () => {
    await s.setup({ map: 'schwimmbad', x: 5, y: 9, face: 'up' });
    assert.equal((await s.info()).target, 'Springen');
    await s.run('interact');
    let i = await s.info();
    assert.equal(i.scene, 'swim');
    assert.equal(i.swim.phase, 'ready');
    assert.match(await s.describe(), /== MINISPIEL schwimmen: Level \d/);
    await s.run('swim-rings');
    i = await s.info();
    assert.equal(i.swim.rings, 3);
    assert.equal(i.swim.phase, 'over');
    assert.match(i.swim.banner, /3 von 3/);
    await s.run('swim-close');
    i = await s.info();
    assert.equal(i.scene, 'world');
    assert.equal(i.dialog.speaker, 'Herr Platsch');
    assert.equal(i.stars, 3);
    await s.run('skip');
    assert.match(await s.describe(), /Sterne: 3/);
  });

  test('every level renders and the forced level is used', async () => {
    const def = await s.eval(`game.cache.json.get('mini:schwimmen')`);
    for (let n = 0; n < def.levels.length; n++) {
      await s.setup({ map: 'schwimmbad', x: 5, y: 9, face: 'up' });
      await s.run(`swim-start ${n}`);
      const text = await s.describe();
      assert.match(text, new RegExp(`Level ${n} "${def.levels[n].name}"`));
      assert.equal((text.match(/R/g) ?? []).length >= 3, true);
    }
    await s.setup({ map: 'schwimmbad', x: 5, y: 9 });
  });

  test('completeMinigame shortcut and stars add up', async () => {
    await s.setup({ map: 'schwimmbad', x: 5, y: 9, face: 'up', items: { stern: 4 } });
    await s.run('complete schwimmen 2');
    await s.run('skip');
    assert.equal((await s.info()).stars, 6);
  });
});

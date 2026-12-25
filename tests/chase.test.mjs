// Chase in the real game (needs the dev server, see docs/testing.md). Rules: chase.unit.test.mjs.
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { Session } from './lib/browser.mjs';

let s;
before(async () => { s = await Session.open(); });
after(async () => { await s?.close(); });

const DOOR = { map: 'eg_mathe', x: 7, y: 8, face: 'down' };
const HALL = { map: 'eg_flur', x: 6, y: 6, face: 'down' };
/** Leave the classroom through the door with a frozen chase clock. */
const sneakOut = async (m = {}) => {
  await s.setup({ ...DOOR, ...m });
  await s.run('chase-freeze on');
  await s.run('step down');
  return s.info();
};
const until = (expr) => s.eval(`window.__game.waitFor(() => ${expr}, 3000, ${JSON.stringify(expr)})`);

describe('chase: Frau Zahl', () => {
  test('leaving without permission: call, delay, then she appears at the door', async () => {
    let i = await sneakOut();
    assert.equal(i.map, 'eg_flur');
    assert.equal(i.chase.phase, 'arriving');
    assert.equal(i.dialog, null, 'no dialogue box, the player keeps running');
    assert.match(await s.describe(), /Sprechblase: Hey, hau nicht ab/);
    await s.run('step down 3');
    await s.run(`chase-tick ${await s.eval(`game.cache.json.get('verfolgung').config.startMs`)}`);
    i = await s.info();
    assert.equal(i.chase.phase, 'following');
    assert.deepEqual([i.chase.chaser.x, i.chase.chaser.y], [6, 1]);
    assert.deepEqual(i.chaseHud, { text: 'Frau Zahl verfolgt dich!', level: 5 });
    assert.match(await s.describe(), /& {2}\(6,1\) Frau Zahl/);
  });

  test('permission counts for one exit; back in class it has to be asked for again', async () => {
    await s.setup({ map: 'eg_mathe', x: 8, y: 2, face: 'up' });
    await s.run('interact');
    await s.run('choose 1');
    await s.run('skip');
    await s.run('goto eg_mathe 7 8 down');
    await s.run('step down');
    let i = await s.info();
    assert.equal(i.map, 'eg_flur');
    assert.equal(i.chase, null);
    assert.ok(i.flags.includes('erlaubnis'), 'mission progress stays');

    await s.run('step up'); // back into the classroom
    assert.equal((await s.info()).map, 'eg_mathe');
    await s.run('chase-freeze on');
    await s.run('step down');
    assert.equal((await s.info()).chase?.phase, 'arriving', 'second exit without asking');

    await s.run('step up');
    await s.run('skip');
    await s.run('goto eg_mathe 8 2 up');
    await s.run('interact'); // "Du darfst raus"
    await s.run('skip');
    await s.run('goto eg_mathe 7 8 down');
    await s.run('step down');
    i = await s.info();
    assert.equal(i.map, 'eg_flur');
    assert.equal(i.chase, null, 'asked again');
  });

  test('caught: speech, back in class, nothing lost, and the chase is available again', async () => {
    const before = await sneakOut({ flags: ['erlaubnis', 'found_direktion'], items: { eisblock: 1, stern: 2 } });
    await s.run('step down');
    await s.run('chase-place 6 1');
    await s.run('chase-tick 1000');
    let i = await s.info();
    assert.equal(i.chase.phase, 'caught');
    assert.equal(i.dialog.speaker, 'Frau Zahl');
    const speech = await s.run('skip');
    assert.match(speech, /Malaufgaben/);
    await until(`__game.info().map === 'eg_mathe'`);
    await s.run('wait 300');
    i = await s.info();
    assert.deepEqual([i.x, i.y], [3, 4]);
    assert.equal(i.chase, null);
    assert.equal(i.chaseHud, null);
    for (const k of ['flags', 'items', 'stars', 'mission']) assert.deepEqual(i[k], before[k], k);
    await s.run('goto eg_mathe 8 2 up');
    assert.equal(i.dialog, null);
    assert.equal((await s.info()).target, 'Sprechen', 'Frau Zahl is back');

    await s.run('goto eg_mathe 7 8 down');
    await s.run('step down');
    assert.equal((await s.info()).chase?.phase, 'arriving');
  });

  test('standing still gets caught in real time', async () => {
    await s.setup(DOOR);
    await s.run('step down');
    await until(`__game.info().dialog?.speaker === 'Frau Zahl'`);
  });

  /** The hall with a frozen chase in which she stands at x,y; player at the given spot. */
  const chasedInHall = async (player, x, y) => {
    await s.setup({ map: 'eg_flur', ...player });
    await s.run('chase-freeze on');
    await s.run('chase-start');
    await s.run(`chase-place ${x} ${y}`);
  };

  test('two rooms ahead: she searches, the meter drains, "Entwischt!", counts as mission step 1', async () => {
    await sneakOut();
    await s.run('goto eg_flur 9 1 up');
    await s.run('step up');
    let i = await s.info();
    assert.equal(i.map, 'eg_sekretariat');
    assert.equal(i.chase.phase, 'lost');
    assert.match(i.chaseHud.text, /Abgehängt/);
    assert.doesNotMatch(i.mission.text, /Eisblöcke/);
    await s.run('chase-tick 2000');
    assert.ok((await s.info()).chaseHud.level < 5);
    await s.run('chase-tick 60000');
    i = await s.info();
    assert.equal(i.chase, null);
    assert.equal(i.chaseHud.text, 'Entwischt!');
    assert.match(i.mission.text, /Eisblöcke/);
    await until(`__game.info().chaseHud === null`);
  });

  test('she follows into a room, and running back to her waiting place continues the chase', async () => {
    await chasedInHall({ x: 9, y: 1, face: 'up' }, 9, 3);
    await s.run('step up');
    await s.run('chase-tick 1000');
    let i = await s.info();
    assert.equal(i.map, 'eg_sekretariat');
    assert.equal(i.chase.phase, 'following');
    assert.notDeepEqual([i.chase.chaser.x, i.chase.chaser.y], [i.x, i.y], 'free tile beside the waiting player');
    assert.equal(i.dialog, null, 'grace time');

    await chasedInHall({ x: 19, y: 1, face: 'up' }, 10, 3);
    await s.run('step up'); // stairs
    assert.equal((await s.info()).map, 'og_flur');
    await s.run('goto og_flur 14 1 up');
    await s.run('step up');
    i = await s.info();
    assert.equal(i.map, 'og_bibliothek');
    assert.equal(i.chase.waitsIn, 'og_flur');
    await s.run('step down');
    await s.run('chase-tick 50');
    i = await s.info();
    assert.equal(i.map, 'og_flur');
    assert.deepEqual([i.chase.phase, i.chase.chaser.x, i.chase.chaser.y], ['following', 19, 6]);
  });

  test('stairs: she comes up too', async () => {
    await chasedInHall({ x: 20, y: 1, face: 'up' }, 20, 4);
    await s.run('step up');
    await s.run('step up 3');
    await s.run('chase-tick 1000');
    const { map, chase } = await s.info();
    assert.equal(map, 'og_flur');
    assert.deepEqual([chase.phase, chase.chaser.x, chase.chaser.y], ['following', 20, 6]);
  });

  test('yard: both halves of the double door are one way, she never enters the palace', async () => {
    for (const flags of [[], ['palast_1', 'palast_2', 'palast_3']]) {
      await s.setup({ map: 'eg_flur', x: 10, y: 7, face: 'down', flags });
      await s.run('chase-freeze on');
      await s.run('chase-start');
      await s.run('chase-place 10 4');
      await s.run('step down');
      await s.run('goto schulhof 13 1 up');
      await s.run('step up');
      let i = await s.info();
      assert.deepEqual([i.map, i.x, i.chase.phase], ['eg_flur', 11, 'arriving']);
      await s.run('goto eg_flur 10 7 down');
      await s.run('step down');
      i = await s.info();
      assert.deepEqual([i.map, i.chase.phase], ['schulhof', 'arriving']);

      // player behind the building site: she has to stay outside of it
      await s.run('goto schulhof 12 17 down');
      for (let n = 0; n < 40 && !(i = await s.info()).dialog; n++) {
        const c = i.chase.chaser;
        assert.ok(!c || !(await s.call('tile', 'schulhof', c.x, c.y)).inSite, `in the palace: ${c?.x},${c?.y}`);
        await s.run('chase-tick 200');
      }
    }
  });

  test('caught in the yard: back in the classroom', async () => {
    await chasedInHall({ x: 11, y: 7, face: 'down' }, 11, 5);
    await s.run('step down');
    await s.run('step down 2');
    await s.run('chase-tick 3000');
    assert.equal((await s.info()).dialog.speaker, 'Frau Zahl');
    await s.run('skip');
    await until(`__game.info().map === 'eg_mathe' && !__game.info().chase`);
  });

  test('going back to class ends it peacefully', async () => {
    await sneakOut();
    await s.run('step up');
    const i = await s.info();
    assert.equal(i.map, 'eg_mathe');
    assert.equal(i.chase, null);
    assert.equal(i.chaseHud, null);
    assert.match(i.dialog.line, /da bist du ja wieder/);
  });

  test('the backpack pauses the chase', async () => {
    await s.setup(HALL);
    await s.run('chase-start zahl_klasse');
    await s.run('bag');
    const a = (await s.info()).chase;
    await s.run('wait 400');
    assert.deepEqual((await s.info()).chase, a);
    await s.run('bag');
    await until(`__game.info().chase.phase === 'following'`);
  });

  test('frozen runs are repeatable, setup forgets the chase', async () => {
    const play = async () => {
      await s.setup({ map: 'eg_flur', x: 18, y: 6 });
      await s.run('chase-freeze on');
      await s.run('chase-start zahl_klasse');
      await s.run('chase-tick 2350');
      return (await s.info()).chase;
    };
    const a = await play();
    assert.ok(a.chaser.x > 6);
    assert.deepEqual(await play(), a);
    await s.setup(HALL);
    const i = await s.info();
    assert.equal(i.chase, null);
    assert.equal(i.chaseHud, null);
  });

  test('mission 1 can be completed after sneaking out', async () => {
    await sneakOut();
    await s.run('goto eg_flur 13 1 up');
    await s.run('step up');
    await s.run('chase-tick 60000');
    for (const [map, x] of [['eg_lehrerzimmer', 8], ['eg_sekretariat', 6], ['eg_direktion', 1]]) {
      await s.run(`goto ${map} ${x} 2 up`);
      await s.run('interact');
      await s.run('skip');
    }
    await s.run('goto schulhof 12 12 down');
    for (let n = 0; n < 3; n++) {
      await s.run('interact');
      await s.run('skip');
    }
    await s.run('goto schulhof 12 17 up');
    await s.run('step up');
    await s.run('skip');
    const i = await s.info();
    assert.ok(!i.flags.includes('erlaubnis'));
    assert.equal(i.mission.done, true);
  });

  test('portrait phone: a held D-pad keeps running through both doors', async () => {
    const width = 390, height = 760, r = width * 0.17;
    await s.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
    await s.send('Emulation.setTouchEmulationEnabled', { enabled: true });
    await s.load();
    await s.setup(DOOR);
    const down = { x: 24 + r, y: height - 24 - r + r * 0.6 };
    await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [down] });
    try {
      await until(`__game.info().map === 'eg_flur' && __game.info().chase?.phase === 'following' && __game.info().y >= 4`);
      // on through the next door: steer to the yard door, then hold "down" again
      await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await s.run('chase-freeze on');
      await s.run('goto eg_flur 11 6 down');
      await s.run('chase-place 11 3');
      await s.run('chase-freeze off');
      await s.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [down] });
      await until(`__game.info().map === 'schulhof' && __game.info().chase?.phase === 'following' && __game.info().y >= 5`);
    } finally {
      if (process.env.SHOT) await s.screenshot('tests/gallery/probe/chase-phone.png');
      await s.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    }
  });

  test('no page errors', () => assert.deepEqual(s.errors, []));
});

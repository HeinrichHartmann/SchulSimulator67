// Chase rules without browser: src/chase.ts has only type imports, so Node can run it directly.
import { beforeEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { changeRoom, chaseHud, endChase, initChases, leaveMap, run, startChase, tick } from '../src/chase.ts';

const real = JSON.parse(readFileSync(new URL('../public/story/verfolgung.json', import.meta.url), 'utf8'));
// fixed numbers, so tuning the game does not break these tests
const config = { startMs: 1000, schrittMs: 200, schutzMs: 500, ankunftMinMs: 1000, ankunftMaxMs: 3000, aufgebenMs: 4000, rufMs: 2000, entwischtMs: 1000 };

/** Room from ASCII rows, '#' is solid. */
const room = (rows, x, y) => ({ player: { x, y }, blocked: (bx, by) => (rows[by]?.[bx] ?? '#') === '#' });
const open = Array(9).fill('.'.repeat(12));
const pos = () => { const { x, y } = run.chase.chaser; return [x, y]; };
const start = (x, y) => startChase('zahl_klasse', 'eg_flur', { x, y });
/** A chase in which the chaser already follows, without grace time. */
const following = (x, y) => Object.assign(start(x, y), { phase: 'following', waitMs: 0, graceMs: 0, chaser: { x, y, face: 'down', step: 0 } });

beforeEach(() => initChases({ ...real, config }));

describe('chase rules', () => {
  test('trigger: leaving the classroom without permission; the permission is used up', () => {
    const flags = (...f) => (c) => !(c?.not ?? []).some((x) => f.includes(x));
    assert.deepEqual(leaveMap('eg_mathe', flags()), { start: 'zahl_klasse', used: ['darf_raus'] });
    assert.deepEqual(leaveMap('eg_mathe', flags('darf_raus')), { start: null, used: ['darf_raus'] });
    assert.deepEqual(leaveMap('eg_flur', flags()), { start: null, used: [] });
  });

  test('she appears at the door after the start delay', () => {
    start(6, 1);
    const r = room(open, 6, 6);
    tick(950, r);
    assert.equal(run.chase.chaser, null);
    assert.equal(run.chase.phase, 'arriving');
    tick(50, r);
    assert.equal(run.chase.phase, 'following');
    assert.deepEqual(pos(), [6, 1]);
  });

  test('she appears beside a player who waits at the door', () => {
    start(6, 1);
    tick(1000, room(open, 6, 1));
    const [x, y] = pos();
    assert.equal(Math.abs(x - 6) + Math.abs(y - 1), 1);
  });

  test('free path: one tile closer per step', () => {
    following(1, 1);
    const r = room(open, 9, 5);
    for (let d = 12; d > 1; d--) {
      const [x, y] = pos();
      assert.equal(9 - x + 5 - y, d);
      tick(200, r);
    }
    assert.equal(run.chase.phase, 'following');
  });

  test('walks around an obstacle and never enters solid tiles', () => {
    const rows = ['.........', '.........', '...###...', '.........', '.........'];
    following(4, 0);
    const r = room(rows, 4, 4);
    for (let i = 0; i < 30 && run.chase.phase !== 'caught'; i++) {
      tick(200, r);
      assert.ok(!r.blocked(...pos()), `solid tile ${pos()}`);
    }
    assert.equal(run.chase.phase, 'caught');
  });

  test('stands still when nothing is free', () => {
    following(1, 1);
    tick(1000, room(['###...', '#.#...', '###...'], 5, 1));
    assert.deepEqual(pos(), [1, 1]);
    assert.equal(run.chase.stuck, true);
  });

  test('capture: chaser reaches player, player runs into chaser, next to each other is not enough', () => {
    following(1, 1);
    tick(199, room(open, 2, 1));
    assert.equal(run.chase.phase, 'following');
    tick(1, room(open, 2, 1));
    assert.equal(run.chase.phase, 'caught');
    endChase();
    following(1, 1);
    tick(10, room(open, 1, 1));
    assert.equal(run.chase.phase, 'caught');
  });

  test('no capture during grace time', () => {
    following(1, 1).graceMs = 500;
    const r = room(open, 2, 1);
    tick(450, r);
    assert.equal(run.chase.phase, 'following');
    tick(200, r);
    assert.equal(run.chase.phase, 'caught');
  });

  test('step size of the ticks does not matter', () => {
    const play = (dt) => {
      endChase();
      start(6, 1);
      for (let t = 0; t < 2400; t += dt) tick(dt, room(open, 1, 8));
      return pos();
    };
    assert.deepEqual(play(50), play(100));
    assert.deepEqual(play(50), play(10));
  });

  test('HUD: meter fills while she is coming, full while following', () => {
    assert.equal(chaseHud(), null);
    start(6, 1);
    assert.equal(chaseHud().level, 1);
    tick(1000, room(open, 6, 6));
    assert.deepEqual(chaseHud(), { text: 'Frau Zahl verfolgt dich!', level: 5 });
  });

  test('door delay grows with her distance, between minimum and maximum', () => {
    const wait = (x, y) => {
      endChase();
      following(x, y);
      changeRoom({ x: 10, y: 8 }, 'schulhof', { x: 12, y: 1 });
      assert.equal(run.chase.phase, 'arriving');
      assert.equal(run.chase.chaser, null);
      return run.chase.waitMs;
    };
    assert.equal(wait(10, 7), 1000);
    assert.equal(wait(5, 4), 9 * 200);
    assert.equal(wait(1, 1), 3000);
    tick(3000, room(open, 5, 5));
    assert.deepEqual(pos(), [12, 1]);
  });

  const YARD = { x: 10, y: 8 }, STAIRS = { x: 19, y: 0 };
  test('two rooms ahead: she loses the trail, the meter drains, she gives up', () => {
    following(9, 7);
    changeRoom(STAIRS, 'og_flur', { x: 19, y: 6 });
    changeRoom({ x: 5, y: 0 }, 'og_kunst', { x: 5, y: 8 });
    const r = room(open, 5, 8);
    assert.equal(run.chase.phase, 'lost');
    assert.equal(run.chase.waitsIn, 'og_flur');
    const levels = [];
    for (let i = 0; i < 4; i++) { levels.push(chaseHud().level); tick(1000, r); }
    assert.deepEqual(levels, [5, 4, 3, 2]);
    assert.equal(run.chase.phase, 'escaped');
  });

  test('running back into the room where she waits', () => {
    following(9, 7);
    changeRoom(STAIRS, 'og_flur', { x: 9, y: 6 });
    changeRoom({ x: 5, y: 0 }, 'og_kunst', { x: 5, y: 8 });
    tick(3000, room(open, 5, 8));
    changeRoom({ x: 5, y: 9 }, 'og_flur', { x: 5, y: 1 });
    assert.equal(chaseHud().level, 5);
    tick(50, room(open, 5, 1));
    assert.equal(run.chase.phase, 'following');
    assert.deepEqual(pos(), [9, 6]);
    assert.ok(run.chase.graceMs > 0);
  });

  test('turning back through the door, as often as you like, does not shake her off', () => {
    following(9, 1);
    for (let i = 0; i < 3; i++) {
      changeRoom(YARD, 'schulhof', { x: 12, y: 1 });
      assert.equal(run.chase.phase, 'arriving');
      changeRoom({ x: 13, y: 0 }, 'eg_flur', { x: 11, y: 7 }); // other half of the double door
      assert.equal(run.chase.phase, 'arriving');
      assert.equal(run.chase.waitMs, 1000);
    }
    tick(1000, room(open, 5, 5));
    assert.deepEqual(pos(), [11, 7]);
  });

  test('a running chase is not replaced', () => {
    const c = start(6, 1);
    assert.equal(start(1, 1), c);
  });

  test('delivered values: she is slower than the player (150 ms per tile)', () => {
    assert.ok(real.config.schrittMs > 150);
  });
});

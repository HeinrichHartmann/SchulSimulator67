// Dev-only debug / test hooks (loaded via dynamic import from main.ts when import.meta.env.DEV).
// Registers window.__game: describe() renders the current screen as ASCII text, setup()/goto()/
// interact()/choose()/... drive the game on a high level. Used by scripts/probe.mjs, the tests in
// tests/ and scripts/gallery.mjs. See docs/testing.md.
//
// Scene internals are TypeScript-private; we read them through loose casts on purpose so the game
// code does not need public getters just for testing.

import type Phaser from 'phaser';
import { TILE, TILE_BY_CHAR, type Dir } from './art';
import { buildMap, type MapDef } from './maps';
import { chaseHud, endChase, run as chaseRun, startChase } from './chase';
import { controls, EV } from './controls';
import { applyEffects, getStory, holds, missionStatus, palaceStage, state, type DialogNode } from './story';
import { SwimScene } from './SwimScene';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export interface Manifest {
  map: string;
  x: number;
  y: number;
  face?: Dir;
  flags?: string[];
  items?: Record<string, number>;
  /** dialogue node to play right after arriving */
  talk?: string;
  /** play the room's `enter` dialogue (default false: tests start quiet) */
  enter?: boolean;
}

const DIRS: Dir[] = ['up', 'down', 'left', 'right'];
const DELTA: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function install(game: Phaser.Game) {
  const world = (): Any => game.scene.getScene('world');
  const ui = (): Any => game.scene.getScene('ui');
  const swim = (): Any => game.scene.getScene('swim');
  const swimActive = () => game.scene.isActive('swim');
  const mapDef = (id: string) => game.cache.json.get(`map:${id}`) as MapDef | undefined;
  const mapIds = () => (game.cache.json.get('world') as { maps: string[] }).maps;

  async function waitFor(pred: () => boolean, timeout = 3000, what = 'condition') {
    const t0 = performance.now();
    while (!pred()) {
      if (performance.now() - t0 > timeout) throw new Error(`timeout waiting for ${what}`);
      await sleep(16);
    }
  }

  // count WorldScene.create() calls so arrive() knows when a restart really happened
  let creates = 0;
  const w0: Any = game.scene.getScene('world');
  const origCreate = w0.create;
  w0.create = function (this: Any, data: Any) { origCreate.call(this, data); creates++; };
  let swimCreates = 0;
  const s0: Any = game.scene.getScene('swim');
  const origSwimCreate = s0.create;
  s0.create = function (this: Any) { origSwimCreate.call(this); swimCreates++; };

  const ready = () => {
    const w = world();
    return (!!w?.sys?.isActive?.() || !!w?.sys?.isPaused?.()) && !!w.map && controls.uiReady && !!ui()?.boxText;
  };
  const worldIdle = () => {
    const w = world();
    return !w.moving && !w.leaving;
  };

  // ---------- text rendering ----------

  function describeWorld(): string {
    const w = world();
    const def: MapDef = w.map.def;
    const grid = def.rows.map((r) => [...r.padEnd(w.map.width, def.floor)]);
    const legend: string[] = [];
    const put = (x: number, y: number, ch: string) => { if (grid[y]?.[x] !== undefined) grid[y][x] = ch; };

    const stage = palaceStage();
    if (def.site) {
      const s = def.site;
      for (let y = s.y; y < s.y + s.h; y++) for (let x = s.x; x < s.x + s.w; x++) put(x, y, '%');
      legend.push(`%  Bauplatz Eispalast (${s.x},${s.y} ${s.w}x${s.h}), Stufe ${stage}/3`);
    }
    for (const t of def.things ?? []) {
      put(t.x, t.y, '?');
      legend.push(`?  (${t.x},${t.y}) untersuchbar -> ${w.rules(t.talk) ?? '(nichts)'}`);
    }
    for (const e of def.exits) {
      const open = holds(e.if);
      put(e.x, e.y, open ? '>' : 'x');
      legend.push(`${open ? '>' : 'x'}  (${e.x},${e.y}) Ausgang -> ${e.to} (${e.tx},${e.ty})${open ? '' : ' [zu: ' + JSON.stringify(e.if) + ']'}`);
    }
    w.npcs.forEach((n: Any, i: number) => {
      const ch = String((i + 1) % 10);
      put(n.def.x, n.def.y, ch);
      legend.push(`${ch}  (${n.def.x},${n.def.y}) ${n.def.name} [${n.def.look}]${n.def.talk ? ' -> ' + (w.rules(n.def.talk) ?? '-') : ''}`);
    });
    const ch = chaseRun.chase;
    if (ch?.chaser) {
      put(ch.chaser.x, ch.chaser.y, '&');
      legend.unshift(`&  (${ch.chaser.x},${ch.chaser.y}) ${ch.def.verfolger.name} verfolgt dich, Blick ${ch.chaser.face}`);
    }
    if (ch?.phase === 'lost') legend.unshift(`   ${ch.def.verfolger.name} sucht dich in ${ch.waitsIn}, gibt auf in ${ch.giveUpMs} ms`);
    put(w.tx, w.ty, '@');
    legend.unshift(`@  (${w.tx},${w.ty}) Du, Blick ${w.face}`);
    if (def.play) legend.push(`${def.play.tile}  Minispiel "${def.play.id}" (${def.play.label}) wenn man darauf schaut`);
    const used = new Set(def.rows.join(''));
    const tiles = [...used].map((c) => `${c}=${TILE_BY_CHAR.get(c)?.name ?? '?'}${TILE_BY_CHAR.get(c)?.solid ? '*' : ''}`).join(' ');

    const ruler = (n: number) => '    ' + Array.from({ length: n }, (_, i) => String(i % 10)).join('');
    const tens = '    ' + Array.from({ length: w.map.width }, (_, i) => (i % 10 === 0 ? String(Math.floor(i / 10)) : ' ')).join('');
    const lines = [
      `== WORLD: ${def.id} "${def.name}" (${w.map.width}x${w.map.height})`,
      w.map.width > 10 ? tens : '',
      ruler(w.map.width),
      ...grid.map((r, y) => String(y).padStart(3) + ' ' + r.join('')),
      '-- Legende:',
      ...legend.map((l) => '  ' + l),
      `  Kacheln (* = fest): ${tiles}`,
    ].filter((l) => l !== '');
    return lines.join('\n');
  }

  function describeSwim(): string {
    const s = swim();
    const grid = s.rows.map((r: string) => [...r].map((c) => (c === '#' ? '#' : '.')));
    const put = (x: number, y: number, ch: string) => { if (grid[y]?.[x] !== undefined) grid[y][x] = ch; };
    for (const r of s.rings) if (!r.got) put(Math.floor(r.x), Math.floor(r.y), 'R');
    for (const f of s.fish) put(Math.floor(f.x), Math.floor(f.y), 'f');
    put(Math.floor(s.px), Math.floor(s.py), '@');
    const level = s.def.levels.find((l: Any) => l.rows === s.rows);
    const got = s.rings.filter((r: Any) => r.got).length;
    return [
      `== MINISPIEL schwimmen: Level ${s.def.levels.indexOf(level)} "${level?.name}"`,
      `phase: ${s.phase}   Luft: ${s.air.toFixed(1)}/${s.def.air}s   Ringe: ${got}/${s.rings.length}`,
      `banner: ${JSON.stringify(s.banner?.text ?? '')}${s.sub?.text ? ' / ' + JSON.stringify(s.sub.text) : ''}`,
      `Spieler: (${s.px.toFixed(2)},${s.py.toFixed(2)}) Blick ${s.face}`,
      ...grid.map((r: string[], y: number) => String(y).padStart(3) + ' ' + r.join('')),
      '-- Legende: @ Du, R Ring, f Fisch, # Fels, . Wasser',
      `  Ringe: ${s.rings.map((r: Any) => `(${r.x - 0.5},${r.y - 0.5})${r.got ? ' geholt' : ''}`).join(', ')}`,
      `  Fische: ${s.fish.map((f: Any) => `(${f.x.toFixed(1)},${f.y.toFixed(1)}) ${f.dx ? 'h' : 'v'}`).join(', ')}`,
    ].join('\n');
  }

  function describeUI(): string {
    const u = ui();
    const m = missionStatus();
    const items = Object.entries(state.items).filter(([k, n]) => k !== 'stern' && n > 0)
      .map(([k, n]) => `${getStory().items[k]?.name ?? k} x${n}`);
    const out = [
      `== HUD`,
      `Raum: ${u.roomLabel?.text ?? ''}`,
      `Mission: ${m.title}: ${m.text}${m.done ? ' [fertig]' : ''}`,
      `Sterne: ${state.items.stern ?? 0}`,
      `Rucksack: ${items.length ? items.join(', ') : '(leer)'}${u.mode === 'bag' ? '  [offen]' : ''}`,
      `Flags: ${[...state.flags].join(', ') || '(keine)'}`,
      `Aktionstaste: ${u.targetLabel ?? '(nichts)'}${targetPos()}`,
    ];
    if (u.chase) out.push(`Verfolgung: ${u.chase.text} [${'#'.repeat(u.chase.level).padEnd(5, '.')}]${chaseRun.frozen ? ' (eingefroren)' : ''}`);
    if (w0.call?.visible) out.push(`Sprechblase: ${w0.call.text}`);
    if (u.mode === 'dialog') {
      out.push('== DIALOG', `${u.boxName.text}: ${u.boxText.text}`);
      const choices: string[] = u.choiceObjs.length ? (u.node?.choices ?? []).map((c: Any) => c.text) : [];
      choices.forEach((c, i) => out.push(`  ${i === u.choiceIdx ? '>' : ' '} ${i + 1}. ${c}`));
      if (!choices.length) out.push(`  [${u.boxMore.text}]${u.lines.length ? ` (${u.lines.length} Zeile(n) mehr)` : ''}`);
    }
    return out.join('\n');
  }

  function targetPos() {
    const w = world();
    if (!ui().targetLabel || !w) return '';
    const [dx, dy] = DELTA[w.face as Dir];
    return ` auf (${w.tx + dx},${w.ty + dy})`;
  }

  function describe(): string {
    if (!ready()) return '(Spiel lädt noch)';
    const parts = [swimActive() ? describeSwim() : describeWorld(), describeUI()];
    return parts.join('\n');
  }

  /** Structured state for assertions. */
  function info() {
    const w = world(), u = ui();
    const s = swimActive() ? swim() : null;
    return {
      scene: s ? 'swim' : 'world',
      map: w.map.def.id as string,
      room: u.roomLabel?.text as string,
      x: w.tx as number, y: w.ty as number, face: w.face as Dir,
      flags: [...state.flags],
      items: { ...state.items },
      stars: state.items.stern ?? 0,
      mission: missionStatus(),
      target: (u.targetLabel ?? null) as string | null,
      palace: palaceStage(),
      dialog: u.mode === 'dialog' ? {
        speaker: u.boxName.text as string,
        line: u.boxText.text as string,
        choices: u.choiceObjs.length ? (u.node?.choices ?? []).map((c: Any) => c.text as string) : [],
        more: u.lines.length as number,
      } : null,
      bag: u.mode === 'bag',
      chase: chaseInfo(),
      /** what the chase display shows (stays a moment with "Entwischt!" after an escape) */
      chaseHud: (u.chase ? { text: u.chase.text, level: u.chase.level } : null) as { text: string; level: number } | null,
      swim: s ? {
        phase: s.phase as string, air: s.air as number,
        rings: s.rings.filter((r: Any) => r.got).length as number, total: s.rings.length as number,
        level: s.def.levels.find((l: Any) => l.rows === s.rows)?.name as string,
        banner: s.banner?.text as string,
      } : null,
    };
  }

  function chaseInfo() {
    const c = chaseRun.chase;
    if (!c) return null;
    const { def, ...rest } = c;
    return { ...rest, ...chaseHud()!, door: { ...c.door }, chaser: c.chaser && { ...c.chaser }, frozen: chaseRun.frozen };
  }

  // ---------- actions ----------

  /** Forget the chase including its HUD. */
  function chaseStop() {
    endChase();
    chaseRun.frozen = false;
    world().hudKey = '';
    game.events.emit(EV.chase, null);
  }

  /** Start a chase in the current room; she appears at x,y (default: where the trigger room's door leads). */
  async function chaseStart(id: string, x?: number, y?: number) {
    const w = world(), here = w.map.def.id;
    const from = game.cache.json.get('verfolgung').verfolgungen[id]?.ausloeser.map;
    if (!from) throw new Error(`unknown chase '${id}'`);
    const exit = mapDef(from)!.exits.find((e) => e.to === here);
    if (y === undefined && !exit) throw new Error(`no exit from ${from} to ${here}, give x y`);
    startChase(id, here, y === undefined ? { x: exit!.tx, y: exit!.ty } : { x: x!, y });
    await frames(2);
  }

  /** Put the chaser on a tile, following and without grace time. */
  async function chasePlace(x: number, y: number) {
    const c = chaseRun.chase;
    if (!c) throw new Error('chase-place: no chase');
    Object.assign(c, { phase: 'following', waitMs: 0, graceMs: 0, side: null, stuck: false, chaser: { x, y, face: 'down', step: 0 } });
    await frames(2);
  }

  /** Advance the chase in fixed 50 ms steps, independent of real time. */
  async function chaseTick(ms: number) {
    for (; ms > 0; ms -= 50) world().advanceChase(Math.min(50, ms));
    await frames(2);
  }

  /** Close dialogue/bag/minigame without side effects (no pending minigame start). */
  function resetUI() {
    const u = ui();
    if (swimActive()) { swim().closed = true; game.scene.stop('swim'); }
    controls.minigame = false;
    if (game.scene.isPaused('world')) game.scene.resume('world');
    u.pendingPlay = null;
    if (u.mode === 'dialog') u.closeDialog();
    if (u.mode === 'bag') u.closeBag();
    controls.padDir = null;
  }

  async function arrive(m: { map: string; x: number; y: number; face?: Dir; talk?: string }, enter: boolean) {
    if (!mapDef(m.map)) throw new Error(`unknown map '${m.map}'`);
    const w = world();
    // suppress the room's enter dialogue unless asked for: temporarily hide `enter`
    const def = mapDef(m.map)!;
    const saved = def.enter;
    if (!enter) def.enter = undefined;
    const n = creates;
    w.scene.restart({ map: m.map, x: m.x, y: m.y, face: m.face ?? 'down', talk: m.talk });
    await waitFor(() => creates > n && ready(), 3000, `map ${m.map}`);
    await sleep(80); // announce() runs 30 ms after create
    def.enter = saved;
    await frames(2);
  }

  const frames = (n: number) => new Promise<void>((res) => {
    let k = 0;
    const tick = () => (++k >= n ? res() : requestAnimationFrame(tick));
    requestAnimationFrame(tick);
  });

  /** Reset story state and UI, then teleport according to the manifest. */
  async function setup(m: Manifest) {
    await waitFor(ready, 10000, 'game ready');
    resetUI();
    chaseStop();
    state.flags.clear();
    for (const k of Object.keys(state.items)) delete state.items[k];
    m.flags?.forEach((f) => state.flags.add(f));
    Object.assign(state.items, m.items ?? {});
    applyEffects({}); // notify listeners (HUD, palace)
    ui().stars = state.items.stern ?? 0;
    await arrive(m, !!m.enter);
    return describe();
  }

  /** Teleport. Same map: just move the player (no enter dialogue); other map: reload the room. */
  async function goto(map: string, x: number, y: number, face?: Dir) {
    resetUI();
    const w = world();
    if (w.map.def.id !== map) chaseStop();
    if (w.map.def.id !== map) return arrive({ map, x, y, face }, false);
    w.tweens.killTweensOf(w.player);
    w.moving = false; w.leaving = false;
    w.tx = x; w.ty = y;
    if (face) w.face = face;
    w.player.setPosition(x * TILE + 8, y * TILE + 8).setDepth(y + 0.5).setFrame(w.frame());
    await frames(2);
  }

  async function face(dir: Dir) {
    if (!DIRS.includes(dir)) throw new Error(`bad direction '${dir}'`);
    const w = world();
    w.face = dir;
    w.player.setFrame(w.frame());
    await frames(2);
  }

  /** The action key (Space/A): talk/examine/build/jump in, or advance the dialogue, or confirm in the minigame. */
  async function press() {
    const n = swimCreates;
    if (swimActive()) game.events.emit(EV.action);
    else ui().action();
    await frames(2);
    if (controls.minigame && !swimActive()) await waitFor(() => swimCreates > n, 3000, 'minigame start');
    await frames(1);
  }

  async function interact() {
    if (ui().mode === 'dialog') throw new Error('interact(): a dialogue is open, use advance()/choose()');
    await press();
  }

  async function advance() {
    const u = ui();
    if (u.mode !== 'dialog') throw new Error('advance(): no dialogue open');
    if (u.choiceObjs.length) throw new Error('advance(): dialogue waits for a choice, use choose(n)');
    u.nextLine();
    await frames(2);
  }

  /** Pick choice n (1-based, as shown on screen). */
  async function choose(n: number) {
    const u = ui();
    if (u.mode !== 'dialog' || !u.choiceObjs.length) throw new Error('choose(): no choices shown');
    if (n < 1 || n > u.choiceObjs.length) throw new Error(`choose(): pick 1..${u.choiceObjs.length}`);
    u.pickChoice(n - 1);
    await frames(2);
  }

  /** Advance until the dialogue closes (stops at choices). Returns all lines seen. */
  async function skip(max = 50) {
    const seen: string[] = [];
    const u = ui();
    while (u.mode === 'dialog' && max-- > 0) {
      seen.push(`${u.boxName.text}: ${u.boxText.text}`);
      if (u.choiceObjs.length) break;
      u.nextLine();
    }
    await frames(2);
    return seen;
  }

  /** Walk n tiles (mechanical: holds the D-pad direction until the player moved or got blocked). */
  async function step(dir: Dir, n = 1) {
    for (let i = 0; i < n; i++) {
      const w = world();
      const from = `${w.map.def.id}:${w.tx},${w.ty}`;
      controls.padDir = dir;
      try {
        await waitFor(() => world().moving || world().leaving || `${world().map?.def.id}:${world().tx},${world().ty}` !== from || world().face === dir && world().blocked(world().tx + DELTA[dir][0], world().ty + DELTA[dir][1]), 1000, 'step start');
      } finally { controls.padDir = null; }
      if (`${world().map.def.id}:${world().tx},${world().ty}` === from && !world().moving) break; // blocked
      await waitFor(() => !world().moving, 1000, 'step end');
      if (world().leaving) await waitFor(() => ready() && worldIdle() && world().map.def.id !== from.split(':')[0], 3000, 'map change');
      await frames(1);
      if (controls.dialogOpen) break;
    }
    await sleep(60);
  }

  /** Walk a path like "uurrd" or "up up right". */
  async function walk(path: string) {
    const map: Record<string, Dir> = { u: 'up', d: 'down', l: 'left', r: 'right' };
    const dirs = path.includes(' ') ? path.trim().split(/\s+/) as Dir[] : [...path].map((c) => map[c.toLowerCase()]);
    for (const d of dirs) await step(d);
  }

  // ---------- minigame ----------

  /** Force the level of the next swim dive (index into schwimmen.json levels). */
  function swimLevel(n: number | null) { (SwimScene as Any).nextLevel = n; }

  async function swimStart(level?: number) {
    if (level !== undefined) swimLevel(level);
    const n = swimCreates;
    world().startMinigame('schwimmen');
    await waitFor(() => swimCreates > n, 3000, 'swim scene');
    await frames(2);
  }

  /** Skip the "Tief Luft holen!" countdown. */
  async function swimGo() {
    const s = swim();
    if (s.phase === 'ready') { s.phase = 'play'; s.banner.setText('Tauch!'); s.sub.setText('');
      s.tweens.add({ targets: [s.banner, s.sub], alpha: 0, delay: 200, duration: 200 });
    }
    await frames(2);
  }

  /** Teleport the diver onto the next n uncollected rings (collected by the game's own update). */
  async function swimRings(n = 99) {
    await swimGo();
    for (let i = 0; i < n; i++) {
      const s = swim();
      const r = s.rings.find((x: Any) => !x.got);
      if (!r || s.phase !== 'play') break;
      s.px = r.x; s.py = r.y;
      await waitFor(() => r.got || swim().phase !== 'play', 1000, 'ring pickup');
    }
    await frames(2);
  }

  async function swimTo(x: number, y: number) {
    const s = swim();
    s.px = x + 0.5; s.py = y + 0.5;
    await frames(2);
  }

  /** Confirm the result banner / close the dive (as the action key after the dive is over). */
  async function swimClose() {
    const s = swim();
    if (s.phase === 'over') s.overAt = -1e9;
    s.finish(s.phase === 'over');
    await waitFor(() => !swimActive(), 2000, 'swim closed');
    await frames(3);
  }

  /** Shortcut: report a minigame result as if it was played (score 0..3). */
  async function completeMinigame(id: string, score: number) {
    if (swimActive()) { swim().closed = true; game.scene.stop('swim'); }
    else { controls.minigame = true; world().scene.pause(); }
    game.events.emit(EV.miniDone, { id, score, finished: true });
    await frames(3);
  }

  // ---------- static checks ----------

  /** Tile facts for map checks: char, tile name, solid (incl. NPCs and the site), npc name. */
  function tile(map: string, x: number, y: number) {
    const def = mapDef(map);
    if (!def) return null;
    const b = buildMap(def);
    const ch = def.rows[y]?.[x];
    const npc = def.npcs.find((n) => n.x === x && n.y === y)?.name ?? null;
    const s = def.site;
    const inSite = !!s && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h;
    const siteOpen = inSite && palaceStage() === 3 && s!.door.x === x && s!.door.y === y;
    return {
      ch: ch ?? null, name: ch ? TILE_BY_CHAR.get(ch)?.name ?? null : null,
      inside: y >= 0 && x >= 0 && y < b.height && x < b.width,
      solid: !!b.solid[y]?.[x] || (inSite && !siteOpen), npc, inSite,
    };
  }

  function nodes() { return Object.keys(getStory().nodes); }
  function node(id: string): DialogNode | undefined { return getStory().nodes[id]; }

  // ---------- text command interface ----------

  /** One command per call, e.g. "goto schulhof 12 12 up", "choose 1", "setup {json}". Returns describe() for "describe". */
  async function run(cmd: string): Promise<string> {
    const c = cmd.trim();
    if (!c || c.startsWith('#')) return '';
    const sp = c.indexOf(' ');
    const op = (sp < 0 ? c : c.slice(0, sp)).toLowerCase();
    const rest = sp < 0 ? '' : c.slice(sp + 1).trim();
    const a = rest ? rest.split(/\s+/) : [];
    const num = (i: number, d?: number) => (a[i] === undefined ? d : Number(a[i]));
    switch (op) {
      case 'setup': await setup(JSON.parse(rest)); return '';
      case 'goto': await goto(a[0], num(1)!, num(2)!, a[3] as Dir); return '';
      case 'face': await face(a[0] as Dir); return '';
      case 'interact': await interact(); return '';
      case 'press': await press(); return '';
      case 'advance': case 'next': for (let i = 0; i < (num(0, 1) ?? 1); i++) await advance(); return '';
      case 'choose': await choose(num(0)!); return '';
      case 'skip': return (await skip()).join('\n');
      case 'step': await step(a[0] as Dir, num(1, 1)); return '';
      case 'walk': await walk(rest); return '';
      case 'wait': await sleep(num(0, 100)!); return '';
      case 'chase-start': await chaseStart(a[0] ?? 'zahl_klasse', num(1), num(2)); return '';
      case 'chase-stop': chaseStop(); await frames(2); return '';
      case 'chase-place': await chasePlace(num(0)!, num(1)!); return '';
      case 'chase-freeze': chaseRun.frozen = a[0] !== 'off'; return '';
      case 'chase-tick': await chaseTick(num(0, 50)!); return '';
      case 'swim-start': await swimStart(num(0)); return '';
      case 'swim-go': await swimGo(); return '';
      case 'swim-rings': await swimRings(num(0, 99)); return '';
      case 'swim-to': await swimTo(num(0)!, num(1)!); return '';
      case 'swim-close': await swimClose(); return '';
      case 'complete': await completeMinigame(a[0], num(1, 3)!); return '';
      case 'bag': if (ui().mode === 'none') ui().openBag(); else if (ui().mode === 'bag') ui().closeBag(); await frames(2); return '';
      case 'flag': state.flags.add(a[0]); applyEffects({}); return '';
      case 'give': applyEffects({ give: { [a[0]]: num(1, 1)! } }); return '';
      case 'describe': case 'show': return describe();
      case 'info': return JSON.stringify(info(), null, 1);
      default: throw new Error(`unknown command '${op}'`);
    }
  }

  const api = {
    ready, waitFor, describe, info, setup, goto, face, press, interact, advance, choose, skip, step, walk,
    wait: sleep, swimLevel, swimStart, swimGo, swimRings, swimTo, swimClose, completeMinigame,
    tile, nodes, node, maps: mapIds, mapDef, run,
  };
  (window as unknown as { __game: typeof api }).__game = api;

  // ?debug: read-only text panel next to the game
  if (new URLSearchParams(location.search).has('debug')) {
    const pre = document.createElement('pre');
    pre.style.cssText = 'position:fixed;right:0;top:0;max-height:100vh;overflow:auto;margin:0;padding:6px;'
      + 'background:#000c;color:#cfe;font:11px/1.25 monospace;z-index:10;pointer-events:none;white-space:pre';
    document.body.appendChild(pre);
    setInterval(() => { pre.textContent = describe(); }, 400);
  }
}

import Phaser from 'phaser';
import { TILE, type Dir } from './art';
import { buildMap, type BuiltMap, type Exit, type MapDef, type NpcDef } from './maps';
import { changeRoom, chaseConfig, chaseHud, endChase, leaveMap, reminder, run, startChase, tick, type Chase } from './chase';
import { controls, EV } from './controls';
import { decorate } from './scenery';
import { applyEffects, getNode, getStory, holds, onStateChange, palaceStage, pickNode, state, type DialogNode, type TalkRule, type Who } from './story';

const STEP_MS = 195; // time to walk one tile
const MAX_TICK_MS = 100; // a background tab must not make the chaser jump
const DELTA: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

interface Arrival {
  map: string;
  x: number;
  y: number;
  face?: Dir;
  /** story node to play right after arriving */
  talk?: string;
  /** an NPC of the room calls something (floating bubble) */
  call?: { name: string; text: string };
}

interface Npc {
  def: NpcDef;
  sprite: Phaser.GameObjects.Sprite;
}

// One map at a time; switching maps restarts this scene with new arrival data.
export class WorldScene extends Phaser.Scene {
  private map!: BuiltMap;
  private player!: Phaser.GameObjects.Sprite;
  private tx = 0; // player tile position
  private ty = 0;
  private face: Dir = 'down';
  private moving = false;
  private step = 0;
  private leaving = false;
  private npcs: Npc[] = [];
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private walkPointer: Phaser.Input.Pointer | null = null;
  private palace?: Phaser.GameObjects.Image;
  private bubble!: Phaser.GameObjects.Text;
  private targetKey: string | null = '-';
  private chaser?: { sprite: Phaser.GameObjects.Sprite; ring: Phaser.GameObjects.Ellipse; x: number; y: number };
  private call!: Phaser.GameObjects.Text;
  private hudKey = '';
  private greeting: { text: string; at: { x: number; y: number }; ms: number } | null = null;

  constructor() {
    super('world');
  }

  create(data: Arrival) {
    const def = this.cache.json.get(`map:${data.map}`) as MapDef;
    this.map = buildMap(def);
    this.tx = data.x;
    this.ty = data.y;
    this.face = data.face ?? 'down';
    this.moving = false;
    this.leaving = false;
    if (run.chase?.map !== data.map) endChase(); // e.g. debug teleports
    this.chaser = undefined;

    const tm = this.make.tilemap({ tileWidth: TILE, tileHeight: TILE, width: this.map.width, height: this.map.height });
    const ts = tm.addTilesetImage('tiles', 'tiles', TILE, TILE)!;
    tm.createBlankLayer('ground', ts)!.putTilesAt(this.map.ground, 0, 0);
    decorate(this, def);
    tm.createBlankLayer('objects', ts)!.putTilesAt(this.map.objects, 0, 0);

    this.npcs = def.npcs.map((n) => ({
      def: n,
      sprite: this.add.sprite(n.x * TILE + 8, n.y * TILE + 8, 'chars', `${n.look}-${n.face ?? 'down'}-0`).setDepth(n.y),
    }));
    this.player = this.add.sprite(this.tx * TILE + 8, this.ty * TILE + 8, 'chars', this.frame()).setDepth(this.ty + 0.5);
    for (const actor of [this.player, ...this.npcs.map(n => n.sprite)]) {
      const shadow = this.add.ellipse(actor.x, actor.y + 6, 14, 5, 0x36254c, 0.23);
      if (actor === this.player) {
        const follow = () => shadow.setPosition(actor.x, actor.y + 6);
        this.events.on('postupdate', follow);
        this.events.once('shutdown', () => this.events.off('postupdate', follow));
      }
    }

    this.setupSite();

    // "!" bubble above whatever the action key would act on
    this.targetKey = '-';
    this.bubble = this.add.text(0, 0, '!', { fontFamily: 'system-ui, sans-serif', fontSize: '11px', fontStyle: 'bold', color: '#2b2135', backgroundColor: '#ffd45a', padding: { x: 4, y: 0 }, resolution: 3 })
      .setOrigin(0.5, 1).setDepth(500).setVisible(false);
    this.tweens.add({ targets: this.bubble, scale: 1.25, duration: 380, yoyo: true, repeat: -1 });

    // floating call of the chaser (no dialogue box, so a held direction keeps working)
    this.call = this.add.text(0, 0, '', { fontFamily: 'system-ui, sans-serif', fontSize: '8px', fontStyle: 'bold', color: '#302940', backgroundColor: '#fff6dd', padding: { x: 5, y: 3 }, resolution: 4, align: 'center' })
      .setOrigin(0.5, 1).setDepth(600).setVisible(false);

    const caller = data.call && this.npcs.find((n) => n.def.name === data.call!.name);
    this.greeting = caller ? { text: data.call!.text, at: caller.sprite, ms: chaseConfig().rufMs } : null;

    this.keys = this.input.keyboard!.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;

    // Tap/hold on the map (outside the on-screen buttons) walks towards the pointer.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.downTime !== controls.consumedDown && !controls.hitsUI(p.x, p.y)) this.walkPointer = p;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.walkPointer === p) this.walkPointer = null;
    });

    const onAction = () => this.interact();
    const onPlay = (id: string) => this.startMinigame(id);
    const onDone = (r: { id: string; score: number; finished: boolean }) => this.endMinigame(r);
    this.game.events.on(EV.play, onPlay);
    this.game.events.on(EV.miniDone, onDone);
    const onResize = () => this.layoutCamera();
    this.game.events.on(EV.action, onAction);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(EV.action, onAction);
      this.game.events.off(EV.play, onPlay);
      this.game.events.off(EV.miniDone, onDone);
      this.scale.off('resize', onResize);
    });

    const unsub = onStateChange(() => this.refreshSite());
    this.events.once('shutdown', unsub);

    this.layoutCamera();
    this.cameras.main.startFollow(this.player, true);
    // ?nofade is for headless screenshots
    if (!new URLSearchParams(location.search).has('nofade')) this.cameras.main.fadeIn(200, 26, 20, 36);
    // delay so the UI scene exists on the very first start
    const announce = () => {
      this.game.events.emit(EV.room, def.name);
      const node = data.talk ?? pickNode(def.enter);
      if (node) this.say(node, { name: 'Du', look: 'spieler' });
      const play = new URLSearchParams(location.search).get('play'); // dev: ?play=schwimmen opens the minigame directly
      if (play) this.startMinigame(play);
    };
    // wait for the UI scene on the very first start, otherwise these events would be lost
    if (controls.uiReady) this.time.delayedCall(30, announce);
    else this.game.events.once(EV.ready, announce);
  }

  /** Zoom: ~12 tiles vertically on desktop; on a portrait phone a room fills the width. */
  private layoutCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    let zoom = Math.min(width / (TILE * 18), height / (TILE * 12));
    const mw = this.map.width * TILE, mh = this.map.height * TILE;
    if (height > width) {
      // Portrait phone: make a room fill the screen width (at most ~13 tiles across, bigger maps scroll).
      zoom = Math.max(1, Math.floor((width / (Math.min(this.map.width + 1, 13) * TILE)) * 4) / 4);
    } else {
      const fit = Math.min(width / mw, height / mh);
      if (fit >= 2 && fit >= zoom * 0.74) zoom = Math.min(zoom, fit);
      zoom = zoom >= 2 ? Math.floor(zoom * 2) / 2 : Math.max(1, Math.round(zoom * 4) / 4);
    }
    cam.setZoom(zoom);
    // Center maps that are smaller than the view (Phaser pins them to the top-left otherwise).
    const vw = width / zoom, vh = height / zoom;
    const bx = mw < vw ? (mw - vw) / 2 : 0, by = mh < vh ? (mh - vh) / 2 : 0;
    cam.setBounds(bx, by, Math.max(mw, vw), Math.max(mh, vh));
  }

  private frame() {
    return `spieler-${this.face}-${this.step}`;
  }

  private heldDir(): Dir | null {
    const k = this.keys;
    if (k.LEFT.isDown || k.A.isDown) return 'left';
    if (k.RIGHT.isDown || k.D.isDown) return 'right';
    if (k.UP.isDown || k.W.isDown) return 'up';
    if (k.DOWN.isDown || k.S.isDown) return 'down';
    if (controls.padDir) return controls.padDir;
    const p = this.walkPointer;
    if (p && p.isDown) {
      const w = p.positionToCamera(this.cameras.main) as Phaser.Math.Vector2;
      const dx = w.x - this.player.x, dy = w.y - this.player.y;
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return null;
      return Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    }
    return null;
  }

  private blocked(x: number, y: number) {
    if (x < 0 || y < 0 || x >= this.map.width || y >= this.map.height) return true;
    return this.map.solid[y][x] || this.npcs.some((n) => n.def.x === x && n.def.y === y);
  }

  update(_time: number, delta: number) {
    this.refreshTarget();
    this.updateChase(delta);
    if (this.moving || this.leaving || controls.dialogOpen) return;
    const dir = this.heldDir();
    if (!dir) return;
    this.face = dir;
    const [dx, dy] = DELTA[dir];
    const nx = this.tx + dx, ny = this.ty + dy;
    if (this.blocked(nx, ny)) {
      this.player.setFrame(this.frame());
      return;
    }
    this.moving = true;
    this.step ^= 1;
    this.player.setFrame(this.frame());
    this.tx = nx;
    this.ty = ny;
    this.player.setDepth(ny + 0.5);
    this.tweens.add({
      targets: this.player,
      x: nx * TILE + 8,
      y: ny * TILE + 8,
      duration: STEP_MS,
      onComplete: () => {
        this.moving = false;
        this.checkExit();
      },
    });
  }

  private checkExit() {
    const exit = this.map.def.exits.find((e) => e.x === this.tx && e.y === this.ty && holds(e.if));
    if (!exit) return;
    const chased = !!run.chase;
    const talk = this.leaveRoom(exit);
    const call = chased ? undefined : reminder(exit.to) ?? undefined;
    this.travel({ map: exit.to, x: exit.tx, y: exit.ty, face: exit.face ?? this.face, talk, call });
  }

  private travel(to: Arrival) {
    this.leaving = true;
    this.cameras.main.fadeOut(200, 26, 20, 36);
    this.cameras.main.once('camerafadeoutcomplete', () => { this.scene.restart(to); });
  }

  // ---- chase (rules in chase.ts) ----

  /** Start, continue or end a chase when walking through an exit. Returns a dialogue node to play on arrival. */
  private leaveRoom(exit: Exit): string | undefined {
    const c = run.chase;
    if (c) {
      if (exit.to === c.def.sicher.map) {
        endChase();
        return c.def.sicher.node;
      }
      const safe = c.def.zuflucht?.find((z) => z.map === exit.to);
      if (safe) return void this.escape(c, safe.text);
      changeRoom(exit, exit.to, { x: exit.tx, y: exit.ty });
      return;
    }
    const { start, used } = leaveMap(this.map.def.id, holds);
    if (used.length) applyEffects({ unset: used });
    if (!start) return;
    const { verfolger, ruf } = startChase(start, exit.to, { x: exit.tx, y: exit.ty }).def;
    const npc = this.npcs.find((n) => n.def.name === verfolger.name);
    this.showCall(ruf, npc?.sprite ?? this.player);
  }

  private updateChase(delta: number) {
    if (!run.frozen) this.advanceChase(Math.min(delta, MAX_TICK_MS));
    const c = run.chase;
    if (c?.phase === 'caught' && !controls.dialogOpen && !this.leaving) {
      // speech is over: back to class, nothing lost
      const { map, x, y, face } = c.def.erwischt;
      endChase();
      this.travel({ map, x, y, face });
    }
    this.drawChase();
    const g = this.greeting;
    if (g && !this.leaving && !controls.dialogOpen) {
      g.ms -= delta;
      if (g.ms > 0) this.showCall(g.text, g.at);
      else this.greeting = null;
    }
  }

  private advanceChase(ms: number) {
    const c = run.chase;
    if (!c || c.phase === 'caught' || this.leaving || controls.dialogOpen) return;
    tick(ms, {
      player: { x: this.tx, y: this.ty },
      blocked: (x, y) => this.blocked(x, y) || this.map.def.exits.some((e) => e.x === x && e.y === y),
    });
    const phase = c.phase as string; // changed by tick
    if (phase === 'caught') {
      this.walkPointer = null;
      this.say(c.def.erwischt.node, c.def.verfolger);
    } else if (phase === 'escaped') {
      this.escape(c, c.def.anzeige.entwischt);
    }
  }

  /** The player got away: chase over, with a message in the HUD. */
  private escape(c: Chase, text: string) {
    endChase();
    applyEffects(c.def.entwischt);
    this.hudKey = '';
    this.game.events.emit(EV.chase, { text, level: 0, ms: chaseConfig().entwischtMs });
  }

  /** Bring sprite, call and HUD in line with the chase state. */
  private drawChase() {
    if (this.leaving) return; // keep the last picture while fading out
    const c = run.chase;
    const hud = chaseHud();
    const key = hud ? `${hud.text}|${hud.level}` : '';
    if (key !== this.hudKey) {
      this.hudKey = key;
      this.game.events.emit(EV.chase, hud);
    }

    const at = c?.chaser;
    if (!c || !at) {
      this.chaser?.sprite.destroy();
      this.chaser?.ring.destroy();
      this.chaser = undefined;
    } else {
      const px = at.x * TILE + 8, py = at.y * TILE + 8;
      if (!this.chaser) {
        const ring = this.add.ellipse(px, py + 6, 18, 9, 0xffa63d, 0.35).setStrokeStyle(1.5, 0xff8a1f).setDepth(0.5);
        this.chaser = { sprite: this.add.sprite(px, py, 'chars'), ring, x: at.x, y: at.y };
      }
      const s = this.chaser;
      s.sprite.setFrame(`${c.def.verfolger.look}-${at.face}-${at.step}`).setDepth(at.y + 0.4);
      // when she catches the player she stops in front instead of covering them
      if (c.phase !== 'caught' && (s.x !== at.x || s.y !== at.y)) {
        s.x = at.x;
        s.y = at.y;
        this.tweens.killTweensOf(s.sprite);
        this.tweens.add({ targets: s.sprite, x: px, y: py, duration: chaseConfig().schrittMs });
      }
      s.ring.setPosition(s.sprite.x, s.sprite.y + 6);
    }

    const text = !c || c.phase === 'caught' ? '' : c.callMs > 0 ? c.call : c.stuck ? '?' : '';
    if (c && text) this.showCall(text, this.chaser?.sprite ?? { x: c.door.x * TILE + 8, y: c.door.y * TILE + 8 });
    else this.call.setVisible(false);
  }

  /** Speech bubble above a spot, kept inside the visible part of the room. */
  private showCall(text: string, at: { x: number; y: number }) {
    const view = this.cameras.main.worldView, b = this.call;
    if (view.width) b.setWordWrapWidth(view.width - 16); // phones
    b.setText(text).setVisible(true);
    const half = b.width / 2 + 2;
    const x = view.width > half * 2 ? Phaser.Math.Clamp(at.x, view.x + half, view.right - half) : view.centerX;
    b.setPosition(x, Math.max(at.y - 9, view.y + b.height + 2));
  }

  private setupSite() {
    const site = this.map.def.site;
    if (!site) return;
    this.palace = this.add.image(site.x * TILE, site.y * TILE, 'palast0').setOrigin(0, 0);
    this.palace.setDepth(site.y + site.h - 0.1);
    this.refreshSite();
  }

  /** Redraw the palace for the current build stage and update its collision. */
  private refreshSite() {
    const site = this.map.def.site;
    if (!site || !this.palace?.active) return;
    const stage = palaceStage();
    this.palace.setTexture(`palast${stage}`);
    for (let y = site.y; y < site.y + site.h; y++) {
      for (let x = site.x; x < site.x + site.w; x++) {
        this.map.solid[y][x] = !(stage === 3 && x === site.door.x && y === site.door.y);
      }
    }
  }

  private inSite(x: number, y: number) {
    const s = this.map.def.site;
    return !!s && x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h;
  }

  private say(nodeId: string | DialogNode, who: Who) {
    const node = typeof nodeId === 'string' ? getNode(nodeId) : nodeId;
    this.game.events.emit(EV.dialog, { name: who.name, look: who.look ?? 'spieler', node });
  }

  private rules(rules?: TalkRule[]) {
    return pickNode(rules);
  }

  /** What the action key would do on the tile we are facing right now. */
  private target(): { label: string; x: number; y: number } | null {
    const [dx, dy] = DELTA[this.face];
    const fx = this.tx + dx, fy = this.ty + dy;
    if (this.npcs.some((n) => n.def.x === fx && n.def.y === fy)) return { label: 'Sprechen', x: fx, y: fy };
    const thing = this.map.def.things?.find((t) => t.x === fx && t.y === fy);
    if (thing && pickNode(thing.talk)) return { label: 'Untersuchen', x: fx, y: fy };
    const play = this.map.def.play;
    if (play && this.map.def.rows[fy]?.[fx] === play.tile) return { label: play.label, x: fx, y: fy };
    if (this.inSite(fx, fy)) return palaceStage() < 3 ? { label: 'Bauen', x: fx, y: fy } : null;
    if (getStory().flavor[this.map.def.rows[fy]?.[fx] ?? '']) return { label: 'Untersuchen', x: fx, y: fy };
    return null;
  }

  private refreshTarget() {
    const t = this.moving || this.leaving || controls.dialogOpen ? null : this.target();
    const key = t ? `${t.label}:${t.x},${t.y}` : null;
    if (key === this.targetKey) return;
    this.targetKey = key;
    this.bubble.setVisible(!!t);
    if (t) this.bubble.setPosition(t.x * TILE + 15, t.y * TILE + 3); // beside the head, so it never covers the player
    this.game.events.emit(EV.target, t?.label ?? null);
  }

  /** Open a minigame scene on top of this (paused) world. */
  private startMinigame(id: string) {
    if (controls.minigame) return;
    controls.minigame = true;
    controls.padDir = null;
    this.walkPointer = null;
    this.game.events.emit(EV.target, null);
    this.targetKey = '-';
    this.scene.launch('swim', { id });
    this.scene.pause();
  }

  private endMinigame(r: { id: string; score: number; finished: boolean }) {
    controls.minigame = false;
    this.scene.resume();
    const node = `play_${r.id}_${r.score}`;
    if (r.finished && getStory().nodes[node]) this.say(node, { name: 'Du', look: 'spieler' });
  }

  /** Talk to the NPC, examine the thing, or build on the site we are facing. */
  private interact() {
    if (controls.minigame || this.moving || this.leaving || controls.dialogOpen) return;
    const [dx, dy] = DELTA[this.face];
    const fx = this.tx + dx, fy = this.ty + dy;
    const me: Who = { name: 'Du', look: 'spieler' };
    const npc = this.npcs.find((n) => n.def.x === fx && n.def.y === fy);
    if (npc) {
      const opposite: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
      npc.sprite.setFrame(`${npc.def.look}-${opposite[this.face]}-0`);
      const nodeId = this.rules(npc.def.talk);
      const node: DialogNode = nodeId ? getNode(nodeId) : { lines: npc.def.lines ?? ['...'] };
      return this.say(node, { name: npc.def.name, look: npc.def.look });
    }
    const thing = this.map.def.things?.find((t) => t.x === fx && t.y === fy);
    const thingNode = thing && this.rules(thing.talk);
    if (thingNode) return this.say(thingNode, me);
    const play = this.map.def.play;
    if (play && this.map.def.rows[fy]?.[fx] === play.tile) return this.startMinigame(play.id);
    if (this.inSite(fx, fy)) {
      const stage = palaceStage();
      if (stage >= 3) return;
      return this.say(state.items.eisblock ? `bau_${stage + 1}` : 'bau_kein', me);
    }
    const lines = getStory().flavor[this.map.def.rows[fy]?.[fx] ?? ''];
    if (lines) this.say({ lines: [lines[Math.floor(Math.random() * lines.length)]] }, me);
  }
}

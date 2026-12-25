import Phaser from 'phaser';
import { TILE, type Dir } from './art';
import { buildMap, type BuiltMap, type MapDef, type NpcDef } from './maps';
import { controls, EV } from './controls';
import { decorate } from './scenery';
import { getNode, getStory, holds, onStateChange, palaceStage, pickNode, state, type DialogNode, type TalkRule, type Who } from './story';

const STEP_MS = 150; // time to walk one tile
const DELTA: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

interface Arrival {
  map: string;
  x: number;
  y: number;
  face?: Dir;
  /** story node to play right after arriving */
  talk?: string;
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

  update() {
    this.refreshTarget();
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
    this.leaving = true;
    this.cameras.main.fadeOut(200, 26, 20, 36);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.restart({ map: exit.to, x: exit.tx, y: exit.ty, face: exit.face ?? this.face } satisfies Arrival);
    });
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

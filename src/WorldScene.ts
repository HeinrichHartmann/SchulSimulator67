import Phaser from 'phaser';
import { TILE, type Dir } from './art';
import { buildMap, type BuiltMap, type MapDef, type NpcDef } from './maps';
import { controls, EV } from './controls';
import { decorate } from './scenery';

const STEP_MS = 150; // time to walk one tile
const DELTA: Record<Dir, [number, number]> = { down: [0, 1], up: [0, -1], left: [-1, 0], right: [1, 0] };

interface Arrival {
  map: string;
  x: number;
  y: number;
  face?: Dir;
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

    this.keys = this.input.keyboard!.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D') as Record<string, Phaser.Input.Keyboard.Key>;

    // Tap/hold on the map (outside the on-screen buttons) walks towards the pointer.
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.downTime !== controls.consumedDown && !controls.hitsUI(p.x, p.y)) this.walkPointer = p;
    });
    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (this.walkPointer === p) this.walkPointer = null;
    });

    const onAction = () => this.interact();
    const onResize = () => this.layoutCamera();
    this.game.events.on(EV.action, onAction);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(EV.action, onAction);
      this.scale.off('resize', onResize);
    });

    this.layoutCamera();
    this.cameras.main.startFollow(this.player, true);
    this.cameras.main.fadeIn(200, 26, 20, 36);
    // delay so the UI scene exists on the very first start
    this.time.delayedCall(30, () => this.game.events.emit(EV.room, def.name));
  }

  /** Zoom so roughly 18 tiles fit across a phone and ~12 tiles vertically on desktop. */
  private layoutCamera() {
    const cam = this.cameras.main;
    const { width, height } = this.scale;
    let zoom = Math.min(width / (TILE * 18), height / (TILE * 12));
    const mw = this.map.width * TILE, mh = this.map.height * TILE;
    const fit = Math.min(width / mw, height / mh);
    if (fit >= 2 && fit >= zoom * 0.74) zoom = Math.min(zoom, fit);
    zoom = zoom >= 2 ? Math.floor(zoom * 2) / 2 : Math.max(1, Math.round(zoom * 4) / 4);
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
    const exit = this.map.def.exits.find((e) => e.x === this.tx && e.y === this.ty);
    if (!exit) return;
    this.leaving = true;
    this.cameras.main.fadeOut(200, 26, 20, 36);
    this.cameras.main.once('camerafadeoutcomplete', () => {
      this.scene.restart({ map: exit.to, x: exit.tx, y: exit.ty, face: exit.face ?? this.face } satisfies Arrival);
    });
  }

  /** Talk to the NPC on the tile we are facing. */
  private interact() {
    if (this.moving || this.leaving || controls.dialogOpen) return;
    const [dx, dy] = DELTA[this.face];
    const npc = this.npcs.find((n) => n.def.x === this.tx + dx && n.def.y === this.ty + dy);
    if (!npc) return;
    const opposite: Record<Dir, Dir> = { up: 'down', down: 'up', left: 'right', right: 'left' };
    npc.sprite.setFrame(`${npc.def.look}-${opposite[this.face]}-0`);
    this.game.events.emit(EV.dialog, { name: npc.def.name, look: npc.def.look, lines: npc.def.lines });
  }
}

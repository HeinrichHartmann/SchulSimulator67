import Phaser from 'phaser';
import type { Dir } from './art';
import { controls, EV } from './controls';

// Swimming minigame (see docs/minispiele.md): dive through a maze, fetch swim rings on one breath.
// Runs on top of the paused WorldScene; reports { id, score, finished } via EV.miniDone.

interface Def { air: number; levels: { name: string; rows: string[]; fish?: number }[] }
interface Fish { img: Phaser.GameObjects.Image; x: number; y: number; dx: number; dy: number }
interface Ring { img: Phaser.GameObjects.Image; x: number; y: number; got: boolean }

const SPEED = 3.2; // cells per second
const FISH_SPEED = 1.3;
const HALF = 0.3; // player half size in cells
const FONT = 'system-ui, sans-serif';
const RES = Math.min(3, window.devicePixelRatio || 1);

export class SwimScene extends Phaser.Scene {
  private static lastLevel = -1;
  /** dev/test hook (src/debug.ts): level index for the next dive, consumed once */
  static nextLevel: number | null = null;
  private def!: Def;
  private rows: string[] = [];
  private cell = 32;
  private ox = 0; // maze origin on screen
  private oy = 0;
  private px = 1.5; // player position in cells (centre)
  private py = 1.5;
  private face: Dir = 'down';
  private player!: Phaser.GameObjects.Image;
  private fish: Fish[] = [];
  private rings: Ring[] = [];
  private air = 15;
  private phase: 'ready' | 'play' | 'over' = 'ready';
  private slow = 0; // seconds of slowdown left after a fish bump
  private kx = 0; // knock-back velocity (cells/s)
  private ky = 0;
  private bubbleT = 0;
  private overAt = 0;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private airBar!: Phaser.GameObjects.Graphics;
  private barRect = new Phaser.Geom.Rectangle();
  private ringText!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Text;
  private sub!: Phaser.GameObjects.Text;
  private closeRect = new Phaser.Geom.Rectangle();
  private closed = false;
  private data0!: { id: string };

  constructor() {
    super('swim');
  }

  init(data: { id: string }) {
    this.data0 = data;
  }

  create() {
    this.def = this.cache.json.get('mini:schwimmen') as Def;
    // random level, never the same one twice in a row (dev: ?level=n)
    const forced = Number(new URLSearchParams(location.search).get('level'));
    let li = new URLSearchParams(location.search).has('level') ? forced : Math.floor(Math.random() * this.def.levels.length);
    if (li === SwimScene.lastLevel && this.def.levels.length > 1 && !new URLSearchParams(location.search).has('level')) li = (li + 1 + Math.floor(Math.random() * (this.def.levels.length - 1))) % this.def.levels.length;
    if (SwimScene.nextLevel !== null) { li = SwimScene.nextLevel; SwimScene.nextLevel = null; }
    SwimScene.lastLevel = li;
    const level = this.def.levels[li];
    this.rows = level.rows;
    const cols = this.rows[0].length, nrows = this.rows.length;
    const { width: W, height: H } = this.scale;
    const touch = this.sys.game.device.input.touch;
    const portrait = H > W;
    const side = touch && !portrait ? 150 : 0;
    const bottom = touch && portrait ? 200 : 16;
    const top = 56; // room for the room name of the UI scene
    const headerH = 46;
    const availW = W - side * 2 - 28, availH = H - top - headerH - bottom - 20;
    this.cell = Math.max(14, Math.floor(Math.min(80, availW / cols, availH / nrows)));
    const mw = cols * this.cell, mh = nrows * this.cell;
    this.ox = Math.round((W - mw) / 2);
    const panelH = headerH + mh + 20;
    const panelTop = Math.max(top, Math.round(top + (H - top - bottom - panelH) / 2)); // centred on big screens
    this.oy = panelTop + headerH + 10;
    const panel = new Phaser.Geom.Rectangle(this.ox - 10, panelTop, mw + 20, panelH);

    // dimmed world behind, so the player still sees where they are
    this.add.rectangle(0, 0, W, H, 0x0b1a33, 0.72).setOrigin(0).setInteractive();

    const g = this.add.graphics();
    g.fillStyle(0x272441).fillRoundedRect(panel.x - 4, panel.y - 4, panel.width + 8, panel.height + 8, 14);
    g.fillStyle(0xfff6dd).fillRoundedRect(panel.x, panel.y, panel.width, panel.height, 11);
    // deep water with a light-to-dark gradient
    g.fillGradientStyle(0x56c3ee, 0x56c3ee, 0x0d3d78, 0x0d3d78, 1);
    g.fillRect(this.ox, this.oy, mw, mh);
    // light rays from the surface
    for (let i = 0; i < 4; i++) {
      const x0 = this.ox + (i + 0.3) * mw / 4, w = mw / 14;
      g.fillStyle(0xffffff, 0.07).fillPoints([
        new Phaser.Math.Vector2(x0, this.oy), new Phaser.Math.Vector2(x0 + w, this.oy),
        new Phaser.Math.Vector2(x0 + w - mw / 10, this.oy + mh), new Phaser.Math.Vector2(x0 - mw / 10, this.oy + mh),
      ], true);
    }
    // walls: coral-stone blocks
    const walls = this.add.graphics();
    const c = this.cell;
    for (let y = 0; y < nrows; y++) {
      for (let x = 0; x < cols; x++) {
        if (this.rows[y][x] !== '#') continue;
        const wx = this.ox + x * c, wy = this.oy + y * c;
        walls.fillStyle(0x2c4f78).fillRect(wx, wy, c, c);
        walls.fillStyle(0x4278aa).fillRect(wx, wy, c, Math.max(2, c * 0.14));
        walls.fillStyle(0x1b3556).fillRect(wx, wy + c - Math.max(2, c * 0.14), c, Math.max(2, c * 0.14));
        walls.fillStyle(0x3a6591).fillRect(wx + c * 0.2, wy + c * 0.4, c * 0.2, c * 0.14);
        walls.fillRect(wx + c * 0.6, wy + c * 0.65, c * 0.2, c * 0.1);
      }
    }
    walls.lineStyle(3, 0x15294a).strokeRect(this.ox, this.oy, mw, mh);

    // parse entities
    this.rings = []; this.fish = [];
    const pxScale = c / 16;
    for (let y = 0; y < nrows; y++) {
      for (let x = 0; x < cols; x++) {
        const ch = this.rows[y][x];
        const cx = x + 0.5, cy = y + 0.5;
        if (ch === 'S') { this.px = cx; this.py = cy; }
        if (ch === 'R') {
          const img = this.add.image(this.ox + cx * c, this.oy + cy * c, 'ring').setScale(pxScale * 1.1);
          this.tweens.add({ targets: img, y: img.y - c * 0.08, angle: 8, duration: 700 + x * 40, yoyo: true, repeat: -1, ease: 'sine.inOut' });
          this.rings.push({ img, x: cx, y: cy, got: false });
        }
        if (ch === 'f' || ch === 'v') {
          const img = this.add.image(0, 0, 'fisch').setScale(pxScale * 1.05).setDepth(5);
          this.fish.push({ img, x: cx, y: cy, dx: ch === 'f' ? 1 : 0, dy: ch === 'v' ? 1 : 0 });
        }
      }
    }
    this.placeFish(level.fish ?? 0, pxScale);
    this.player = this.add.image(0, 0, 'chars', 'spieler-down-0').setScale(pxScale * 0.95).setDepth(10).setTint(0xdbefff);
    this.air = this.def.air;
    this.phase = 'ready';
    this.closed = false;
    this.slow = 0; this.kx = 0; this.ky = 0; this.overAt = 0;
    this.place();

    // header: rings, air bar, close button
    const txt = (size: number, color: string) => this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, resolution: RES });
    this.ringText = txt(18, '#302940').setFontStyle('bold');
    this.ringText.setPosition(panel.x + 14, panel.y + 12);
    const barX = panel.x + 14 + 124, barW = panel.width - 14 - 124 - 52;
    this.barRect.setTo(barX, panel.y + 13, Math.max(40, barW), 18);
    this.airBar = this.add.graphics();
    this.add.text(this.barRect.x + 8, this.barRect.y + 1, 'Luft', { fontFamily: FONT, fontSize: '13px', color: '#ffffff', resolution: RES }).setDepth(2).setShadow(0, 1, '#00000088', 2);
    const cl = 32;
    this.closeRect.setTo(panel.right - cl - 8, panel.y + 8, cl, cl);
    this.add.graphics()
      .fillStyle(0xea5c4e).fillRoundedRect(this.closeRect.x, this.closeRect.y, cl, cl, 8)
      .lineStyle(3, 0xffffff).lineBetween(this.closeRect.x + 10, this.closeRect.y + 10, this.closeRect.right - 10, this.closeRect.bottom - 10)
      .lineBetween(this.closeRect.right - 10, this.closeRect.y + 10, this.closeRect.x + 10, this.closeRect.bottom - 10);

    this.banner = txt(Math.min(40, Math.max(24, c * 0.9)), '#ffffff').setOrigin(0.5).setDepth(20)
      .setBackgroundColor('#23213bdd').setPadding(18, 10, 18, 10).setAlign('center');
    this.sub = txt(15, '#ffefd2').setOrigin(0.5, 0).setDepth(20);
    this.banner.setPosition(W / 2, this.oy + mh / 2);
    this.say('Tief Luft holen!', '');

    this.keys = this.input.keyboard!.addKeys('UP,DOWN,LEFT,RIGHT,W,A,S,D,ESC,SPACE,ENTER') as Record<string, Phaser.Input.Keyboard.Key>;
    this.input.keyboard!.on('keydown-ESC', () => this.finish(false));
    for (const k of ['SPACE', 'ENTER']) this.input.keyboard!.on(`keydown-${k}`, () => this.confirm());
    const onAction = () => this.confirm();
    this.game.events.on(EV.action, onAction);
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.closeRect.contains(p.x, p.y)) { controls.consumedDown = p.downTime; return this.finish(false); }
      if (this.phase === 'over') { controls.consumedDown = p.downTime; this.confirm(); }
    });
    const onResize = () => this.scene.restart(this.data0);
    this.scale.on('resize', onResize);
    this.events.once('shutdown', () => {
      this.game.events.off(EV.action, onAction);
      this.scale.off('resize', onResize);
    });

    this.time.delayedCall(1300, () => {
      if (this.phase !== 'ready') return;
      this.phase = 'play';
      this.banner.setText('Tauch!');
      this.sub.setText('');
      this.tweens.add({ targets: [this.banner, this.sub], alpha: 0, delay: 450, duration: 300 });
    });
    this.drawHud();
  }

  /** Put fish on random straight lanes (>= 5 free cells) away from the start, so every dive is a bit different. */
  private placeFish(count: number, pxScale: number) {
    const open = (x: number, y: number) => (this.rows[y]?.[x] ?? '#') !== '#';
    const lanes: { cells: [number, number][]; dx: number; dy: number }[] = [];
    for (let y = 0; y < this.rows.length; y++) {
      for (let x = 0; x < this.rows[0].length; x++) {
        for (const [dx, dy] of [[1, 0], [0, 1]]) {
          if (!open(x, y) || open(x - dx, y - dy)) continue;
          const cells: [number, number][] = [];
          while (open(x + dx * cells.length, y + dy * cells.length)) cells.push([x + dx * cells.length, y + dy * cells.length]);
          if (cells.length >= 5) lanes.push({ cells, dx, dy });
        }
      }
    }
    Phaser.Utils.Array.Shuffle(lanes);
    const used: [number, number][] = [];
    for (const lane of lanes) {
      if (this.fish.length >= count) break;
      const spots = lane.cells.filter(([x, y]) => Math.hypot(x + 0.5 - this.px, y + 0.5 - this.py) > 4 && used.every(([ux, uy]) => Math.hypot(ux - x, uy - y) > 3)
        && this.rings.every((r) => Math.hypot(r.x - x - 0.5, r.y - y - 0.5) > 1));
      if (!spots.length) continue;
      const [x, y] = Phaser.Utils.Array.GetRandom(spots);
      used.push([x, y]);
      const flip = Math.random() < 0.5 ? -1 : 1;
      const img = this.add.image(0, 0, 'fisch').setScale(pxScale * 1.05).setDepth(5);
      this.fish.push({ img, x: x + 0.5, y: y + 0.5, dx: lane.dx * flip, dy: lane.dy * flip });
    }
  }

  private say(main: string, sub: string) {
    this.banner.setText(main).setAlpha(1);
    this.sub.setText(sub).setAlpha(1).setPosition(this.banner.x, this.banner.y + this.banner.height / 2 + 8);
  }

  private solid(cx: number, cy: number) {
    return (this.rows[cy]?.[cx] ?? '#') === '#';
  }

  private box(x: number, y: number, h: number) {
    return [[x - h, y - h], [x + h, y - h], [x - h, y + h], [x + h, y + h]]
      .some(([bx, by]) => this.solid(Math.floor(bx), Math.floor(by)));
  }

  private input2(): { x: number; y: number } {
    const k = this.keys;
    let x = 0, y = 0;
    if (k.LEFT.isDown || k.A.isDown) x -= 1;
    if (k.RIGHT.isDown || k.D.isDown) x += 1;
    if (k.UP.isDown || k.W.isDown) y -= 1;
    if (k.DOWN.isDown || k.S.isDown) y += 1;
    const pad = controls.padDir;
    if (pad === 'left') x = -1;
    if (pad === 'right') x = 1;
    if (pad === 'up') y = -1;
    if (pad === 'down') y = 1;
    const p = this.input.activePointer;
    if (!x && !y && p.isDown && !this.closeRect.contains(p.x, p.y) && !controls.hitsUI(p.x, p.y)) {
      const dx = (p.x - this.ox) / this.cell - this.px, dy = (p.y - this.oy) / this.cell - this.py;
      if (Math.hypot(dx, dy) > 0.25) { x = dx; y = dy; }
    }
    const len = Math.hypot(x, y);
    return len > 0 ? { x: x / len, y: y / len } : { x: 0, y: 0 };
  }

  private moveBy(dx: number, dy: number) {
    let nx = this.px + dx;
    if (this.box(nx, this.py, HALF)) nx = dx > 0 ? Math.floor(nx + HALF) - HALF - 0.001 : Math.floor(nx - HALF) + 1 + HALF + 0.001;
    this.px = nx;
    let ny = this.py + dy;
    if (this.box(this.px, ny, HALF)) ny = dy > 0 ? Math.floor(ny + HALF) - HALF - 0.001 : Math.floor(ny - HALF) + 1 + HALF + 0.001;
    this.py = ny;
  }

  update(_t: number, delta: number) {
    // the game speed from the dev menu also speeds up or slows down swimming
    const dt = (Math.min(delta, 50) / 1000) * (195 / controls.stepMs);
    const time = this.time.now;
    if (this.phase === 'play') {
      const v = this.input2();
      if (v.x || v.y) this.face = Math.abs(v.x) > Math.abs(v.y) ? (v.x < 0 ? 'left' : 'right') : v.y < 0 ? 'up' : 'down';
      const sp = SPEED * (this.slow > 0 ? 0.4 : 1);
      this.moveBy((v.x * sp + this.kx) * dt, (v.y * sp + this.ky) * dt);
      const decay = Math.pow(0.02, dt);
      this.kx *= decay; this.ky *= decay;
      this.slow = Math.max(0, this.slow - dt);
      this.air -= dt;

      for (const f of this.fish) {
        const nx = f.x + f.dx * FISH_SPEED * dt, ny = f.y + f.dy * FISH_SPEED * dt;
        if (this.solid(Math.floor(nx + f.dx * 0.5), Math.floor(ny + f.dy * 0.5))) { f.dx = -f.dx; f.dy = -f.dy; } else { f.x = nx; f.y = ny; }
        const d = Math.hypot(f.x - this.px, f.y - this.py);
        if (d < 0.6 && this.slow <= 0) {
          // bump: slow down and get pushed away a bit, no damage
          this.slow = 1;
          const ax = (this.px - f.x) / (d || 1), ay = (this.py - f.y) / (d || 1);
          this.kx = ax * 5; this.ky = ay * 5;
          f.dx = -f.dx; f.dy = -f.dy;
          this.tweens.add({ targets: this.player, alpha: 0.35, duration: 90, yoyo: true, repeat: 3, onComplete: () => this.player.setAlpha(1) });
        }
      }
      for (const r of this.rings) {
        if (!r.got && Math.hypot(r.x - this.px, r.y - this.py) < 0.65) this.take(r);
      }
      this.bubbleT -= dt;
      if (this.bubbleT <= 0) { this.bubbleT = 0.45; this.bubble(); }
      if (this.air <= 0) { this.air = 0; this.finish(true, 'Luft alle!'); }
    }
    this.player.setFrame(`spieler-${this.face}-${Math.floor(time / 220) % 2}`);
    this.place();
    this.drawHud();
  }

  private place() {
    const c = this.cell;
    this.player.setPosition(this.ox + this.px * c, this.oy + this.py * c + Math.sin(this.time.now / 260) * c * 0.03);
    for (const f of this.fish) {
      f.img.setPosition(this.ox + f.x * c, this.oy + f.y * c);
      f.img.setFlipX(f.dx < 0).setAngle(f.dy ? (f.dy > 0 ? 90 : -90) : 0);
    }
  }

  private bubble() {
    const b = this.add.circle(this.player.x + (Math.random() - 0.5) * this.cell * 0.3, this.player.y - this.cell * 0.3, Math.max(2, this.cell * 0.07), 0xffffff, 0.8).setDepth(11);
    this.tweens.add({ targets: b, y: b.y - this.cell * 1.2, x: b.x + (Math.random() - 0.5) * this.cell * 0.4, alpha: 0, duration: 900, onComplete: () => b.destroy() });
  }

  private take(r: Ring) {
    r.got = true;
    this.tweens.add({ targets: r.img, scale: r.img.scale * 2, alpha: 0, y: r.img.y - this.cell * 0.4, duration: 350, onComplete: () => r.img.destroy() });
    for (let i = 0; i < 6; i++) {
      const s = this.add.circle(r.img.x, r.img.y, 3, 0xffe27a).setDepth(12);
      const a = (i / 6) * Math.PI * 2;
      this.tweens.add({ targets: s, x: s.x + Math.cos(a) * this.cell * 0.7, y: s.y + Math.sin(a) * this.cell * 0.7, alpha: 0, duration: 400, onComplete: () => s.destroy() });
    }
    if (this.rings.every((x) => x.got)) this.finish(true, 'Geschafft!');
  }

  private drawHud() {
    const got = this.rings.filter((r) => r.got).length;
    this.ringText.setText(`Ringe ${got}/${this.rings.length}`);
    const { x, y, width, height } = this.barRect;
    const f = Math.max(0, this.air / this.def.air);
    const col = f > 0.5 ? 0x5fd36f : f > 0.25 ? 0xf2b53b : 0xea5c4e;
    this.airBar.clear()
      .fillStyle(0x272441).fillRoundedRect(x - 2, y - 2, width + 4, height + 4, 8)
      .fillStyle(0x3b3a5c).fillRoundedRect(x, y, width, height, 6)
      .fillStyle(col).fillRoundedRect(x, y, Math.max(0, width * f), height, 6);
  }

  private confirm() {
    if (this.phase === 'over' && this.time.now - this.overAt > 500) this.finish(true);
  }

  /** First call with a message ends the dive and shows the result; the next confirm closes the scene. */
  private finish(finished: boolean, msg?: string) {
    const got = this.rings.filter((r) => r.got).length;
    if (!finished && this.phase !== 'over') return this.close({ score: got, finished: false });
    if (this.phase !== 'over') {
      this.phase = 'over';
      this.overAt = this.time.now;
      this.tweens.killTweensOf([this.banner, this.sub]);
      this.say(`${msg ?? 'Geschafft!'}  ${got} von ${this.rings.length} Ringen`, this.sys.game.device.input.touch ? 'Tippe zum Weitermachen' : 'Leertaste oder Klick zum Weitermachen');
      return;
    }
    this.close({ score: got, finished: true });
  }

  private close(r: { score: number; finished: boolean }) {
    if (this.closed) return; // Space reaches us twice (own key handler and the UI action event)
    this.closed = true;
    this.game.events.emit(EV.miniDone, { id: this.data0.id, ...r });
    this.scene.stop();
  }
}

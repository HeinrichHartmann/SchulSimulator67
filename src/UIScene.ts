import Phaser from 'phaser';
import type { Dir } from './art';
import { controls, EV } from './controls';

const FONT = 'system-ui, sans-serif';
const RES = Math.min(3, window.devicePixelRatio || 1);

// Screen-space overlay with its own unzoomed camera: hint, room name,
// dialogue box and (on touch devices) a virtual D-pad plus action button.
export class UIScene extends Phaser.Scene {
  private hint!: Phaser.GameObjects.Text;
  private roomLabel!: Phaser.GameObjects.Text;
  private box!: Phaser.GameObjects.Graphics;
  private boxName!: Phaser.GameObjects.Text;
  private boxText!: Phaser.GameObjects.Text;
  private boxMore!: Phaser.GameObjects.Text;
  private pad!: Phaser.GameObjects.Graphics;
  private actionLabel!: Phaser.GameObjects.Text;
  private lines: string[] = [];
  private touch = false;
  private padPointer: number | null = null;
  // layout (screen px), recomputed on resize
  private padC = { x: 0, y: 0, r: 0 };
  private actC = { x: 0, y: 0, r: 0 };

  constructor() {
    super('ui');
  }

  create() {
    this.touch = this.sys.game.device.input.touch;
    const txt = (size: number, color = '#ffffff') =>
      this.add.text(0, 0, '', { fontFamily: FONT, fontSize: `${size}px`, color, resolution: RES });

    this.hint = txt(13, '#f4ecd8')
      .setBackgroundColor('#00000080')
      .setPadding(6, 4, 6, 4)
      .setText(this.touch ? 'Steuerkreuz: laufen · A: sprechen' : 'Pfeiltasten/WASD: laufen · Leertaste/Enter: sprechen');
    this.roomLabel = txt(18).setOrigin(0.5, 0).setStroke('#2b2135', 4).setAlpha(0);

    this.pad = this.add.graphics();
    this.actionLabel = txt(26).setOrigin(0.5).setText('A');

    this.box = this.add.graphics();
    this.boxName = txt(15, '#f2c94c').setFontStyle('bold');
    this.boxText = txt(17, '#ffffff');
    this.boxMore = txt(14, '#f2c94c').setOrigin(1, 1).setText('▼');
    this.showBox(false);

    // keyboard action
    const kb = this.input.keyboard!;
    kb.on('keydown-SPACE', () => this.action());
    kb.on('keydown-ENTER', () => this.action());

    // pointer: D-pad, action button, or tap to advance dialogue
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.touch && this.inCircle(p, this.actC)) {
        controls.consumedDown = p.downTime;
        return this.action();
      }
      if (this.touch && this.inCircle(p, this.padC, 1.3)) {
        this.padPointer = p.id;
        this.updatePad(p);
        return;
      }
      if (controls.dialogOpen) {
        controls.consumedDown = p.downTime;
        this.action();
      }
    });
    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (p.id === this.padPointer) this.updatePad(p);
    });
    const release = (p: Phaser.Input.Pointer) => {
      if (p.id === this.padPointer) {
        this.padPointer = null;
        controls.padDir = null;
        this.drawPad();
      }
    };
    this.input.on('pointerup', release);
    this.input.on('pointerupoutside', release);

    controls.hitsUI = (x, y) =>
      controls.dialogOpen ||
      (this.touch && (this.inCircle({ x, y }, this.actC) || this.inCircle({ x, y }, this.padC, 1.3)));

    this.game.events.on(EV.dialog, (d: { name: string; lines: string[] }) => this.openDialog(d.name, d.lines));
    this.game.events.on(EV.room, (name: string) => this.showRoom(name));
    this.scale.on('resize', () => this.layout());
    this.layout();
  }

  private inCircle(p: { x: number; y: number }, c: { x: number; y: number; r: number }, scale = 1) {
    return Math.hypot(p.x - c.x, p.y - c.y) <= c.r * scale;
  }

  private layout() {
    const { width, height } = this.scale;
    const u = Math.min(width, height);
    this.hint.setPosition(8, 8);
    this.roomLabel.setPosition(width / 2, 40);
    this.padC = { x: 24 + u * 0.17, y: height - 24 - u * 0.17, r: u * 0.17 };
    this.actC = { x: width - 24 - u * 0.1, y: height - 24 - u * 0.14, r: u * 0.1 };
    this.actionLabel.setPosition(this.actC.x, this.actC.y).setVisible(this.touch && !controls.dialogOpen);
    this.drawPad();
    if (controls.dialogOpen) this.drawBox();
  }

  private drawPad() {
    const g = this.pad.clear();
    if (!this.touch || controls.dialogOpen) return;
    const { x, y, r } = this.padC;
    const s = r * 0.42; // arm half-width
    g.fillStyle(0x000000, 0.25).fillCircle(x, y, r);
    const arms: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
    for (const [d, dx, dy] of arms) {
      const on = controls.padDir === d;
      g.fillStyle(0xf4ecd8, on ? 0.75 : 0.4);
      const cx = x + dx * r * 0.55, cy = y + dy * r * 0.55;
      g.fillRoundedRect(cx - s, cy - s, s * 2, s * 2, 6);
      // little arrow
      g.fillStyle(0x2b2135, 0.7);
      const a = s * 0.5;
      g.fillTriangle(
        cx + dx * a, cy + dy * a,
        cx - dx * a * 0.3 + dy * a, cy - dy * a * 0.3 + dx * a,
        cx - dx * a * 0.3 - dy * a, cy - dy * a * 0.3 - dx * a,
      );
    }
    const c = this.actC;
    g.fillStyle(0xe0524a, 0.7).fillCircle(c.x, c.y, c.r);
    g.lineStyle(3, 0xffffff, 0.6).strokeCircle(c.x, c.y, c.r);
  }

  private updatePad(p: Phaser.Input.Pointer) {
    const dx = p.x - this.padC.x, dy = p.y - this.padC.y;
    let dir: Dir | null = null;
    if (Math.hypot(dx, dy) > this.padC.r * 0.2) {
      dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 'left' : 'right') : dy < 0 ? 'up' : 'down';
    }
    if (dir !== controls.padDir) {
      controls.padDir = dir;
      this.drawPad();
    }
  }

  private action() {
    if (controls.dialogOpen) this.nextLine();
    else this.game.events.emit(EV.action);
  }

  private openDialog(name: string, lines: string[]) {
    this.lines = [...lines];
    this.boxName.setText(name);
    controls.dialogOpen = true;
    controls.padDir = null;
    this.padPointer = null;
    this.showBox(true);
    this.nextLine();
  }

  private nextLine() {
    const line = this.lines.shift();
    if (line === undefined) {
      controls.dialogOpen = false;
      this.showBox(false);
      return;
    }
    this.boxText.setText(line);
    this.boxMore.setText(this.lines.length ? '▼ weiter' : '✕ schließen');
    this.drawBox();
  }

  private showBox(on: boolean) {
    [this.box, this.boxName, this.boxText, this.boxMore].forEach((o) => o.setVisible(on));
    this.layout();
  }

  private drawBox() {
    const { width, height } = this.scale;
    const w = Math.min(width - 16, 640);
    const h = Math.max(110, Math.min(160, height * 0.22));
    const x = (width - w) / 2, y = height - h - 12;
    this.box.clear()
      .fillStyle(0x2b2135, 0.94).fillRoundedRect(x, y, w, h, 10)
      .lineStyle(3, 0xf4ecd8, 1).strokeRoundedRect(x, y, w, h, 10);
    this.boxName.setPosition(x + 14, y + 10);
    this.boxText.setPosition(x + 14, y + 34).setWordWrapWidth(w - 28);
    this.boxMore.setPosition(x + w - 12, y + h - 8);
  }

  private showRoom(name: string) {
    this.tweens.killTweensOf(this.roomLabel);
    this.roomLabel.setText(name).setAlpha(1);
    this.tweens.add({ targets: this.roomLabel, alpha: 0, delay: 1600, duration: 600 });
  }
}

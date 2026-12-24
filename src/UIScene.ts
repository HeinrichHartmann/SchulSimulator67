import Phaser from 'phaser';
import type { Dir } from './art';
import { controls, EV } from './controls';

const FONT = 'system-ui, sans-serif';
const RES = Math.min(3, window.devicePixelRatio || 1);

// Screen-space overlay with its own unzoomed camera: hint, room name,
// dialogue box and (on touch devices) a virtual D-pad plus action button.
export class UIScene extends Phaser.Scene {
  private hint!: Phaser.GameObjects.Text;
  private banner!: Phaser.GameObjects.Graphics;
  private portrait!: Phaser.GameObjects.Image;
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

    this.banner = this.add.graphics().setAlpha(0);
    this.hint = txt(14, '#ffefd2').setOrigin(0.5)
      .setBackgroundColor('#23213bef').setPadding(14, 7, 14, 7)
      .setText(this.touch ? 'Steuerkreuz: laufen   ·   A: sprechen' : 'Pfeiltasten / WASD: laufen    •    Leertaste / Enter: sprechen');
    this.roomLabel = txt(17, '#fff4d6').setFontStyle('bold').setOrigin(0.5).setAlpha(0);

    this.pad = this.add.graphics();
    this.actionLabel = txt(26).setOrigin(0.5).setText('A');

    this.box = this.add.graphics();
    this.portrait = this.add.image(0, 0, 'chars', 'spieler-down-0');
    this.boxName = txt(16, '#954039').setFontStyle('bold');
    this.boxText = txt(17, '#302940').setLineSpacing(3);
    this.boxMore = txt(14, '#31676e').setFontStyle('bold').setOrigin(1, 1);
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

    this.game.events.on(EV.dialog, (d: { name: string; look: string; lines: string[] }) => {
      this.portrait.setFrame(`${d.look}-down-0`);
      this.openDialog(d.name, d.lines);
    });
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
    const hintY = this.touch && height > width ? 90 : height - 26;
    this.hint.setPosition(width / 2, hintY).setVisible(!controls.dialogOpen)
      .setScale(Math.min(1, (width - 12) / this.hint.width));
    const label = this.roomLabel;
    label.setScale(Math.min(1, (width - 76) / Math.max(1, label.width)));
    label.setPosition(width / 2, 32);
    const half = Math.ceil(label.displayWidth / 2) + 33;
    const g = this.banner.clear().setPosition(width / 2, 32);
    g.fillStyle(0x17162d).fillRoundedRect(-half, -19, half * 2, 42, 10)
      .fillStyle(0x343452).fillRoundedRect(-half, -19, half * 2, 38, 10)
      .lineStyle(2, 0xffcf70).strokeRoundedRect(-half, -19, half * 2, 38, 10);
    for (const x of [17 - half, half - 17]) {
      g.fillStyle(0xffcf70).fillRect(x - 2, -7, 4, 14).fillRect(x - 6, -2, 12, 4);
    }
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
    g.fillStyle(0x272441, 0.6).fillCircle(x, y, r);
    const arms: [Dir, number, number][] = [['up', 0, -1], ['down', 0, 1], ['left', -1, 0], ['right', 1, 0]];
    for (const [d, dx, dy] of arms) {
      const on = controls.padDir === d;
      g.fillStyle(on ? 0xffcf70 : 0xfff2d4, on ? 1 : 0.72);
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
    g.fillStyle(0x7b3447, 0.9).fillCircle(c.x, c.y + 4, c.r);
    g.fillStyle(0xea5c4e, 0.92).fillCircle(c.x, c.y, c.r);
    g.lineStyle(3, 0xffefbd).strokeCircle(c.x, c.y, c.r);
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
    [this.box, this.portrait, this.boxName, this.boxText, this.boxMore].forEach((o) => o.setVisible(on));
    this.layout();
  }

  private drawBox() {
    const { width, height } = this.scale;
    const w = Math.min(width - 16, 640);
    const inset = w < 460 ? 76 : 98;
    this.boxText.setWordWrapWidth(w - inset - 16);
    const h = Math.max(118, this.boxText.height + 78);
    const x = (width - w) / 2, y = height - h - 16;
    this.box.clear()
      .fillStyle(0x272441).fillRoundedRect(x - 3, y - 3, w + 6, h + 10, 14)
      .fillStyle(0xfff6dd).fillRoundedRect(x, y, w, h, 11)
      .lineStyle(2, 0xefbb72).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 7)
      .fillStyle(0x9addcc).fillRoundedRect(x + 14, y + 18, inset - 24, inset - 24, 9);
    this.portrait.setPosition(x + inset / 2 + 2, y + inset / 2 + 6).setScale(inset < 90 ? 3 : 4);
    this.boxName.setPosition(x + inset, y + 14);
    this.boxText.setPosition(x + inset, y + 39);
    this.boxMore.setPosition(x + w - 18, y + h - 12);
  }

  private showRoom(name: string) {
    const targets = [this.banner, this.roomLabel];
    this.tweens.killTweensOf(targets);
    this.banner.setAlpha(1);
    this.roomLabel.setText(name).setAlpha(1);
    this.layout();
    this.tweens.add({ targets, alpha: 0, delay: 2200, duration: 600 });
  }
}

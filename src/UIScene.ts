import Phaser from 'phaser';
import type { Dir } from './art';
import { METER } from './chase';
import { controls, EV } from './controls';
import { applyEffects, getNode, getStory, missionStatus, onStateChange, state, type Choice, type DialogNode } from './story';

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
  private mode: 'none' | 'dialog' | 'bag' = 'none';
  private node: DialogNode | null = null;
  private who = { name: '', look: 'spieler' };
  private choiceObjs: { g: Phaser.GameObjects.Graphics; t: Phaser.GameObjects.Text; rect: Phaser.Geom.Rectangle }[] = [];
  private choiceIdx = 0;
  private pendingPlay: string | null = null;
  private tracker!: Phaser.GameObjects.Text;
  private bag!: Phaser.GameObjects.Graphics;
  private bagBadge!: Phaser.GameObjects.Text;
  private bagObjs: Phaser.GameObjects.GameObject[] = [];
  private bagC = { x: 0, y: 0, r: 0 };
  private hintOn = true;
  private starText!: Phaser.GameObjects.Text;
  private starIcon!: Phaser.GameObjects.Image;
  private stars = 0;
  private roomTag!: Phaser.GameObjects.Text;
  private actCaption!: Phaser.GameObjects.Text;
  private keyPill!: Phaser.GameObjects.Text;
  private targetLabel: string | null = null;
  private touch = false;
  private chase: { text: string; level: number } | null = null;
  private chaseBox!: Phaser.GameObjects.Graphics;
  private chaseText!: Phaser.GameObjects.Text;
  private chaseMs = 0; // time until the chase message hides by itself (0: stays)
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
      .setText(this.touch ? 'Steuerkreuz: laufen   ·   A: Aktion (sprechen, untersuchen, bauen)' : 'Pfeiltasten / WASD: laufen   •   I: Rucksack');
    this.time.delayedCall(14000, () => { this.hintOn = false; this.layout(); });
    this.tracker = txt(13, '#e9f7ff').setBackgroundColor('#23213bdd').setPadding(10, 6, 10, 6).setLineSpacing(3);
    this.chaseBox = this.add.graphics();
    this.chaseText = txt(16, '#ffe9c4').setFontStyle('bold');
    // star counter: the currency, always visible (like coins in Mario)
    this.starText = txt(22, '#ffe27a').setFontStyle('bold').setOrigin(1, 0.5)
      .setBackgroundColor('#23213bdd').setPadding(40, 5, 14, 5);
    this.starIcon = this.add.image(0, 0, 'items', 'stern').setScale(2);
    this.bag = this.add.graphics();
    this.bagBadge = txt(13, '#ffffff').setFontStyle('bold').setOrigin(0.5).setBackgroundColor('#ea5c4e').setPadding(5, 1, 5, 1);
    this.roomLabel = txt(17, '#fff4d6').setFontStyle('bold').setOrigin(0.5).setAlpha(0);

    this.pad = this.add.graphics();
    this.actionLabel = txt(26).setOrigin(0.5).setText('A');
    this.actCaption = txt(14, '#fff4d6').setFontStyle('bold').setOrigin(0.5, 1)
      .setBackgroundColor('#23213bee').setPadding(8, 3, 8, 3);
    this.keyPill = txt(15, '#fff4d6').setFontStyle('bold').setOrigin(1, 0.5)
      .setBackgroundColor('#23213bee').setPadding(12, 7, 12, 7);
    // small permanent room name, shown after the big banner has faded
    this.roomTag = txt(13, '#fff4d6').setFontStyle('bold').setOrigin(0.5, 0)
      .setBackgroundColor('#23213bcc').setPadding(10, 3, 10, 3).setAlpha(0);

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
    kb.on('keydown-E', () => this.action());
    kb.on('keydown-I', () => (this.mode === 'bag' ? this.closeBag() : this.mode === 'none' && !controls.minigame && this.openBag()));
    kb.on('keydown-ESC', () => this.mode === 'bag' && this.closeBag());
    for (const k of ['UP', 'W']) kb.on(`keydown-${k}`, () => this.moveChoice(-1));
    for (const k of ['DOWN', 'S']) kb.on(`keydown-${k}`, () => this.moveChoice(1));
    ['ONE', 'TWO', 'THREE', 'FOUR'].forEach((k, i) => kb.on(`keydown-${k}`, () => this.choiceObjs[i] && this.pickChoice(i)));

    // pointer: D-pad, action button, or tap to advance dialogue
    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (this.mode === 'bag') {
        controls.consumedDown = p.downTime;
        return this.closeBag();
      }
      if (this.mode === 'dialog') {
        controls.consumedDown = p.downTime;
        if (this.choiceObjs.length) {
          const i = this.choiceObjs.findIndex((c) => c.rect.contains(p.x, p.y));
          if (i >= 0) this.pickChoice(i);
          return;
        }
        return this.nextLine();
      }
      if (!this.touch && this.keyPill.getBounds().contains(p.x, p.y)) {
        controls.consumedDown = p.downTime;
        return this.action();
      }
      if (!controls.minigame && this.inCircle(p, this.bagC)) {
        controls.consumedDown = p.downTime;
        return this.openBag();
      }
      if (this.touch && this.inCircle(p, this.actC)) {
        controls.consumedDown = p.downTime;
        return this.action();
      }
      if (this.touch && this.inCircle(p, this.padC, 1.3)) {
        this.padPointer = p.id;
        this.updatePad(p);
        return;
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
      (!controls.minigame && this.inCircle({ x, y }, this.bagC)) ||
      (!this.touch && this.keyPill.getBounds().contains(x, y)) ||
      (this.touch && (this.inCircle({ x, y }, this.actC) || this.inCircle({ x, y }, this.padC, 1.3)));

    this.game.events.on(EV.dialog, (d: { name: string; look: string; node: DialogNode }) => this.openDialog(d.name, d.look, d.node));
    const unsub = onStateChange(() => this.refreshHud());
    this.events.once('shutdown', unsub);
    this.game.events.on(EV.room, (name: string) => this.showRoom(name));
    this.game.events.on(EV.target, (label: string | null) => {
      this.targetLabel = label;
      this.layout();
    });
    this.game.events.on(EV.chase, (c: { text: string; level: number; ms?: number } | null) => {
      this.chase = c;
      this.chaseMs = c?.ms ?? 0;
      this.layout();
    });
    this.scale.on('resize', () => this.layout());
    this.layout();
    this.refreshHud();
    controls.uiReady = true;
    if (new URLSearchParams(location.search).has('bag')) this.openBag(); // dev: ?bag
    this.game.events.emit(EV.ready);
  }

  update(_time: number, delta: number) {
    if (!this.chaseMs || this.mode !== 'none' || controls.minigame) return; // hidden right now, so do not count
    this.chaseMs = Math.max(0, this.chaseMs - delta);
    if (this.chaseMs) return;
    this.chase = null;
    this.layout();
  }

  private inCircle(p: { x: number; y: number }, c: { x: number; y: number; r: number }, scale = 1) {
    return Math.hypot(p.x - c.x, p.y - c.y) <= c.r * scale;
  }

  private layout() {
    const { width, height } = this.scale;
    const u = Math.min(width, height);
    const quiet = this.mode === 'none' && !controls.minigame;
    this.tracker.setWordWrapWidth(Math.min(width - 90, 320)).setPosition(10, 62).setVisible(quiet && !this.chase);
    this.drawChase(quiet);
    const hintY = this.touch && height > width ? 62 + this.tracker.height + 30 : this.touch ? height - 26 : height - 76;
    this.hint.setPosition(width / 2, hintY).setVisible(quiet && this.hintOn)
      .setScale(Math.min(1, (width - 12) / this.hint.width));
    this.starText.setPosition(width - 10, 32);
    this.starIcon.setPosition(this.starText.x - this.starText.width + 22, 32);
    this.bagC = { x: width - 36, y: 92, r: 26 };
    this.bag.setVisible(quiet);
    this.bagBadge.setPosition(this.bagC.x + 18, this.bagC.y - 18);
    this.bagBadge.setVisible(quiet && Object.entries(state.items).some(([id, n]) => id !== 'stern' && n > 0));
    this.drawBag();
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
    this.actCaption.setText(this.targetLabel ?? '').setPosition(this.actC.x, this.actC.y - this.actC.r - 8)
      .setVisible(this.touch && quiet && !!this.targetLabel);
    this.actionLabel.setAlpha(this.targetLabel ? 1 : 0.6);
    this.keyPill.setText(`[Leertaste]  ${this.targetLabel ?? 'Aktion'}`)
      .setPosition(width - 16, height - 34).setAlpha(this.targetLabel ? 1 : 0.55)
      .setVisible(!this.touch && quiet);
    this.roomTag.setPosition(width / 2, 8).setScale(Math.min(1, (width - 100) / Math.max(1, this.roomTag.width)));
    this.drawPad();
    if (this.mode === 'dialog') this.drawBox();
  }

  /** Chase display in place of the mission tracker: text plus a meter in warm orange. */
  private drawChase(quiet: boolean) {
    const g = this.chaseBox.clear(), t = this.chaseText, c = this.chase;
    t.setVisible(quiet && !!c);
    if (!quiet || !c) return;
    t.setWordWrapWidth(Math.min(this.scale.width - 110, 320)).setText(c.text).setPosition(22, 70);
    const seg = 28, gap = 4;
    const w = Math.max(t.width, METER * (seg + gap) - gap) + 24, h = t.height + 34;
    g.fillStyle(0x23213b, 0.92).fillRoundedRect(10, 62, w, h, 10).lineStyle(2, 0xffa63d).strokeRoundedRect(10, 62, w, h, 10);
    for (let i = 0; i < METER; i++) {
      g.fillStyle(i < c.level ? 0xffa63d : 0x4a4668).fillRoundedRect(22 + i * (seg + gap), 62 + h - 20, seg, 10, 4);
    }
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
    const ready = !!this.targetLabel;
    g.fillStyle(0x7b3447, ready ? 0.9 : 0.5).fillCircle(c.x, c.y + 4, c.r);
    g.fillStyle(ready ? 0xf2a93b : 0xea5c4e, ready ? 1 : 0.6).fillCircle(c.x, c.y, c.r);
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
    if (this.mode === 'bag') return this.closeBag();
    if (this.mode === 'dialog') return this.choiceObjs.length ? this.pickChoice(this.choiceIdx) : this.nextLine();
    this.game.events.emit(EV.action);
  }

  private openDialog(name: string, look: string, node: DialogNode) {
    this.who = { name, look };
    this.mode = 'dialog';
    controls.dialogOpen = true;
    controls.padDir = null;
    this.padPointer = null;
    this.showBox(true);
    this.showNode(node);
  }

  private showNode(node: DialogNode) {
    this.node = node;
    const who = node.who ?? this.who;
    this.boxName.setText(who.name);
    this.portrait.setFrame(`${who.look ?? 'spieler'}-down-0`);
    applyEffects(node);
    if (node.play) this.pendingPlay = node.play;
    this.lines = [...node.lines];
    this.nextLine();
  }

  private nextLine() {
    const line = this.lines.shift();
    if (line === undefined) {
      if (this.node?.next) return this.showNode(getNode(this.node.next));
      return this.closeDialog();
    }
    this.boxText.setText(line);
    const last = this.lines.length === 0;
    this.clearChoices();
    if (last && this.node?.choices) {
      this.boxMore.setText('');
      this.makeChoices(this.node.choices);
    } else {
      this.boxMore.setText(!last || this.node?.next ? '▼ weiter' : '✕ schließen');
    }
    this.drawBox();
  }

  private closeDialog() {
    this.clearChoices();
    this.node = null;
    this.mode = 'none';
    controls.dialogOpen = false;
    this.showBox(false);
    const play = this.pendingPlay;
    this.pendingPlay = null;
    if (play) this.game.events.emit(EV.play, play);
  }

  private makeChoices(choices: Choice[]) {
    this.choiceIdx = 0;
    this.choiceObjs = choices.map((c, i) => ({
      g: this.add.graphics(),
      t: this.add.text(0, 0, `${i + 1}  ${c.text}`, { fontFamily: FONT, fontSize: '16px', color: '#302940', resolution: RES }),
      rect: new Phaser.Geom.Rectangle(),
    }));
  }

  private clearChoices() {
    for (const c of this.choiceObjs) { c.g.destroy(); c.t.destroy(); }
    this.choiceObjs = [];
  }

  private moveChoice(d: number) {
    if (!this.choiceObjs.length) return;
    this.choiceIdx = (this.choiceIdx + d + this.choiceObjs.length) % this.choiceObjs.length;
    this.drawBox();
  }

  private pickChoice(i: number) {
    const choice = this.node?.choices?.[i];
    if (!choice) return;
    this.clearChoices();
    applyEffects(choice);
    if (choice.play) this.pendingPlay = choice.play;
    if (choice.next) this.showNode(getNode(choice.next));
    else this.closeDialog();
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

    // answer buttons stacked above the box
    let top = y - 10;
    for (let i = this.choiceObjs.length - 1; i >= 0; i--) {
      const c = this.choiceObjs[i];
      c.t.setWordWrapWidth(w - 40);
      const bh = c.t.height + 22;
      top -= bh;
      c.rect.setTo(x, top, w, bh);
      const on = i === this.choiceIdx;
      c.g.clear()
        .fillStyle(0x272441).fillRoundedRect(x - 2, top - 2, w + 4, bh + 6, 12)
        .fillStyle(on ? 0xffe08a : 0xfff6dd).fillRoundedRect(x, top, w, bh, 10)
        .lineStyle(2, on ? 0xea5c4e : 0xefbb72).strokeRoundedRect(x + 3, top + 3, w - 6, bh - 6, 7);
      c.t.setPosition(x + 18, top + 11);
      top -= 8;
    }
  }

  // ---- HUD: mission tracker and backpack ----

  private refreshHud() {
    const m = missionStatus();
    this.tracker.setText(`${m.done ? '★' : '❄'} ${m.title}\n${m.text}`);
    const stars = state.items.stern ?? 0;
    this.starText.setText(String(stars));
    if (stars > this.stars) {
      this.tweens.add({ targets: [this.starText, this.starIcon], scale: '*=1.25', duration: 140, yoyo: true, repeat: 1 });
    }
    this.stars = stars;
    const total = Object.entries(state.items).reduce((a, [id, n]) => a + (id === 'stern' ? 0 : n), 0);
    this.bagBadge.setText(String(total));
    this.layout();
  }

  private drawBag() {
    const { x, y, r } = this.bagC;
    const g = this.bag.clear();
    g.fillStyle(0x7b3447, 0.9).fillCircle(x, y + 3, r);
    g.fillStyle(0xf2c94c, 0.95).fillCircle(x, y, r);
    g.lineStyle(3, 0xffefbd).strokeCircle(x, y, r);
    // little backpack
    g.fillStyle(0x2b2135).fillRoundedRect(x - 11, y - 12, 22, 24, 7);
    g.fillStyle(0xc8643c).fillRoundedRect(x - 9, y - 10, 18, 20, 6);
    g.fillStyle(0xa25843).fillRoundedRect(x - 9, y - 10, 18, 8, 5);
    g.fillStyle(0xffe09b).fillRect(x - 3, y - 3, 6, 3);
    g.fillStyle(0x2b2135).fillRect(x - 7, y + 3, 14, 2).fillRect(x - 5, y + 5, 10, 4);
  }

  private openBag() {
    this.mode = 'bag';
    controls.dialogOpen = true;
    controls.padDir = null;
    this.padPointer = null;
    this.layout();
    const { width, height } = this.scale;
    const items = Object.entries(state.items).filter(([id, n]) => n > 0 && id !== 'stern');
    const w = Math.min(width - 24, 420), rowH = 62;
    const h = 108 + Math.max(1, items.length) * rowH;
    const x = (width - w) / 2, y = Math.max(8, (height - h) / 2);
    const mk = <T extends Phaser.GameObjects.GameObject>(o: T) => (this.bagObjs.push(o), o);
    mk(this.add.graphics())
      .fillStyle(0x272441).fillRoundedRect(x - 3, y - 3, w + 6, h + 6, 14)
      .fillStyle(0xfff6dd).fillRoundedRect(x, y, w, h, 11)
      .lineStyle(2, 0xefbb72).strokeRoundedRect(x + 5, y + 5, w - 10, h - 10, 7);
    const t = (tx: number, ty: number, str: string, size: number, color: string, bold = false) =>
      mk(this.add.text(tx, ty, str, { fontFamily: FONT, fontSize: `${size}px`, color, resolution: RES, fontStyle: bold ? 'bold' : 'normal', wordWrap: { width: w - 110 } }));
    t(x + 20, y + 16, '🎒 Rucksack', 20, '#954039', true);
    if (!items.length) t(x + 20, y + 62, 'Noch ist dein Rucksack leer. Schau dich überall um!', 16, '#302940');
    items.forEach(([id, n], i) => {
      const def = getStory().items[id];
      const ry = y + 56 + i * rowH;
      mk(this.add.graphics()).fillStyle(0x9addcc).fillRoundedRect(x + 18, ry, 52, 52, 9);
      mk(this.add.image(x + 44, ry + 26, 'items', id).setScale(3));
      t(x + 84, ry + 4, `${def?.name ?? id}  ×${n}`, 17, '#302940', true);
      t(x + 84, ry + 26, def?.desc ?? '', 13, '#5b5470');
    });
    t(x + w / 2 - 60, y + h - 26, 'Tippen zum Schließen', 13, '#31676e', true);
  }

  private closeBag() {
    this.bagObjs.forEach((o) => o.destroy());
    this.bagObjs = [];
    this.mode = 'none';
    controls.dialogOpen = false;
    this.layout();
    this.refreshHud();
  }

  private showRoom(name: string) {
    const targets = [this.banner, this.roomLabel];
    this.tweens.killTweensOf([...targets, this.roomTag]);
    this.banner.setAlpha(1);
    this.roomLabel.setText(name).setAlpha(1);
    this.roomTag.setText(name).setAlpha(0);
    this.layout();
    this.tweens.add({ targets, alpha: 0, delay: 2200, duration: 600 });
    this.tweens.add({ targets: this.roomTag, alpha: 1, delay: 2600, duration: 500 });
  }
}

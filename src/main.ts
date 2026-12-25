import Phaser from 'phaser';
import { BootScene } from './BootScene';
import { WorldScene } from './WorldScene';
import { UIScene } from './UIScene';
import { SwimScene } from './SwimScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  backgroundColor: '#1a1424',
  pixelArt: true,
  roundPixels: true,
  scale: {
    mode: Phaser.Scale.RESIZE,
    width: window.innerWidth,
    height: window.innerHeight,
  },
  input: { activePointers: 3 }, // D-pad + action button at the same time
  scene: [BootScene, WorldScene, SwimScene, UIScene],
});

if (import.meta.env.DEV) {
  (window as unknown as { game: Phaser.Game }).game = game; // dev: for debugging in the console
  // dev: window.__game text/test interface (docs/testing.md); not part of the production bundle
  void import('./debug').then((m) => (game.isBooted ? m.install(game) : game.events.once('ready', () => m.install(game))));
}

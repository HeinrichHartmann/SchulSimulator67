import Phaser from 'phaser';
import { BootScene } from './BootScene';
import { WorldScene } from './WorldScene';
import { UIScene } from './UIScene';

new Phaser.Game({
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
  scene: [BootScene, WorldScene, UIScene],
});

import Phaser from 'phaser';
import { makeCharacters, makeTileset } from './art';
import type { WorldDef } from './maps';

// Loads world.json, then every map listed in it; generates art; starts the game.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    this.load.json('world', 'maps/world.json');
    this.load.on('filecomplete-json-world', (_key: string, _type: string, data: WorldDef) => {
      for (const id of data.maps) this.load.json(`map:${id}`, `maps/${id}.json`);
    });
  }

  create() {
    makeTileset(this);
    makeCharacters(this);
    const world = this.cache.json.get('world') as WorldDef;
    this.scene.start('world', { ...world.start });
    this.scene.launch('ui');
  }
}

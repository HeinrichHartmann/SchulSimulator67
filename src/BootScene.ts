import Phaser from 'phaser';
import { makeCharacters, makeItems, makePalace, makeSwimArt, makeTileset } from './art';
import { initStory, presetFromUrl, type Story } from './story';
import { initChases, type ChaseData } from './chase';
import { initDevMenu } from './devmenu';
import type { WorldDef } from './maps';

const versioned = (path: string) => `${path}?v=${__DATA_VERSION__}`;

// Loads world.json, then every map listed in it; generates art; starts the game.
export class BootScene extends Phaser.Scene {
  constructor() {
    super('boot');
  }

  preload() {
    this.load.json('world', versioned('maps/world.json'));
    this.load.json('story', versioned('story/eispalast.json'));
    this.load.json('verfolgung', versioned('story/verfolgung.json'));
    this.load.json('mini:schwimmen', versioned('minigames/schwimmen.json'));
    this.load.on('filecomplete-json-world', (_key: string, _type: string, data: WorldDef) => {
      for (const id of data.maps) this.load.json(`map:${id}`, versioned(`maps/${id}.json`));
    });
  }

  create() {
    makeTileset(this);
    makeCharacters(this);
    makeItems(this);
    makePalace(this);
    makeSwimArt(this);
    const story = this.cache.json.get('story') as Story;
    const chases = this.cache.json.get('verfolgung') as ChaseData;
    for (const [id, node] of Object.entries(chases.nodes)) {
      if (story.nodes[id]) console.warn(`duplicate dialogue node '${id}' in verfolgung.json`);
      story.nodes[id] = node;
    }
    initStory(story);
    initChases(chases);
    initDevMenu();
    presetFromUrl();
    const world = this.cache.json.get('world') as WorldDef;
    // dev: ?start=map,x,y[&talk=nodeId] jumps somewhere; ?flags=..&items=..&nofade
    const q = new URLSearchParams(location.search).get('start')?.split(',');
    const start = q ? { map: q[0], x: Number(q[1]), y: Number(q[2]), talk: new URLSearchParams(location.search).get('talk') ?? undefined } : { map: world.start.map, x: world.start.x, y: world.start.y, face: world.start.face, talk: world.start.intro };
    this.scene.start('world', start);
    this.scene.launch('ui');
  }
}

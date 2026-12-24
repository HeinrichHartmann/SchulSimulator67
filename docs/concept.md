# SchulSimulator67: Game Concept

Working title. High-level concept; details, engine and scope of the first playable version are still open.

## Pitch
A browser-based 2D role-playing game set in a school. You walk around the school, talk to NPCs, solve quests,
collect and use items, and can also just do your own thing: garden, learn, draw, play football, chase classmates.
There is no end: the game keeps going and you explore at your own pace, a bit like Minecraft.

Made with and for the owner's child. The game is in **German**. Keep it fun, simple and kid-appropriate.

## Platform
- Runs in the browser, on **desktop and mobile**.
- Desktop: keyboard (arrow keys/WASD, one action key). Mobile: touch controls (virtual D-pad or tap-to-walk, action button).
- Fully playable on a small screen: big tap targets, simple menus.

## Look and feel
- Retro 2D graphics in the style of old console RPGs.
- **Top-down view**, camera looking straight down from above.
- Everything is **tile-based**: map, objects and characters sit on a grid. Simple, small tilesets.
- Simple sprites, few animation frames, chiptune-style sound (optional, later).

## World
A school with **multiple floors** (Stockwerke), connected by stairs.
- Classrooms (Klassenzimmer), e.g. Mathe, Deutsch, Kunst, Sachunterricht/Science
- Lehrerzimmer (staff room)
- Hallways (Flure), stairwells (Treppenhäuser)
- Further places: Schulhof (playground), Sportplatz (football field), Schulgarten (school garden), Kantine, Bibliothek, Turnhalle, Hausmeisterkeller, Toiletten
- Rooms are separate map areas; doors and stairs switch between them.
- Later: more areas (the school's surroundings), day/night or school-hours rhythm, special events.

## Characters
- **Player**: a pupil. Name and look can be chosen.
- **NPCs**: classmates, teachers, Hausmeister, Sekretärin, Kantinen-Personal and so on, each in a fitting place with a short personality.
- NPCs talk with the player via simple dialogue boxes.
- NPCs give **quests**, react to the player's progress, and some can be chased or played with.

## Core gameplay

### Quests
- Given by NPCs, in a quest log (Questbuch).
- Typical shapes: fetch an item, deliver something, find a person, solve a puzzle, win a small game.
- Many quests need an **inventory item** (e.g. a key from the Hausmeister opens the Keller; a lost pencil case goes back to its owner).
- Rewards: items, coins/points, new areas unlocked, new tools, new quests.

### Inventory
- Carry a limited set of items around the school.
- Items are picked up, given away, combined or used on objects and NPCs ("use shovel on garden bed").
- Items are quest items, tools (shovel, watering can), consumables (Pausenbrot) and collectibles.

### Infinite play
- The game has no final goal. Quests are not a fixed list: new ones keep appearing (hand-written plus generated or repeatable variants).
- The world stays alive and the player is free to ignore quests and just play.

### Free play activities
Things you can do at any time, with or without a quest:
- **Gardening**: with a shovel, dig, plant, water and harvest in the Schulgarten. Plants grow over time.
- **Learning in class**: in the right classroom, solve endless math puzzles, spelling/writing exercises or science questions. Difficulty adapts to the player. Right answers give rewards.
- **Art class**: draw on a tile/pixel canvas, save it and hang it in the school.
- **Sports and games**: play football on the Sportplatz, tag/chase classmates on the Schulhof.
- **Explore**: discover hidden rooms, secrets and items.

All of this is friendly: no violence and no failure states that punish the player. Mistakes just mean "try again".

## Progress and persistence
- Progress (position, inventory, quests, garden, drawings) is saved locally in the browser to start with.
- Accounts, cloud saves or multiplayer are not part of the concept for now.

## Open questions
- Engine/framework (e.g. Phaser, plain canvas, other) and how to author maps (e.g. Tiled).
- Scope of the first playable version, likely: one floor, 2 to 3 rooms, 2 to 3 NPCs, a handful of quests, an inventory and one free-play activity.
- Art source: self-drawn, free tilesets, or generated.
- How to generate endless quests and learning content while keeping them sensible for the child's age.
- Sound and music.

// Lanternfall Command — static configuration: board geometry, terrain rules,
// unit classes and the three campaign maps. Pure data, no behaviour.
export const COLS = 12;
export const ROWS = 9;
export const TILE = 64;
export const BOARD_X = 24;
export const BOARD_Y = 118;
export const VIEW_W = 1280;
export const VIEW_H = 800;

// Terrain keyed by the map legend character.
// cost: movement points to enter (Infinity = impassable).
// cover: hit-chance penalty for a defender standing here.
// guard: flat damage reduction for a defender standing here.
export const TERRAIN = {
  '.': { name: 'Meadow', cost: 1, cover: 0, guard: 0, blocksSight: false },
  'F': { name: 'Pinewood', cost: 2, cover: 25, guard: 1, blocksSight: false },
  'H': { name: 'High ground', cost: 2, cover: 10, guard: 0, blocksSight: false, high: true },
  '~': { name: 'River', cost: Infinity, cover: 0, guard: 0, blocksSight: false },
  '#': { name: 'Old wall', cost: Infinity, cover: 0, guard: 0, blocksSight: true },
  '*': { name: 'Lantern beacon', cost: 1, cover: 0, guard: 0, blocksSight: false, beacon: true },
};

// Player classes: distinct silhouette (shape), colour, move/attack ranges and
// one signature ability each. `range` is [min, max] in Manhattan tiles.
export const CLASSES = {
  knight: { label: 'Knight', shape: 'shield', color: '#4da3ff', hp: 34, move: 4, range: [1, 1], atk: 11, hit: 90, speed: 5,
    ability: 'Shieldwall', abilityText: 'Adjacent allies +3 guard.' },
  archer: { label: 'Archer', shape: 'bow', color: '#7ee081', hp: 22, move: 5, range: [2, 3], atk: 9, hit: 85, speed: 8,
    ability: 'Piercing shot', abilityText: 'Ignores terrain cover.' },
  mage: { label: 'Ember mage', shape: 'flame', color: '#ff9f43', hp: 20, move: 4, range: [1, 2], atk: 10, hit: 80, speed: 6,
    ability: 'Ember burst', abilityText: 'Half damage splashes neighbours.' },
  cleric: { label: 'Lantern cleric', shape: 'lantern', color: '#ffe066', hp: 24, move: 4, range: [1, 2], atk: 6, hit: 85, speed: 7,
    ability: 'Mend', abilityText: 'Heal an ally for 12 HP.' },
  lancer: { label: 'Lancer', shape: 'lance', color: '#c792ff', hp: 28, move: 6, range: [1, 1], atk: 10, hit: 88, speed: 9,
    ability: 'Sky charge', abilityText: 'Move 3+ tiles: +6 dmg, +15 hit.' },
};

// Enemy kinds mirror the same fields so combat/AI treat both sides alike.
export const ENEMY_KINDS = {
  brute: { label: 'Cinder brute', shape: 'horns', color: '#ff5d5d', hp: 36, move: 4, range: [1, 1], atk: 12, hit: 82, speed: 4 },
  skirmisher: { label: 'Ash skirmisher', shape: 'dagger', color: '#ff8fa3', hp: 22, move: 6, range: [1, 1], atk: 9, hit: 90, speed: 10 },
  hexer: { label: 'Gloom hexer', shape: 'eye', color: '#b388ff', hp: 20, move: 4, range: [1, 3], atk: 9, hit: 80, speed: 6 },
  warden: { label: 'Beacon warden', shape: 'tower', color: '#ff7043', hp: 44, move: 3, range: [1, 2], atk: 13, hit: 85, speed: 3 },
};

// Three missions. `party`/`foes` are [kind, col, row]. Win by defeating every
// foe, or by ending a player turn with a unit standing on the beacon (*).
export const LEVELS = [
  {
    name: 'Mission 1 · Ford of Pines',
    briefing: 'Cross the river ford. Foes in lantern light are +10 to hit.',
    map: [
      '....FF......',
      '.FF.....##..',
      '....~~...F..',
      '.H..~~..FF..',
      '....~~......',
      '..F.~~..H...',
      '....~~...##.',
      '.FF.....F...',
      '......*.....',
    ],
    party: [['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5], ['cleric', 1, 6], ['lancer', 2, 4]],
    foes: [['brute', 9, 4], ['skirmisher', 10, 2], ['hexer', 10, 6], ['brute', 8, 7]],
  },
  {
    name: 'Mission 2 · The Broken Wall',
    briefing: 'Walls block sight and movement. Hold the gap, or slip to the beacon.',
    map: [
      '...#....F...',
      '.F.#..FF....',
      '...#.....H..',
      '.H.#.##.....',
      '...#....*...',
      '....##..F...',
      '.FF....##...',
      '....H.......',
      '..F....FF...',
    ],
    party: [['knight', 1, 4], ['archer', 0, 2], ['mage', 0, 6], ['cleric', 1, 5], ['lancer', 2, 3]],
    foes: [['warden', 8, 4], ['brute', 9, 3], ['skirmisher', 10, 6], ['hexer', 10, 1], ['skirmisher', 9, 7]],
  },
  {
    name: 'Mission 3 · Lanternfall',
    briefing: 'The last beacon. The warden guards it — combine abilities to break through.',
    map: [
      '.FF...~.....',
      '....H.~..FF.',
      '..##......H.',
      '.F....~.....',
      '......~..*..',
      '.H.##.~.....',
      '....F.....FF',
      '.FF...~.....',
      '......~...F.',
    ],
    party: [['knight', 1, 4], ['archer', 0, 3], ['mage', 0, 5], ['cleric', 1, 6], ['lancer', 2, 4]],
    foes: [['warden', 9, 4], ['brute', 10, 2], ['brute', 10, 6], ['hexer', 11, 4], ['skirmisher', 8, 7], ['skirmisher', 8, 1]],
  },
];

export const HELP_LINES = [
  'Click unit → blue tile moves, red = attack range.',
  'Hover a foe: damage / hit preview. Click to strike.',
  'Q ability · Space end turn · Tab next · R restart',
  'Forest cover · hill +15 · walls block sight.',
  '🏮 Foes in lantern light: +10 hit. Cleric lights more.',
  'Win: defeat all foes, or end a turn on the beacon.',
];

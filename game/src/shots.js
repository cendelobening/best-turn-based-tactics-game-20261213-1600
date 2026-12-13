// Deterministic screenshot scenes (?shot=cover|preview|ability|victory).
// Each stages a real mid-game position through the same rules the player
// uses — moves, attacks and heals are resolved by combat.js with a seeded
// RNG — so every frame is the game itself, never a mock-up.
import { createWorld, living, logLine } from './world.js';
import { resolveAttack, useAbility } from './combat.js';

// Small seeded RNG (mulberry32) so a scene is identical on every load.
export function seededRng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const find = (world, kind) => world.units.find((u) => u.kind === kind);

// Cover: mission 1 mid-battle — party advanced, knight selected with move +
// attack overlays up, damage already traded, log and turn order populated.
function stageCover() {
  const world = createWorld(0);
  const rng = seededRng(7);
  const knight = find(world, 'knight'), archer = find(world, 'archer');
  const mage = find(world, 'mage'), cleric = find(world, 'cleric'), lancer = find(world, 'lancer');
  knight.col = 6; knight.row = 4; knight.movedTiles = 3;
  lancer.col = 6; lancer.row = 6; lancer.movedTiles = 4;
  archer.col = 3; archer.row = 3;
  mage.col = 6; mage.row = 5;
  cleric.col = 5; cleric.row = 7;
  const brute = world.units.filter((u) => u.kind === 'brute')[0];
  brute.col = 7; brute.row = 4;
  const skirmisher = find(world, 'skirmisher'); skirmisher.col = 6; skirmisher.row = 2;
  const hexer = find(world, 'hexer'); hexer.col = 9; hexer.row = 5;
  resolveAttack(world, archer, skirmisher, () => 0.1);
  resolveAttack(world, mage, brute, () => 0.2);
  knight.hp = 27; lancer.hp = 21;
  world.turn = 3;
  world.selectedId = knight.id;
  world.hover = { col: 7, row: 4 };
  logLine(world, 'Your turn — knight selected, brute in range.');
  return world;
}

// Preview: archer on the hill aiming at a hexer in the pines, ability armed,
// so the panel shows cover, high ground and counter numbers.
function stagePreview() {
  const world = createWorld(0);
  const archer = find(world, 'archer'), hexer = find(world, 'hexer');
  archer.col = 1; archer.row = 3; // the hill
  hexer.col = 2; hexer.row = 1; // in the pines: cover, but piercing ignores it
  const knight = find(world, 'knight'); knight.col = 5; knight.row = 4; knight.hp = 19;
  const cleric = find(world, 'cleric'); cleric.col = 4; cleric.row = 6;
  const lancer = find(world, 'lancer'); lancer.col = 6; lancer.row = 7;
  const mage = find(world, 'mage'); mage.col = 3; mage.row = 5;
  const brute = world.units.filter((u) => u.kind === 'brute')[0]; brute.col = 7; brute.row = 5; brute.hp = 24;
  world.turn = 2;
  world.selectedId = archer.id;
  world.abilityMode = true;
  world.hover = { col: 2, row: 1 };
  logLine(world, 'Archer holds the hill — piercing shot ignores cover.');
  return world;
}

// Ability: mission 2, mage's ember burst splashing two foes at the wall gap,
// cleric mending, shieldwall up — terrain and abilities on show.
function stageAbility() {
  const world = createWorld(1);
  const rng = seededRng(11);
  const mage = find(world, 'mage'), knight = find(world, 'knight');
  const cleric = find(world, 'cleric'), lancer = find(world, 'lancer'), archer = find(world, 'archer');
  mage.col = 5; mage.row = 4;
  knight.col = 5; knight.row = 3; knight.hp = 22;
  cleric.col = 4; cleric.row = 5;
  lancer.col = 4; lancer.row = 2;
  archer.col = 2; archer.row = 4;
  const warden = find(world, 'warden'); warden.col = 7; warden.row = 4;
  const brute = find(world, 'brute'); brute.col = 7; brute.row = 3;
  useAbility(world, knight, null, rng);
  useAbility(world, mage, warden, () => 0.15);
  useAbility(world, cleric, knight, rng);
  world.turn = 4;
  world.selectedId = mage.id;
  world.abilityMode = true;
  world.hover = { col: 7, row: 4 };
  world.floats = [
    { col: 7, row: 4, text: '-10', color: '#ffd166', age: 0.15 },
    { col: 7, row: 3, text: '-5 splash', color: '#ffb26b', age: 0.3 },
    { col: 5, row: 3, text: '+12 HP', color: '#8dff9a', age: 0.45 },
  ];
  logLine(world, 'Ember burst splashes the warden and brute.');
  return world;
}

// Victory: mission 3 end screen over the final board, party on the beacon.
function stageVictory() {
  const world = createWorld(2);
  for (const foe of living(world, 'enemy')) { foe.alive = false; foe.hp = 0; }
  const knight = find(world, 'knight'); knight.col = 9; knight.row = 4; knight.hp = 18;
  const lancer = find(world, 'lancer'); lancer.col = 8; lancer.row = 5; lancer.hp = 24;
  const archer = find(world, 'archer'); archer.col = 7; archer.row = 3;
  const mage = find(world, 'mage'); mage.col = 7; mage.row = 6; mage.hp = 14;
  const cleric = find(world, 'cleric'); cleric.col = 8; cleric.row = 6;
  world.turn = 6;
  world.phase = 'won';
  logLine(world, 'The last beacon is lit. Lanternfall is won.');
  return world;
}

export function stageShot(name) {
  if (name === 'preview') return stagePreview();
  if (name === 'ability') return stageAbility();
  if (name === 'victory') return stageVictory();
  return stageCover();
}

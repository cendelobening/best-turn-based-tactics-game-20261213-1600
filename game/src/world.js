// World state and board queries: building a mission, movement ranges
// (Dijkstra over terrain costs), attack ranges and line of sight.
import { COLS, ROWS, TERRAIN, CLASSES, ENEMY_KINDS, LEVELS } from './config.js';

let nextId = 1;

function makeUnit(kind, side, col, row) {
  const base = side === 'player' ? CLASSES[kind] : ENEMY_KINDS[kind];
  return {
    id: nextId++, kind, side, col, row,
    label: base.label, shape: base.shape, color: base.color,
    hp: base.hp, maxHp: base.hp, move: base.move, range: base.range,
    atk: base.atk, hit: base.hit, speed: base.speed,
    ability: base.ability || null, abilityText: base.abilityText || '',
    ap: 2, moved: false, acted: false, movedTiles: 0,
    guardBonus: 0, alive: true, flash: 0, bob: (col * 7 + row * 13) % 6,
  };
}

export function createWorld(levelIndex) {
  const level = LEVELS[levelIndex];
  const units = [
    ...level.party.map(([kind, c, r]) => makeUnit(kind, 'player', c, r)),
    ...level.foes.map(([kind, c, r]) => makeUnit(kind, 'enemy', c, r)),
  ];
  return {
    levelIndex, level, units,
    turn: 1, phase: 'player', // 'player' | 'enemy' | 'won' | 'lost'
    selectedId: null, abilityMode: false,
    hover: null, log: [`${level.name} — ${level.briefing}`],
    floats: [], shake: 0, beaconHeld: false,
  };
}

export const inBoard = (c, r) => c >= 0 && r >= 0 && c < COLS && r < ROWS;
export const terrainAt = (world, c, r) => TERRAIN[world.level.map[r][c]];
export const tileChar = (world, c, r) => world.level.map[r][c];
export const unitAt = (world, c, r) => world.units.find((u) => u.alive && u.col === c && u.row === r) || null;
export const byId = (world, id) => world.units.find((u) => u.id === id) || null;
export const living = (world, side) => world.units.filter((u) => u.alive && u.side === side);
export const manhattan = (a, b) => Math.abs(a.col - b.col) + Math.abs(a.row - b.row);

// Tiles `unit` can reach this turn: Dijkstra where entering a tile costs its
// terrain cost; other units block passage, allies may be passed but not
// stopped on, enemies block entirely. Returns Map "c,r" -> cost.
export function moveRange(world, unit) {
  const dist = new Map([[`${unit.col},${unit.row}`, 0]]);
  const queue = [[0, unit.col, unit.row]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, c, r] = queue.shift();
    if (d > dist.get(`${c},${r}`)) continue;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (!inBoard(nc, nr)) continue;
      const terrain = terrainAt(world, nc, nr);
      if (!Number.isFinite(terrain.cost)) continue;
      const occupant = unitAt(world, nc, nr);
      if (occupant && occupant.side !== unit.side) continue;
      const nd = d + terrain.cost;
      if (nd > unit.move) continue;
      const key = `${nc},${nr}`;
      if (nd < (dist.get(key) ?? Infinity)) { dist.set(key, nd); queue.push([nd, nc, nr]); }
    }
  }
  for (const key of [...dist.keys()]) {
    const [c, r] = key.split(',').map(Number);
    const occupant = unitAt(world, c, r);
    if (occupant && occupant.id !== unit.id) dist.delete(key);
  }
  return dist;
}

// Bresenham line between tile centres; walls block sight for ranged attacks.
export function hasSight(world, a, b) {
  let x = a.col, y = a.row;
  const dx = Math.abs(b.col - x), dy = Math.abs(b.row - y);
  const sx = x < b.col ? 1 : -1, sy = y < b.row ? 1 : -1;
  let err = dx - dy;
  for (let guard = 0; guard < 64; guard++) {
    if (x === b.col && y === b.row) return true;
    if (!(x === a.col && y === a.row) && terrainAt(world, x, y).blocksSight) return false;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return true;
}

export function inAttackRange(world, unit, target) {
  const d = manhattan(unit, target);
  if (d < unit.range[0] || d > unit.range[1]) return false;
  return d <= 1 || hasSight(world, unit, target);
}

// Every tile the unit could attack from where it stands (for the overlay).
export function attackTiles(world, unit) {
  const tiles = [];
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (inAttackRange(world, unit, { col: c, row: r })) tiles.push([c, r]);
  }
  return tiles;
}

// Initiative order shown in the turn bar: fastest first, both sides mixed.
export function initiativeOrder(world) {
  return [...world.units].filter((u) => u.alive).sort((a, b) => b.speed - a.speed || a.id - b.id);
}

export function logLine(world, text) {
  world.log.push(text);
  if (world.log.length > 40) world.log.shift();
}

export function checkEnd(world) {
  if (living(world, 'enemy').length === 0) { world.phase = 'won'; return 'won'; }
  if (living(world, 'player').length === 0) { world.phase = 'lost'; return 'lost'; }
  return null;
}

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

// Lantern light: every living lantern-bearer lights the tiles around them
// (the cleric's great lantern reaches further), and so does the beacon.
// A foe standing in lantern light is easier to hit (+10, see combat.js);
// tiles beyond the light fall into dusk, which the renderer shades.
export function lightRadius(unit) {
  return unit.kind === 'cleric' ? 3 : 2;
}

export function lightSources(world) {
  const sources = living(world, 'player').map((u) => ({ col: u.col, row: u.row, radius: lightRadius(u) }));
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    if (tileChar(world, c, r) === '*') sources.push({ col: c, row: r, radius: 2 });
  }
  return sources;
}

// 1 at a lantern, fading to 0 at the edge of its light; max over sources.
export function lightLevel(world, col, row) {
  let best = 0;
  for (const s of lightSources(world)) {
    const d = Math.abs(col - s.col) + Math.abs(row - s.row);
    if (d <= s.radius) best = Math.max(best, 1 - d / (s.radius + 1));
  }
  return best;
}

export const isLit = (world, col, row) => lightLevel(world, col, row) > 0;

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

// Cheapest path from `unit` to a tile, as a list of [col,row] steps
// (start excluded, destination included), or null when unreachable.
// Same Dijkstra costs and blocking rules as moveRange; the renderer
// draws it as the dotted path preview under the cursor.
export function pathTo(world, unit, destCol, destRow) {
  const dist = new Map([[`${unit.col},${unit.row}`, 0]]);
  const parent = new Map();
  const queue = [[0, unit.col, unit.row]];
  while (queue.length) {
    queue.sort((a, b) => a[0] - b[0]);
    const [d, c, r] = queue.shift();
    if (d > dist.get(`${c},${r}`)) continue;
    if (c === destCol && r === destRow) break;
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc, nr = r + dr;
      if (!inBoard(nc, nr)) continue;
      const terrain = terrainAt(world, nc, nr);
      if (!Number.isFinite(terrain.cost)) continue;
      const occupant = unitAt(world, nc, nr);
      if (occupant && occupant.side !== unit.side) continue;
      if (occupant && occupant.id !== unit.id && nc === destCol && nr === destRow) continue;
      const nd = d + terrain.cost;
      if (nd > unit.move) continue;
      const key = `${nc},${nr}`;
      if (nd < (dist.get(key) ?? Infinity)) {
        dist.set(key, nd); parent.set(key, `${c},${r}`); queue.push([nd, nc, nr]);
      }
    }
  }
  const destKey = `${destCol},${destRow}`;
  if (!dist.has(destKey) || dist.get(destKey) === 0) return null;
  const steps = [];
  let key = destKey;
  while (key !== `${unit.col},${unit.row}`) {
    steps.unshift(key.split(',').map(Number));
    key = parent.get(key);
    if (!key) return null;
  }
  return { steps, cost: dist.get(destKey) };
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

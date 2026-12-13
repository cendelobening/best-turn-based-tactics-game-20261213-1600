// Lanternfall Command — game loop and turn flow. Wires input intents to the
// rules (world/combat/ai), animates the enemy phase, and handles mission
// progression, restart and the deterministic ?shot= screenshot scenes.
import { LEVELS } from './config.js';
import { createWorld, byId, unitAt, moveRange, inAttackRange, living, logLine, checkEnd, tileChar } from './world.js';
import { resolveAttack, useAbility } from './combat.js';
import { stepEnemyPhase, refreshSide } from './ai.js';
import { drawGame } from './render.js';
import { attachInput } from './input.js';
import { sfx, setSound, soundOn } from './audio.js';
import { stageShot, seededRng } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');

let world = shot ? stageShot(shot) : createWorld(0);
let rng = shot ? seededRng(99) : Math.random;
const ui = { buttons: [], sound: true };
let enemyTimer = 0;
let lastTime = performance.now();

const selected = () => byId(world, world.selectedId);

function selectUnit(unit) {
  world.selectedId = unit ? unit.id : null;
  world.abilityMode = false;
  if (unit) sfx.select();
}

function spendAction(unit) {
  unit.acted = true;
  unit.ap = Math.max(0, unit.ap - 1);
  world.abilityMode = false;
  if (unit.moved && unit.acted) {
    const next = living(world, 'player').find((u) => !(u.moved && u.acted));
    if (next) world.selectedId = next.id;
  }
}

function tryMove(unit, tile) {
  if (unit.moved) return false;
  const reach = moveRange(world, unit);
  const cost = reach.get(`${tile.col},${tile.row}`);
  if (cost === undefined || cost === 0) return false;
  unit.movedTiles = Math.abs(tile.col - unit.col) + Math.abs(tile.row - unit.row);
  unit.col = tile.col; unit.row = tile.row;
  unit.moved = true;
  unit.ap = Math.max(0, unit.ap - 1);
  logLine(world, `${unit.label} moves to ${String.fromCharCode(65 + tile.col)}${tile.row + 1}.`);
  sfx.move();
  return true;
}

function tryStrike(unit, target) {
  if (unit.acted || !inAttackRange(world, unit, target)) return false;
  let result;
  if (world.abilityMode) {
    result = useAbility(world, unit, target, rng);
    if (!result.ok) { logLine(world, result.why); return false; }
  } else {
    result = resolveAttack(world, unit, target, rng);
  }
  if (result.hit === false) sfx.miss(); else sfx.hit();
  spendAction(unit);
  afterAction();
  return true;
}

function afterAction() {
  const end = checkEnd(world);
  if (end === 'won') sfx.win();
  if (end === 'lost') sfx.lose();
}

function endPlayerTurn() {
  if (world.phase !== 'player') return;
  // Beacon capture: a unit standing on the lantern at end of turn wins.
  const holder = living(world, 'player').find((u) => tileChar(world, u.col, u.row) === '*');
  if (holder) {
    world.phase = 'won';
    logLine(world, `${holder.label} lights the beacon — mission won!`);
    sfx.win();
    return;
  }
  world.phase = 'enemy';
  world.selectedId = null;
  world.abilityMode = false;
  refreshSide(world, 'enemy');
  enemyTimer = 0.55;
  logLine(world, '— Enemy phase —');
  sfx.turn();
}

function finishEnemyPhase() {
  if (world.phase !== 'enemy') return;
  world.turn += 1;
  world.phase = 'player';
  refreshSide(world, 'player');
  const first = living(world, 'player')[0];
  if (first) world.selectedId = first.id;
  logLine(world, `— Round ${world.turn}: your turn —`);
  sfx.turn();
}

function restart(levelIndex = world.levelIndex) {
  world = createWorld(levelIndex);
  rng = Math.random;
  const first = living(world, 'player')[0];
  if (first) world.selectedId = first.id;
}

function nextMission() {
  if (world.phase === 'won' && world.levelIndex < LEVELS.length - 1) restart(world.levelIndex + 1);
  else restart(world.phase === 'won' ? 0 : world.levelIndex);
}

function toggleAbility() {
  const unit = selected();
  if (!unit || unit.acted || world.phase !== 'player') return;
  if (unit.kind === 'knight' && !world.abilityMode) {
    useAbility(world, unit, null, rng);
    sfx.heal();
    spendAction(unit);
    return;
  }
  world.abilityMode = !world.abilityMode;
  sfx.select();
}

function onClick(px, py, tile) {
  const button = ui.buttons.find((b) => px >= b.x && px <= b.x + b.w && py >= b.y && py <= b.y + b.h);
  if (button) {
    if (button.id === 'end') endPlayerTurn();
    else if (button.id === 'ability') toggleAbility();
    else if (button.id === 'restart') restart();
    else if (button.id === 'next') nextMission();
    return;
  }
  if (world.phase !== 'player' || !tile) return;
  const clicked = unitAt(world, tile.col, tile.row);
  const unit = selected();
  if (unit && clicked && clicked.side === 'enemy' && tryStrike(unit, clicked)) return;
  if (unit && clicked && clicked.side === 'player' && world.abilityMode && unit.kind === 'cleric') {
    const result = useAbility(world, unit, clicked, rng);
    if (result.ok) { sfx.heal(); spendAction(unit); }
    return;
  }
  if (clicked && clicked.side === 'player') { selectUnit(clicked); return; }
  if (unit && tryMove(unit, tile)) return;
  if (clicked && clicked.side === 'enemy') { world.selectedId = null; world.hover = tile; }
}

function onKey(key) {
  if (key === 'm') { setSound(!soundOn()); ui.sound = soundOn(); return; }
  if (key === 'r') { restart(); return; }
  if (key === 'enter' && (world.phase === 'won' || world.phase === 'lost')) { nextMission(); return; }
  if (world.phase !== 'player') return;
  if (key === ' ' || key === 'e') endPlayerTurn();
  else if (key === 'q') toggleAbility();
  else if (key === 'escape') world.abilityMode = false;
  else if (key === 'tab') {
    const ready = living(world, 'player').filter((u) => !(u.moved && u.acted));
    if (ready.length) {
      const idx = ready.findIndex((u) => u.id === world.selectedId);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  }
}

if (!shot) {
  const first = living(world, 'player')[0];
  if (first) world.selectedId = first.id;
  attachInput(canvas, {
    onHover: (tile) => { world.hover = tile; },
    onClick,
    onKey,
  });
}

function frame(now) {
  const dt = Math.min(0.05, (now - lastTime) / 1000);
  lastTime = now;
  for (const unit of world.units) unit.flash = Math.max(0, unit.flash - dt * 2.2);
  for (const f of world.floats) f.age += dt * 0.8;
  world.floats = world.floats.filter((f) => f.age < 1.15);
  world.shake = Math.max(0, world.shake - dt * 22);
  if (world.phase === 'enemy' && !shot) {
    enemyTimer -= dt;
    if (enemyTimer <= 0) {
      const acted = stepEnemyPhase(world, rng);
      enemyTimer = 0.62;
      if (!acted || world.phase !== 'enemy') { afterAction(); if (world.phase === 'enemy') finishEnemyPhase(); }
      else sfx.hit();
    }
  }
  drawGame(ctx, world, ui, shot ? 1200 : now);
  if (!shot) requestAnimationFrame(frame);
}

if (shot) {
  // One deterministic frame, then signal readiness for the screenshot tool.
  drawGame(ctx, world, ui, 1200);
  document.title = `shot-ready:${shot}`;
} else {
  requestAnimationFrame(frame);
}

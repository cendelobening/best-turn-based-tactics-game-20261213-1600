// Enemy AI: each foe scores every tile it can reach by the best attack it
// could make from there (damage, kill bonus, cover, distance to the beacon
// guard post), moves to the winner and strikes. One foe per step so the
// player watches the enemy phase resolve unit by unit.
import { moveRange, inAttackRange, living, terrainAt, logLine, manhattan, checkEnd } from './world.js';
import { previewAttack, resolveAttack } from './combat.js';

function bestTargetFrom(world, foe, col, row) {
  const ghost = { ...foe, col, row };
  let best = null;
  for (const prey of living(world, 'player')) {
    if (!inAttackRange(world, ghost, prey)) continue;
    const preview = previewAttack(world, ghost, prey);
    let score = preview.damage * preview.hit / 100;
    if (preview.lethal) score += 30;               // finish the wounded
    if (prey.kind === 'cleric') score += 4;          // hunt the healer
    if (prey.kind === 'mage') score += 2;
    if (!best || score > best.score) best = { prey, score, preview };
  }
  return best;
}

export function planEnemyMove(world, foe) {
  const reach = moveRange(world, foe);
  let best = null;
  for (const key of reach.keys()) {
    const [col, row] = key.split(',').map(Number);
    const shot = bestTargetFrom(world, foe, col, row);
    const terrain = terrainAt(world, col, row);
    let score = shot ? 100 + shot.score : 0;
    score += terrain.cover / 10 + terrain.guard;     // prefer covered ground
    if (terrain.high) score += 2;
    if (!shot) {
      // No attack available: close on the nearest player unit.
      const nearest = Math.min(...living(world, 'player').map((p) => Math.abs(p.col - col) + Math.abs(p.row - row)));
      score -= nearest * 2;
    }
    if (foe.kind === 'warden') score -= manhattan({ col, row }, foe) * 3; // wardens hold their post
    if (!best || score > best.score) best = { col, row, score, shot };
  }
  return best;
}

// Act with the next un-acted foe. Returns false when the enemy phase is over.
export function stepEnemyPhase(world, rng) {
  const foe = living(world, 'enemy').find((u) => !u.acted);
  if (!foe) return false;
  const plan = planEnemyMove(world, foe);
  if (plan && (plan.col !== foe.col || plan.row !== foe.row)) {
    foe.movedTiles = Math.abs(plan.col - foe.col) + Math.abs(plan.row - foe.row);
    foe.col = plan.col; foe.row = plan.row; foe.moved = true;
    logLine(world, `${foe.label} advances to ${String.fromCharCode(65 + foe.col)}${foe.row + 1}.`);
  }
  const shot = bestTargetFrom(world, foe, foe.col, foe.row);
  if (shot) resolveAttack(world, foe, shot.prey, rng);
  else logLine(world, `${foe.label} holds position.`);
  foe.acted = true; foe.ap = 0;
  checkEnd(world);
  return true;
}

// Start-of-turn refresh for one side; guard bonuses expire on the owner's turn.
export function refreshSide(world, side) {
  for (const unit of living(world, side)) {
    unit.ap = 2; unit.moved = false; unit.acted = false; unit.movedTiles = 0;
    if (side === 'player') unit.guardBonus = 0;
  }
}

// Combat resolution: damage/hit preview, attacks with counterattacks,
// signature abilities, healing and floating feedback text.
import { terrainAt, unitAt, living, logLine, checkEnd, manhattan, isLit } from './world.js';

// The exact numbers the preview panel shows and the strike then rolls.
// opts: { pierce } ignores cover, { charge } is the lancer's sky charge.
export function previewAttack(world, attacker, defender, opts = {}) {
  const defTerrain = terrainAt(world, defender.col, defender.row);
  const atkTerrain = terrainAt(world, attacker.col, attacker.row);
  let hit = attacker.hit;
  if (!opts.pierce) hit -= defTerrain.cover;
  if (atkTerrain.high) hit += 15;
  if (opts.charge) hit += 15;
  // Lantern light: a foe caught in the party's lantern glow is easier to
  // strike. Positioning the light is half the tactics.
  const lanternLight = attacker.side === 'player' && isLit(world, defender.col, defender.row);
  if (lanternLight) hit += 10;
  hit = Math.max(35, Math.min(100, hit));
  const guard = defTerrain.guard + (defender.guardBonus || 0);
  let damage = Math.max(1, attacker.atk - guard);
  if (opts.charge) damage += 6;
  const crit = 10;
  const counter = defender.alive && manhattan(attacker, defender) >= defender.range[0]
    && manhattan(attacker, defender) <= defender.range[1];
  return {
    hit, damage, crit, guard, cover: opts.pierce ? 0 : defTerrain.cover,
    highGround: !!atkTerrain.high, lanternLight,
    lethal: damage >= defender.hp,
    counterDamage: counter ? Math.max(1, Math.round(defender.atk * 0.6)) : 0,
  };
}

function floatText(world, unit, text, color) {
  world.floats.push({ col: unit.col, row: unit.row, text, color, age: 0 });
}

function hurt(world, unit, amount, sourceLabel) {
  unit.hp -= amount;
  unit.flash = 1;
  floatText(world, unit, `-${amount}`, unit.side === 'player' ? '#ff8a8a' : '#ffd166');
  if (unit.hp <= 0) {
    unit.hp = 0; unit.alive = false;
    logLine(world, `${unit.label} falls to ${sourceLabel}.`);
    floatText(world, unit, 'DOWN', '#ffffff');
  }
}

// Resolve one attack. `rng` is injectable so screenshot scenes are seeded.
// Returns a summary the UI/AI can narrate.
export function resolveAttack(world, attacker, defender, rng, opts = {}) {
  const preview = previewAttack(world, attacker, defender, opts);
  const roll = Math.floor(rng() * 100);
  const result = { preview, roll, hit: roll < preview.hit, crit: false, damage: 0, counterDamage: 0 };
  if (!result.hit) {
    const why = preview.cover > 0 ? `cover in the ${terrainAt(world, defender.col, defender.row).name.toLowerCase()}`
      : 'a sidestep';
    logLine(world, `${attacker.label} misses ${defender.label} (${roll} vs ${preview.hit}% — ${why}).`);
    floatText(world, defender, 'MISS', '#cfd8dc');
    return result;
  }
  result.crit = rng() * 100 < preview.crit;
  result.damage = result.crit ? Math.round(preview.damage * 1.5) : preview.damage;
  logLine(world, `${attacker.label} hits ${defender.label} for ${result.damage}${result.crit ? ' CRIT' : ''} (${preview.hit}%).`);
  hurt(world, defender, result.damage, attacker.label);
  world.shake = Math.max(world.shake, result.crit ? 6 : 3);
  // Ember burst splashes half damage onto the target's neighbours.
  if (opts.splash) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const neighbour = unitAt(world, defender.col + dc, defender.row + dr);
      if (neighbour && neighbour.side !== attacker.side) {
        const splash = Math.max(1, Math.floor(result.damage / 2));
        logLine(world, `Embers splash ${neighbour.label} for ${splash}.`);
        hurt(world, neighbour, splash, 'ember burst');
      }
    }
  }
  // A surviving defender in range strikes back at reduced strength.
  if (defender.alive && preview.counterDamage > 0 && !opts.noCounter) {
    result.counterDamage = preview.counterDamage;
    logLine(world, `${defender.label} counters ${attacker.label} for ${result.counterDamage}.`);
    hurt(world, attacker, result.counterDamage, defender.label);
  }
  checkEnd(world);
  return result;
}

// Signature ability of the selected player unit, aimed at `target`
// (an enemy, an ally for Mend, or null for Shieldwall).
export function useAbility(world, unit, target, rng) {
  if (unit.kind === 'knight') {
    let shielded = 0;
    for (const ally of living(world, 'player')) {
      if (manhattan(unit, ally) <= 1) { ally.guardBonus = 3; shielded++; floatText(world, ally, 'SHIELD +3', '#9fd0ff'); }
    }
    logLine(world, `Knight raises Shieldwall — ${shielded} ally(ies) guarded.`);
    return { ok: true };
  }
  if (unit.kind === 'cleric') {
    if (!target || target.side !== 'player') return { ok: false, why: 'Mend needs an ally target.' };
    const healed = Math.min(12, target.maxHp - target.hp);
    target.hp += healed;
    floatText(world, target, `+${healed} HP`, '#8dff9a');
    logLine(world, `Lantern cleric mends ${target.label} for ${healed} HP.`);
    return { ok: true };
  }
  if (!target || target.side !== 'enemy') return { ok: false, why: 'Pick an enemy target.' };
  if (unit.kind === 'archer') return { ok: true, ...resolveAttack(world, unit, target, rng, { pierce: true }) };
  if (unit.kind === 'mage') return { ok: true, ...resolveAttack(world, unit, target, rng, { splash: true }) };
  if (unit.kind === 'lancer') {
    const charged = unit.movedTiles >= 3;
    if (!charged) logLine(world, 'Sky charge needs a 3+ tile move first — striking normally.');
    return { ok: true, ...resolveAttack(world, unit, target, rng, { charge: charged }) };
  }
  return { ok: false, why: 'No ability.' };
}

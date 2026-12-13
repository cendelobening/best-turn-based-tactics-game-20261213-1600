// All drawing: the board with terrain, range overlays that never hide the
// grid, class-silhouette units, the initiative bar, and the HUD panel with
// unit card, combat preview, battle log and help. Canvas only, no assets.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, HELP_LINES } from './config.js';
import { tileChar, terrainAt, unitAt, byId, moveRange, attackTiles, initiativeOrder, living, inAttackRange } from './world.js';
import { previewAttack } from './combat.js';

const INK = '#eef3ff';
const DIM = '#9fb2d8';
const PANEL_X = 824;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color = INK, bold = false, align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700 ' : ''}${size}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

// Deterministic per-tile decoration so the board looks hand-placed, not tiled.
const jitter = (c, r, salt) => {
  const v = Math.sin(c * 127.1 + r * 311.7 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

function drawTerrain(ctx, world, time) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
    const ch = tileChar(world, c, r);
    const checker = (c + r) % 2 === 0;
    if (ch === '~') {
      const grad = ctx.createLinearGradient(x, y, x, y + TILE);
      grad.addColorStop(0, '#1d5f8a'); grad.addColorStop(1, '#144a70');
      ctx.fillStyle = grad; ctx.fillRect(x, y, TILE, TILE);
      ctx.strokeStyle = 'rgba(160,220,255,0.55)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = y + 18 + i * 26 + Math.sin(time / 600 + c + r) * 2;
        ctx.beginPath(); ctx.moveTo(x + 8, wy);
        ctx.quadraticCurveTo(x + 22, wy - 6, x + 34, wy);
        ctx.quadraticCurveTo(x + 46, wy + 6, x + 56, wy); ctx.stroke();
      }
    } else if (ch === '#') {
      ctx.fillStyle = '#3a4157'; ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#59637f';
      ctx.fillRect(x + 4, y + 6, TILE - 8, 16); ctx.fillRect(x + 4, y + 26, TILE - 8, 16); ctx.fillRect(x + 4, y + 46, TILE - 8, 12);
      ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(x + 4, y + 6, TILE - 8, 4);
      ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 4.5, y + 6.5, TILE - 9, 51);
    } else {
      ctx.fillStyle = ch === 'F' ? (checker ? '#2c5d3a' : '#275435')
        : ch === 'H' ? (checker ? '#8a7a4d' : '#7d6e45')
        : (checker ? '#4a7c4f' : '#437148');
      ctx.fillRect(x, y, TILE, TILE);
      // grass flecks
      ctx.strokeStyle = 'rgba(255,255,220,0.16)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 3; i++) {
        const gx = x + 8 + jitter(c, r, i) * 46, gy = y + 10 + jitter(c, r, i + 9) * 44;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx + 3, gy - 6); ctx.stroke();
      }
      if (ch === 'F') {
        for (let i = 0; i < 3; i++) {
          const tx = x + 14 + i * 18 + jitter(c, r, i + 20) * 6, ty = y + 40 + (i % 2) * 8;
          ctx.fillStyle = '#5a4030'; ctx.fillRect(tx - 2, ty, 4, 10);
          ctx.fillStyle = i % 2 ? '#1e4d2e' : '#256b3c';
          ctx.beginPath(); ctx.moveTo(tx, ty - 30); ctx.lineTo(tx - 12, ty + 2); ctx.lineTo(tx + 12, ty + 2); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)';
          ctx.beginPath(); ctx.moveTo(tx, ty - 30); ctx.lineTo(tx - 5, ty - 12); ctx.lineTo(tx + 2, ty - 12); ctx.closePath(); ctx.fill();
        }
      }
      if (ch === 'H') {
        ctx.strokeStyle = 'rgba(60,45,20,0.55)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 8, y + 48); ctx.lineTo(x + 32, y + 16); ctx.lineTo(x + 56, y + 48); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x + 20, y + 48); ctx.lineTo(x + 32, y + 30); ctx.lineTo(x + 44, y + 48); ctx.stroke();
        text(ctx, '▲', x + 32, y + 12, 13, '#ffe9a8', true, 'center');
      }
      if (ch === '*') {
        const pulse = 0.6 + 0.4 * Math.sin(time / 350);
        ctx.fillStyle = `rgba(255,209,102,${0.22 + 0.14 * pulse})`;
        ctx.beginPath(); ctx.arc(x + 32, y + 32, 27, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.arc(x + 32, y + 32, 24, 0, Math.PI * 2); ctx.stroke();
        // the lantern itself
        ctx.fillStyle = '#3a2c14'; ctx.fillRect(x + 29, y + 12, 6, 8);
        ctx.fillStyle = '#ffd166'; roundRect(ctx, x + 23, y + 20, 18, 24, 4); ctx.fill();
        ctx.fillStyle = '#fff3c4'; roundRect(ctx, x + 27, y + 24, 10, 16, 3); ctx.fill();
        ctx.fillStyle = '#3a2c14'; ctx.fillRect(x + 26, y + 44, 12, 5);
      }
    }
    ctx.strokeStyle = 'rgba(10,16,30,0.28)'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  }
  // coordinates
  for (let c = 0; c < COLS; c++) text(ctx, String.fromCharCode(65 + c), BOARD_X + c * TILE + 32, BOARD_Y - 12, 12, DIM, true, 'center');
  for (let r = 0; r < ROWS; r++) text(ctx, String(r + 1), BOARD_X - 12, BOARD_Y + r * TILE + 32, 12, DIM, true, 'center');
}

function drawOverlays(ctx, world, time) {
  const selected = byId(world, world.selectedId);
  if (!selected || world.phase !== 'player' || !selected.alive) return;
  // attack range first (under move range): translucent red with a bright rim
  if (!selected.acted) {
    for (const [c, r] of attackTiles(world, selected)) {
      const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
      ctx.fillStyle = 'rgba(255,70,70,0.20)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,110,110,0.65)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
    }
  }
  // move range: blue wash + centre dot, terrain still readable underneath
  if (!selected.moved) {
    for (const key of moveRange(world, selected).keys()) {
      const [c, r] = key.split(',').map(Number);
      if (c === selected.col && r === selected.row) continue;
      const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
      ctx.fillStyle = 'rgba(80,170,255,0.34)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(220,240,255,0.9)';
      ctx.beginPath(); ctx.arc(x + 32, y + 32, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // hover tile
  if (world.hover) {
    const x = BOARD_X + world.hover.col * TILE, y = BOARD_Y + world.hover.row * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
  }
  // pulsing ring on the selected unit
  const sx = BOARD_X + selected.col * TILE + 32, sy = BOARD_Y + selected.row * TILE + 34;
  ctx.strokeStyle = `rgba(255,230,120,${0.65 + 0.35 * Math.sin(time / 220)})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(sx, sy + 16, 24, 9, 0, 0, Math.PI * 2); ctx.stroke();
}

// One silhouette per class, drawn with paths so classes read at a glance.
function drawSilhouette(ctx, unit, cx, cy, s) {
  ctx.fillStyle = unit.color;
  ctx.strokeStyle = 'rgba(8,10,20,0.75)';
  ctx.lineWidth = 2;
  const path = (points) => {
    ctx.beginPath();
    points.forEach(([px, py], i) => i ? ctx.lineTo(cx + px * s, cy + py * s) : ctx.moveTo(cx + px * s, cy + py * s));
    ctx.closePath(); ctx.fill(); ctx.stroke();
  };
  switch (unit.shape) {
    case 'shield': path([[-13, -16], [13, -16], [13, 2], [0, 20], [-13, 2]]); break;
    case 'bow':
      ctx.lineWidth = 5; ctx.strokeStyle = unit.color;
      ctx.beginPath(); ctx.arc(cx - 4 * s, cy, 17 * s, -1.25, 1.25); ctx.stroke();
      ctx.lineWidth = 1.6; ctx.strokeStyle = '#fff';
      ctx.beginPath(); ctx.moveTo(cx + 1 * s, cy - 16 * s); ctx.lineTo(cx + 1 * s, cy + 16 * s); ctx.stroke();
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(cx - 12 * s, cy); ctx.lineTo(cx + 15 * s, cy); ctx.stroke();
      break;
    case 'flame':
      path([[0, -20], [9, -4], [13, 8], [6, 18], [-6, 18], [-13, 8], [-8, -6]]);
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.ellipse(cx, cy + 7 * s, 5.5 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
      break;
    case 'lantern':
      ctx.fillStyle = '#3a2c14'; ctx.fillRect(cx - 3 * s, cy - 21 * s, 6 * s, 6 * s);
      ctx.fillStyle = unit.color; roundRect(ctx, cx - 11 * s, cy - 15 * s, 22 * s, 28 * s, 5 * s); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8d6'; roundRect(ctx, cx - 6 * s, cy - 9 * s, 12 * s, 16 * s, 4 * s); ctx.fill();
      break;
    case 'lance':
      path([[-6, 18], [10, -20], [15, -14], [2, 18]]);
      ctx.fillStyle = '#e8f2ff'; path([[10, -20], [17, -22], [13, -11]]);
      break;
    case 'horns':
      path([[-14, 16], [-12, -6], [-19, -18], [-6, -12], [6, -12], [19, -18], [12, -6], [14, 16]]);
      break;
    case 'dagger':
      path([[-13, 16], [4, -18], [12, -12], [0, 16]]);
      ctx.fillStyle = '#e8f2ff'; path([[4, -18], [14, -20], [11, -9]]);
      break;
    case 'eye':
      ctx.beginPath(); ctx.ellipse(cx, cy, 17 * s, 11 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#1a1030'; ctx.beginPath(); ctx.arc(cx, cy, 6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx - 2 * s, cy - 2 * s, 2 * s, 0, Math.PI * 2); ctx.fill();
      break;
    case 'tower':
      path([[-12, 18], [-12, -10], [-6, -10], [-6, -18], [0, -18], [0, -10], [6, -10], [6, -18], [12, -18], [12, 18]]);
      break;
    default: ctx.beginPath(); ctx.arc(cx, cy, 14 * s, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
  }
}

function drawUnits(ctx, world, time) {
  const sorted = [...world.units].filter((u) => u.alive).sort((a, b) => a.row - b.row);
  for (const unit of sorted) {
    const cx = BOARD_X + unit.col * TILE + 32;
    const baseY = BOARD_Y + unit.row * TILE + 34;
    const bob = Math.sin(time / 480 + unit.bob) * 1.6;
    const spent = unit.side === 'player' && world.phase === 'player' && unit.acted && unit.moved;
    // team base disc
    ctx.fillStyle = unit.side === 'player' ? 'rgba(40,110,255,0.85)' : 'rgba(220,50,60,0.88)';
    ctx.beginPath(); ctx.ellipse(cx, baseY + 17, 21, 8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    if (spent) ctx.globalAlpha = 0.45;
    if (unit.flash > 0) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 18 * unit.flash; }
    drawSilhouette(ctx, unit, cx, baseY + bob - 2, 1);
    ctx.restore();
    // head dot + class initial for instant readability when shrunk
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, baseY + bob - 24, 7, 0, Math.PI * 2); ctx.fill();
    text(ctx, unit.label[0], cx, baseY + bob - 24, 10, '#16213c', true, 'center');
    // HP bar with numbers
    const w = 46, x = cx - w / 2, y = BOARD_Y + unit.row * TILE + 3;
    ctx.fillStyle = 'rgba(6,10,20,0.82)'; roundRect(ctx, x - 1, y - 1, w + 2, 11, 3); ctx.fill();
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#52e07a' : frac > 0.25 ? '#ffc94d' : '#ff5d5d';
    if (frac > 0) { roundRect(ctx, x, y, Math.max(4, w * frac), 9, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx, y + 4.5, 9, '#0a1220', true, 'center');
    // AP pips for player units
    if (unit.side === 'player') {
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < unit.ap ? '#ffe066' : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(cx - 8 + i * 16, baseY + 27, 4, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (unit.guardBonus > 0) text(ctx, '🛡', cx + 20, baseY - 14, 13, '#9fd0ff', true, 'center');
  }
  // floating combat text
  for (const f of world.floats) {
    const x = BOARD_X + f.col * TILE + 32;
    const y = BOARD_Y + f.row * TILE + 18 - f.age * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.age);
    text(ctx, f.text, x, y, 19, f.color, true, 'center');
    ctx.globalAlpha = 1;
  }
}

function drawTopBar(ctx, world, ui) {
  ctx.fillStyle = '#101a30'; ctx.fillRect(0, 0, VIEW_W, 92);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(0, 92, VIEW_W, 3);
  text(ctx, '🏮 LANTERNFALL COMMAND', 24, 30, 30, '#ffd166', true);
  text(ctx, world.level.name, 24, 64, 17, INK, true);
  const phaseText = world.phase === 'player' ? `▶ YOUR TURN · Round ${world.turn}`
    : world.phase === 'enemy' ? '⚔ ENEMY PHASE…' : world.phase === 'won' ? '★ VICTORY' : '✖ DEFEAT';
  text(ctx, phaseText, 560, 30, 21, world.phase === 'enemy' ? '#ff8fa3' : '#8dff9a', true);
  text(ctx, `Foes left: ${living(world, 'enemy').length}   Party: ${living(world, 'player').length}/5   Sound: ${ui.sound ? 'on (M)' : 'off (M)'}`, 560, 64, 16, DIM);
  // initiative / turn-order bar
  text(ctx, 'TURN ORDER', 880, 18, 12, DIM, true);
  const order = initiativeOrder(world);
  order.forEach((unit, i) => {
    const x = 880 + i * 38, y = 52;
    const active = unit.id === world.selectedId;
    ctx.fillStyle = unit.side === 'player' ? '#1d3f7d' : '#6d1f2a';
    roundRect(ctx, x, y - 17, 34, 34, 7); ctx.fill();
    if (active) { ctx.strokeStyle = '#ffe066'; ctx.lineWidth = 3; roundRect(ctx, x, y - 17, 34, 34, 7); ctx.stroke(); }
    if (unit.acted && unit.moved) ctx.globalAlpha = 0.45;
    drawSilhouette(ctx, unit, x + 17, y + 1, 0.62);
    ctx.globalAlpha = 1;
    text(ctx, `${unit.speed}`, x + 17, y + 25, 10, DIM, true, 'center');
  });
}

function drawPanel(ctx, world, ui) {
  const x = PANEL_X, w = VIEW_W - PANEL_X - 20;
  ctx.fillStyle = '#131f3a'; roundRect(ctx, x, 108, w, 684, 12); ctx.fill();
  ctx.strokeStyle = '#2c4476'; ctx.lineWidth = 1.5; roundRect(ctx, x, 108, w, 684, 12); ctx.stroke();
  let y = 132;
  const selected = byId(world, world.selectedId);
  const hoverUnit = world.hover ? unitAt(world, world.hover.col, world.hover.row) : null;

  // --- unit card (selected, else hovered) ---
  const card = selected || hoverUnit;
  if (card) {
    ctx.fillStyle = card.side === 'player' ? '#1d3f7d' : '#6d1f2a';
    roundRect(ctx, x + 14, y - 16, 52, 52, 10); ctx.fill();
    drawSilhouette(ctx, card, x + 40, y + 12, 1.05);
    text(ctx, card.label, x + 78, y - 2, 21, INK, true);
    text(ctx, card.side === 'player' ? 'Your unit' : 'Enemy', x + 78, y + 20, 14, card.side === 'player' ? '#8fc2ff' : '#ff8fa3', true);
    y += 52;
    // HP bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, x + 14, y, w - 28, 16, 5); ctx.fill();
    ctx.fillStyle = '#52e07a'; roundRect(ctx, x + 14, y, (w - 28) * card.hp / card.maxHp, 16, 5); ctx.fill();
    text(ctx, `HP ${card.hp}/${card.maxHp}`, x + w / 2, y + 8, 13, '#0a1220', true, 'center');
    y += 34;
    text(ctx, `Move ${card.move}    Range ${card.range[0]}–${card.range[1]}    ATK ${card.atk}    Hit ${card.hit}%    Speed ${card.speed}`, x + 14, y, 15.5, INK);
    y += 24;
    const terrain = terrainAt(world, card.col, card.row);
    text(ctx, `Ground: ${terrain.name}${terrain.cover ? ` · cover ${terrain.cover}%` : ''}${terrain.guard ? ` · guard ${terrain.guard}` : ''}${terrain.high ? ' · +15 hit' : ''}`, x + 14, y, 15, DIM);
    y += 24;
    if (card.ability) {
      text(ctx, `★ ${card.ability} (Q): ${card.abilityText}`, x + 14, y, 14.5, '#ffe066');
      y += 24;
    }
    if (card.side === 'player') {
      text(ctx, `AP ${'●'.repeat(card.ap)}${'○'.repeat(2 - card.ap)}   ${card.moved ? 'moved ✓' : 'can move'} · ${card.acted ? 'acted ✓' : 'can act'}`, x + 14, y, 15, DIM);
      y += 26;
    }
  } else {
    text(ctx, 'Select a unit', x + 14, y + 6, 20, INK, true);
    y += 40;
  }

  // --- combat preview ---
  y += 6;
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 24;
  text(ctx, 'COMBAT PREVIEW', x + 14, y, 13, DIM, true);
  y += 26;
  const target = hoverUnit && selected && hoverUnit.side !== selected.side ? hoverUnit : null;
  if (selected && target && inAttackRange(world, selected, target) && !selected.acted) {
    const opts = world.abilityMode
      ? { pierce: selected.kind === 'archer', splash: selected.kind === 'mage', charge: selected.kind === 'lancer' && selected.movedTiles >= 3 }
      : {};
    const p = previewAttack(world, selected, target, opts);
    ctx.fillStyle = 'rgba(255,90,90,0.14)'; roundRect(ctx, x + 12, y - 18, w - 24, 86, 9); ctx.fill();
    text(ctx, `${selected.label} → ${target.label}${world.abilityMode ? ' ★' : ''}`, x + 22, y, 17, INK, true);
    y += 26;
    text(ctx, `Damage ${p.damage}${p.lethal ? '  ☠ LETHAL' : ''}    Hit ${p.hit}%    Crit ${p.crit}%`, x + 22, y, 17, '#ffd166', true);
    y += 24;
    const notes = [];
    if (p.cover) notes.push(`cover −${p.cover}%`);
    if (p.highGround) notes.push('high ground +15%');
    if (p.guard) notes.push(`guard −${p.guard} dmg`);
    if (p.counterDamage) notes.push(`counter ${p.counterDamage} dmg`);
    text(ctx, notes.length ? notes.join(' · ') : 'clean shot, no counter', x + 22, y, 14.5, DIM);
    y += 34;
    text(ctx, 'Click the foe to strike.', x + 14, y, 15, '#8dff9a', true);
    y += 24;
  } else if (selected && hoverUnit && hoverUnit.side === 'player' && world.abilityMode && selected.kind === 'cleric') {
    text(ctx, `Mend ${hoverUnit.label}: +${Math.min(12, hoverUnit.maxHp - hoverUnit.hp)} HP. Click to heal.`, x + 14, y, 15.5, '#8dff9a', true);
    y += 26;
  } else {
    text(ctx, selected ? 'Hover a foe in red range to preview.' : 'Blue = move range · Red = attack range.', x + 14, y, 15, DIM);
    y += 26;
  }
  if (world.abilityMode && selected) {
    text(ctx, `★ ${selected.ability} armed — pick a target (Q/Esc cancels).`, x + 14, y, 15, '#ffe066', true);
    y += 26;
  }

  // --- buttons ---
  y += 4;
  const buttons = [
    { id: 'ability', label: selected && selected.ability ? `★ ${selected.ability} [Q]` : '★ Ability [Q]', on: world.abilityMode },
    { id: 'end', label: '▶ End turn [Space]', on: false },
    { id: 'restart', label: '↻ Restart [R]', on: false },
  ];
  ui.buttons = [];
  buttons.forEach((b, i) => {
    const bx = x + 14 + (i % 2) * ((w - 36) / 2 + 8);
    const by = y + Math.floor(i / 2) * 52;
    const bw = i === 2 ? w - 28 : (w - 36) / 2;
    ctx.fillStyle = b.on ? '#8a6d1d' : '#22406e';
    roundRect(ctx, bx, by, bw, 42, 9); ctx.fill();
    ctx.strokeStyle = b.on ? '#ffe066' : '#3f66a8'; ctx.lineWidth = 1.5; roundRect(ctx, bx, by, bw, 42, 9); ctx.stroke();
    text(ctx, b.label, bx + bw / 2, by + 21, 16, INK, true, 'center');
    ui.buttons.push({ ...b, x: bx, y: by, w: bw, h: 42 });
  });
  y += 100;

  // --- battle log ---
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 22;
  text(ctx, 'BATTLE LOG', x + 14, y, 13, DIM, true);
  y += 20;
  for (const line of world.log.slice(-3)) {
    text(ctx, line.length > 52 ? `${line.slice(0, 51)}…` : line, x + 14, y, 13.5, '#c7d5f2');
    y += 18;
  }
  y += 4;
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 22;
  text(ctx, 'HOW TO PLAY', x + 14, y, 13, DIM, true);
  y += 20;
  for (const line of HELP_LINES) { text(ctx, line, x + 14, y, 13, DIM); y += 17; }
}

function drawEndOverlay(ctx, world, ui) {
  if (world.phase !== 'won' && world.phase !== 'lost') return;
  ctx.fillStyle = 'rgba(6,10,22,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = world.phase === 'won';
  ctx.fillStyle = '#131f3a'; roundRect(ctx, 340, 230, 600, 330, 18); ctx.fill();
  ctx.strokeStyle = won ? '#ffd166' : '#ff5d5d'; ctx.lineWidth = 3; roundRect(ctx, 340, 230, 600, 330, 18); ctx.stroke();
  text(ctx, won ? '🏮 VICTORY' : '✖ THE LANTERNS FALL', 640, 300, 46, won ? '#ffd166' : '#ff8fa3', true, 'center');
  const last = world.levelIndex >= 2;
  text(ctx, won
    ? (last ? 'All three beacons burn again. Campaign complete!' : `${world.level.name} cleared in ${world.turn} rounds.`)
    : 'Your party has fallen. Reposition, use cover, try again.', 640, 356, 19, INK, false, 'center');
  text(ctx, `Party standing: ${living(world, 'player').length}/5 · Foes left: ${living(world, 'enemy').length} · Rounds: ${world.turn}`, 640, 392, 17, DIM, false, 'center');
  const label = won && !last ? '▶ Next mission [Enter]' : '↻ Play again [Enter]';
  ctx.fillStyle = '#22406e'; roundRect(ctx, 490, 440, 300, 56, 12); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; roundRect(ctx, 490, 440, 300, 56, 12); ctx.stroke();
  text(ctx, label, 640, 468, 20, INK, true, 'center');
  ui.buttons = [{ id: 'next', x: 490, y: 440, w: 300, h: 56 }];
}

export function drawGame(ctx, world, ui, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0d1730'); grad.addColorStop(1, '#0a1224');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (world.shake > 0.2) ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  drawTerrain(ctx, world, time);
  drawOverlays(ctx, world, time);
  drawUnits(ctx, world, time);
  ctx.restore();
  drawTopBar(ctx, world, ui);
  drawPanel(ctx, world, ui);
  drawEndOverlay(ctx, world, ui);
}

// All drawing: a dusk battlefield lit by the party's lanterns. Terrain,
// darkness that falls away from lantern light, range overlays that never
// hide the grid, cloaked figure units with class weapons, the initiative
// bar, and the HUD panel with unit card, combat preview, battle log and
// help. Canvas only, no assets, no network.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H, HELP_LINES } from './config.js';
import {
  tileChar, terrainAt, unitAt, byId, moveRange, attackTiles, initiativeOrder,
  living, inAttackRange, lightLevel, lightSources, pathTo,
} from './world.js';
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

const tileCenter = (c, r) => [BOARD_X + c * TILE + 32, BOARD_Y + r * TILE + 32];

// ---------------------------------------------------------------- terrain
function drawPine(ctx, tx, ty, s, tone) {
  ctx.fillStyle = '#4a3423';
  ctx.fillRect(tx - 2 * s, ty, 4 * s, 9 * s);
  for (let tier = 0; tier < 3; tier++) {
    const w = (15 - tier * 4) * s;
    const top = ty - (12 + tier * 10) * s;
    ctx.fillStyle = tone[tier];
    ctx.beginPath();
    ctx.moveTo(tx, top);
    ctx.lineTo(tx - w, top + 15 * s);
    ctx.lineTo(tx + w, top + 15 * s);
    ctx.closePath(); ctx.fill();
  }
  // warm rim where lantern light would catch the needles
  ctx.strokeStyle = 'rgba(255,196,110,0.35)';
  ctx.lineWidth = 1.4 * s;
  ctx.beginPath(); ctx.moveTo(tx, ty - 32 * s); ctx.lineTo(tx + 7 * s, ty - 12 * s); ctx.stroke();
}

function drawTerrain(ctx, world, time) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
    const ch = tileChar(world, c, r);
    const checker = (c + r) % 2 === 0;
    if (ch === '~') {
      const grad = ctx.createLinearGradient(x, y, x + TILE, y + TILE);
      grad.addColorStop(0, '#22648f'); grad.addColorStop(0.55, '#1c5480'); grad.addColorStop(1, '#17456e');
      ctx.fillStyle = grad; ctx.fillRect(x, y, TILE, TILE);
      // sandy banks where the river meets land
      ctx.fillStyle = 'rgba(214,188,130,0.5)';
      if (c > 0 && tileChar(world, c - 1, r) !== '~') ctx.fillRect(x, y, 5, TILE);
      if (c < COLS - 1 && tileChar(world, c + 1, r) !== '~') ctx.fillRect(x + TILE - 5, y, 5, TILE);
      if (r > 0 && tileChar(world, c, r - 1) !== '~') ctx.fillRect(x, y, TILE, 5);
      if (r < ROWS - 1 && tileChar(world, c, r + 1) !== '~') ctx.fillRect(x, y + TILE - 5, TILE, 5);
      ctx.strokeStyle = 'rgba(170,225,255,0.6)'; ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const wy = y + 18 + i * 26 + Math.sin(time / 600 + c * 1.7 + r) * 2;
        ctx.beginPath(); ctx.moveTo(x + 9, wy);
        ctx.quadraticCurveTo(x + 22, wy - 6, x + 34, wy);
        ctx.quadraticCurveTo(x + 46, wy + 6, x + 55, wy); ctx.stroke();
      }
      // moonlit sparkles
      ctx.fillStyle = 'rgba(220,240,255,0.75)';
      for (let i = 0; i < 2; i++) {
        const sx = x + 10 + jitter(c, r, i + 40) * 44;
        const sy = y + 10 + jitter(c, r, i + 50) * 44;
        const tw = 0.5 + 0.5 * Math.sin(time / 420 + i * 2.1 + c);
        ctx.globalAlpha = 0.25 + 0.55 * tw;
        ctx.fillRect(sx, sy, 3, 1.6);
      }
      ctx.globalAlpha = 1;
    } else if (ch === '#') {
      ctx.fillStyle = '#2c3348'; ctx.fillRect(x, y, TILE, TILE);
      // brick courses with staggered joints and moss
      for (let row = 0; row < 4; row++) {
        const by = y + 4 + row * 15;
        const offset = row % 2 ? -16 : 0;
        for (let bx = x + offset; bx < x + TILE; bx += 32) {
          ctx.fillStyle = (row + Math.round(bx / 32)) % 2 ? '#4b5670' : '#424e66';
          ctx.fillRect(Math.max(x + 3, bx + 2), by, Math.min(28, x + TILE - 3 - Math.max(x + 3, bx + 2)), 12);
        }
        ctx.fillStyle = 'rgba(255,255,255,0.13)'; ctx.fillRect(x + 3, by, TILE - 6, 2.5);
      }
      ctx.fillStyle = 'rgba(90,160,90,0.55)';
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(x + 10 + jitter(c, r, i + 60) * 44, y + 8 + jitter(c, r, i + 70) * 48, 5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 1;
      ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
    } else {
      // dusk meadow / pinewood floor / hill, checkerboard kept subtle
      ctx.fillStyle = ch === 'F' ? (checker ? '#2c4f38' : '#274731')
        : ch === 'H' ? (checker ? '#6e5c39' : '#645434')
        : (checker ? '#42704c' : '#3a6444');
      ctx.fillRect(x, y, TILE, TILE);
      // soft ground patches
      ctx.fillStyle = checker ? 'rgba(255,240,190,0.05)' : 'rgba(0,0,0,0.07)';
      ctx.beginPath();
      ctx.ellipse(x + 16 + jitter(c, r, 3) * 32, y + 16 + jitter(c, r, 4) * 32, 20, 12, jitter(c, r, 5) * 3, 0, Math.PI * 2);
      ctx.fill();
      // grass blades catching the last light
      ctx.strokeStyle = 'rgba(190,230,170,0.28)'; ctx.lineWidth = 1.5;
      for (let i = 0; i < 4; i++) {
        const gx = x + 7 + jitter(c, r, i) * 48, gy = y + 12 + jitter(c, r, i + 9) * 42;
        ctx.beginPath(); ctx.moveTo(gx, gy);
        ctx.quadraticCurveTo(gx + 1, gy - 5, gx + 4, gy - 8); ctx.stroke();
      }
      // tiny dusk flowers on some meadow tiles
      if (ch === '.' && jitter(c, r, 21) > 0.62) {
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = ['#ffd9e8', '#fff3b0', '#cdb4ff'][i];
          ctx.beginPath();
          ctx.arc(x + 12 + jitter(c, r, i + 22) * 40, y + 12 + jitter(c, r, i + 26) * 40, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (ch === 'F') {
        drawPine(ctx, x + 18, y + 46, 0.95, ['#173d27', '#1d4d30', '#256b3c']);
        drawPine(ctx, x + 44, y + 50, 1.1, ['#14351f', '#1a4529', '#206033']);
        drawPine(ctx, x + 32, y + 34, 0.8, ['#1a4529', '#206033', '#2a7a45']);
      }
      if (ch === 'H') {
        // contour rings + summit marker
        ctx.strokeStyle = 'rgba(46,34,14,0.6)'; ctx.lineWidth = 2;
        for (const [rx, ry] of [[27, 19], [19, 13], [11, 8]]) {
          ctx.beginPath(); ctx.ellipse(x + 32, y + 38, rx, ry, 0, Math.PI, Math.PI * 2); ctx.stroke();
        }
        ctx.fillStyle = '#8a744a';
        ctx.beginPath(); ctx.moveTo(x + 14, y + 52); ctx.lineTo(x + 32, y + 20); ctx.lineTo(x + 50, y + 52); ctx.closePath(); ctx.fill();
        ctx.fillStyle = 'rgba(255,233,168,0.85)';
        ctx.beginPath(); ctx.moveTo(x + 26, y + 32); ctx.lineTo(x + 32, y + 20); ctx.lineTo(x + 38, y + 32); ctx.closePath(); ctx.fill();
        text(ctx, '▲ +15', x + 32, y + 11, 11.5, '#ffe9a8', true, 'center');
      }
      if (ch === '*') {
        const pulse = 0.6 + 0.4 * Math.sin(time / 350);
        ctx.fillStyle = `rgba(255,209,102,${0.2 + 0.13 * pulse})`;
        ctx.beginPath(); ctx.arc(x + 32, y + 32, 29, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2.5;
        ctx.setLineDash([6, 5]); ctx.lineDashOffset = -time / 60;
        ctx.beginPath(); ctx.arc(x + 32, y + 32, 25, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        // stone plinth + great lantern
        ctx.fillStyle = '#3d465e'; ctx.fillRect(x + 20, y + 48, 24, 7);
        ctx.fillStyle = '#2c2413'; ctx.fillRect(x + 29, y + 8, 6, 9);
        ctx.fillStyle = '#8a6d1d'; roundRect(ctx, x + 21, y + 17, 22, 30, 5); ctx.fill();
        ctx.fillStyle = '#ffd166'; roundRect(ctx, x + 24, y + 20, 16, 24, 4); ctx.fill();
        ctx.fillStyle = '#fff6d8'; roundRect(ctx, x + 28, y + 24, 8, 16, 3); ctx.fill();
        ctx.fillStyle = '#2c2413'; ctx.fillRect(x + 25, y + 47, 14, 4);
      }
    }
    ctx.strokeStyle = 'rgba(8,12,24,0.32)'; ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  }
  // coordinates
  for (let c = 0; c < COLS; c++) text(ctx, String.fromCharCode(65 + c), BOARD_X + c * TILE + 32, BOARD_Y - 12, 12, DIM, true, 'center');
  for (let r = 0; r < ROWS; r++) text(ctx, String(r + 1), BOARD_X - 12, BOARD_Y + r * TILE + 32, 12, DIM, true, 'center');
}

// Dusk falls where no lantern reaches; warm glow pools around each bearer.
function drawLight(ctx, world, time) {
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const level = lightLevel(world, c, r);
    const alpha = (1 - level) * 0.30;
    if (alpha > 0.01) {
      ctx.fillStyle = `rgba(10,16,44,${alpha.toFixed(3)})`;
      ctx.fillRect(BOARD_X + c * TILE, BOARD_Y + r * TILE, TILE, TILE);
    }
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(BOARD_X, BOARD_Y, COLS * TILE, ROWS * TILE);
  ctx.clip();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of lightSources(world)) {
    const [cx, cy] = tileCenter(s.col, s.row);
    const flicker = 1 + 0.05 * Math.sin(time / 190 + s.col * 3 + s.row);
    const radius = (s.radius + 0.9) * TILE * flicker;
    const grad = ctx.createRadialGradient(cx, cy, 6, cx, cy, radius);
    grad.addColorStop(0, 'rgba(255,190,90,0.22)');
    grad.addColorStop(0.45, 'rgba(255,170,70,0.10)');
    grad.addColorStop(1, 'rgba(255,160,60,0)');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(cx, cy, radius, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// Drifting fireflies over the dark parts of the board.
function drawFireflies(ctx, time) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 26; i++) {
    const fx = BOARD_X + jitter(i, 7, 1) * COLS * TILE + Math.sin(time / 900 + i * 1.7) * 14;
    const fy = BOARD_Y + jitter(i, 7, 2) * ROWS * TILE + Math.cos(time / 1100 + i * 2.3) * 10;
    const glow = 0.35 + 0.65 * Math.abs(Math.sin(time / 700 + i * 2.9));
    ctx.fillStyle = `rgba(255,230,150,${(0.5 * glow).toFixed(3)})`;
    ctx.beginPath(); ctx.arc(fx, fy, 1.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- overlays
function drawOverlays(ctx, world, time) {
  const selected = byId(world, world.selectedId);
  if (!selected || world.phase !== 'player' || !selected.alive) return;
  // attack range first (under move range): translucent red with a bright rim
  if (!selected.acted) {
    for (const [c, r] of attackTiles(world, selected)) {
      const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
      ctx.fillStyle = 'rgba(255,70,70,0.22)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.strokeStyle = 'rgba(255,110,110,0.7)'; ctx.lineWidth = 1.5;
      ctx.strokeRect(x + 2.5, y + 2.5, TILE - 5, TILE - 5);
    }
  }
  // move range: blue wash + centre dot, terrain still readable underneath
  const reach = !selected.moved ? moveRange(world, selected) : null;
  if (reach) {
    for (const key of reach.keys()) {
      const [c, r] = key.split(',').map(Number);
      if (c === selected.col && r === selected.row) continue;
      const x = BOARD_X + c * TILE, y = BOARD_Y + r * TILE;
      ctx.fillStyle = 'rgba(80,170,255,0.36)'; ctx.fillRect(x + 2, y + 2, TILE - 4, TILE - 4);
      ctx.fillStyle = 'rgba(225,242,255,0.95)';
      ctx.beginPath(); ctx.arc(x + 32, y + 32, 4.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // dotted path preview to the hovered destination, with its move cost
  if (reach && world.hover && reach.has(`${world.hover.col},${world.hover.row}`)) {
    const path = pathTo(world, selected, world.hover.col, world.hover.row);
    if (path) {
      const [sx, sy] = tileCenter(selected.col, selected.row);
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
      ctx.setLineDash([1, 11]); ctx.lineDashOffset = -time / 40;
      ctx.beginPath(); ctx.moveTo(sx, sy + 14);
      for (const [c, r] of path.steps) {
        const [px, py] = tileCenter(c, r);
        ctx.lineTo(px, py + 14);
      }
      ctx.stroke(); ctx.setLineDash([]);
      const [hx, hy] = tileCenter(world.hover.col, world.hover.row);
      ctx.fillStyle = 'rgba(10,18,38,0.92)'; roundRect(ctx, hx - 26, hy - 30, 52, 19, 6); ctx.fill();
      ctx.strokeStyle = '#8fc2ff'; ctx.lineWidth = 1.2; roundRect(ctx, hx - 26, hy - 30, 52, 19, 6); ctx.stroke();
      text(ctx, `move ${path.cost}`, hx, hy - 20, 12, '#cfe6ff', true, 'center');
    }
  }
  // attack arrow to the hovered foe, labelled with the forecast
  const hoverUnit = world.hover ? unitAt(world, world.hover.col, world.hover.row) : null;
  if (hoverUnit && hoverUnit.side !== selected.side && !selected.acted
      && inAttackRange(world, selected, hoverUnit)) {
    const opts = world.abilityMode
      ? { pierce: selected.kind === 'archer', splash: selected.kind === 'mage', charge: selected.kind === 'lancer' && selected.movedTiles >= 3 }
      : {};
    const p = previewAttack(world, selected, hoverUnit, opts);
    const [ax, ay] = tileCenter(selected.col, selected.row);
    const [bx, by] = tileCenter(hoverUnit.col, hoverUnit.row);
    const mx = (ax + bx) / 2, my = Math.min(ay, by) - 56;
    ctx.strokeStyle = '#ffdf6b'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    ctx.setLineDash([8, 6]); ctx.lineDashOffset = -time / 45;
    ctx.beginPath(); ctx.moveTo(ax, ay - 16);
    ctx.quadraticCurveTo(mx, my, bx, by - 18); ctx.stroke();
    ctx.setLineDash([]);
    const angle = Math.atan2(by - 18 - my, bx - mx);
    ctx.fillStyle = '#ffdf6b';
    ctx.beginPath();
    ctx.moveTo(bx, by - 18);
    ctx.lineTo(bx - 13 * Math.cos(angle - 0.42), by - 18 - 13 * Math.sin(angle - 0.42));
    ctx.lineTo(bx - 13 * Math.cos(angle + 0.42), by - 18 - 13 * Math.sin(angle + 0.42));
    ctx.closePath(); ctx.fill();
    const label = `${p.damage} dmg · ${p.hit}%${p.lanternLight ? ' 🏮' : ''}`;
    ctx.font = '700 13px system-ui, sans-serif';
    const lw = ctx.measureText(label).width + 18;
    ctx.fillStyle = 'rgba(40,14,14,0.94)'; roundRect(ctx, mx - lw / 2, my - 12, lw, 22, 7); ctx.fill();
    ctx.strokeStyle = '#ff8a6b'; ctx.lineWidth = 1.4; roundRect(ctx, mx - lw / 2, my - 12, lw, 22, 7); ctx.stroke();
    text(ctx, label, mx, my, 13, '#ffe9a8', true, 'center');
  }
  // hover tile
  if (world.hover) {
    const x = BOARD_X + world.hover.col * TILE, y = BOARD_Y + world.hover.row * TILE;
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2.5;
    ctx.strokeRect(x + 1.5, y + 1.5, TILE - 3, TILE - 3);
  }
  // pulsing ring on the selected unit
  const [sx, sy] = tileCenter(selected.col, selected.row);
  ctx.strokeStyle = `rgba(255,230,120,${0.65 + 0.35 * Math.sin(time / 220)})`;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(sx, sy + 18, 25, 9.5, 0, 0, Math.PI * 2); ctx.stroke();
}

// ---------------------------------------------------------------- units
// Small class glyph for the turn-order bar.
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

const shade = (hex, f) => {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.min(255, Math.round(((n >> 16) & 255) * f));
  const g = Math.min(255, Math.round(((n >> 8) & 255) * f));
  const b = Math.min(255, Math.round((n & 255) * f));
  return `rgb(${r},${g},${b})`;
};

// A cloaked little figure: body, head, class headgear and weapon, so every
// unit reads as a person (or a gloom-thing) instead of an icon. (cx, baseY)
// is the ground point; s scales the ~48px figure.
function drawFigure(ctx, unit, cx, baseY, s, time) {
  const hero = unit.side === 'player';
  const cloak = hero ? unit.color : shade(unit.color, 0.62);
  const cloakDark = shade(unit.color, hero ? 0.62 : 0.4);
  const skin = hero ? '#f2c49b' : '#8d7d9b';
  ctx.lineCap = 'round';

  // weapon behind the body where it belongs (lance, staff, bow)
  ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.4 * s;
  if (unit.kind === 'lancer') {
    ctx.beginPath(); ctx.moveTo(cx - 13 * s, baseY - 2 * s); ctx.lineTo(cx + 17 * s, baseY - 46 * s); ctx.stroke();
    ctx.fillStyle = '#e8f2ff';
    ctx.beginPath(); ctx.moveTo(cx + 17 * s, baseY - 46 * s); ctx.lineTo(cx + 24 * s, baseY - 52 * s);
    ctx.lineTo(cx + 20 * s, baseY - 40 * s); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#c792ff'; // pennant
    ctx.beginPath(); ctx.moveTo(cx + 14 * s, baseY - 42 * s); ctx.lineTo(cx + 3 * s, baseY - 38 * s);
    ctx.lineTo(cx + 13 * s, baseY - 34 * s); ctx.closePath(); ctx.fill();
  } else if (unit.kind === 'mage' || unit.kind === 'hexer') {
    ctx.beginPath(); ctx.moveTo(cx + 14 * s, baseY); ctx.lineTo(cx + 17 * s, baseY - 40 * s); ctx.stroke();
  } else if (unit.kind === 'cleric') {
    ctx.beginPath(); ctx.moveTo(cx + 15 * s, baseY); ctx.lineTo(cx + 15 * s, baseY - 42 * s); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cx + 15 * s, baseY - 42 * s); ctx.lineTo(cx + 21 * s, baseY - 42 * s); ctx.stroke();
  }

  // cloak: rounded trapezoid with a darker hem and a belt
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(cx - 8 * s, baseY - 30 * s);
  ctx.quadraticCurveTo(cx, baseY - 35 * s, cx + 8 * s, baseY - 30 * s);
  ctx.lineTo(cx + 13 * s, baseY - 1 * s);
  ctx.quadraticCurveTo(cx, baseY + 3 * s, cx - 13 * s, baseY - 1 * s);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,20,0.55)'; ctx.lineWidth = 1.6 * s; ctx.stroke();
  ctx.fillStyle = cloakDark;
  ctx.beginPath();
  ctx.moveTo(cx - 12 * s, baseY - 6 * s); ctx.lineTo(cx + 12 * s, baseY - 6 * s);
  ctx.lineTo(cx + 13 * s, baseY - 1 * s);
  ctx.quadraticCurveTo(cx, baseY + 3 * s, cx - 13 * s, baseY - 1 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = hero ? '#3a2c14' : '#1c1426';
  ctx.fillRect(cx - 9 * s, baseY - 17 * s, 18 * s, 3.4 * s);
  ctx.fillStyle = '#ffd166'; ctx.fillRect(cx - 2 * s, baseY - 17 * s, 4 * s, 3.4 * s);
  // scarf / collar in a lighter tone
  ctx.fillStyle = shade(unit.color, 1.35);
  ctx.beginPath(); ctx.ellipse(cx, baseY - 29 * s, 7.5 * s, 3.6 * s, 0, 0, Math.PI * 2); ctx.fill();

  // head
  const hy = baseY - 38 * s;
  ctx.fillStyle = skin;
  ctx.beginPath(); ctx.arc(cx, hy, 8 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(8,10,20,0.45)'; ctx.lineWidth = 1.3 * s; ctx.stroke();
  // eyes: heroes look ahead, gloom-things glow
  if (hero) {
    ctx.fillStyle = '#22304a';
    ctx.beginPath(); ctx.arc(cx - 3 * s, hy + 0.5 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3 * s, hy + 0.5 * s, 1.3 * s, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(120,70,40,0.8)'; ctx.lineWidth = 1.2 * s;
    ctx.beginPath(); ctx.arc(cx, hy + 3 * s, 2.6 * s, 0.25, Math.PI - 0.25); ctx.stroke();
  } else {
    ctx.save();
    ctx.shadowColor = '#ffdf6b'; ctx.shadowBlur = 7 * s;
    ctx.fillStyle = '#ffe066';
    ctx.beginPath(); ctx.arc(cx - 3.2 * s, hy, 1.7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(cx + 3.2 * s, hy, 1.7 * s, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  // headgear + front weapons per kind
  ctx.lineWidth = 2.6 * s;
  switch (unit.kind) {
    case 'knight': {
      ctx.fillStyle = '#c9d6ea'; // steel helm with plume
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 8.6 * s, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - 8.6 * s, hy - 2.4 * s, 17.2 * s, 3 * s);
      ctx.fillStyle = '#4da3ff';
      ctx.beginPath(); ctx.ellipse(cx, hy - 11 * s, 3 * s, 5.5 * s, 0.35, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4da3ff'; // shield
      ctx.beginPath();
      ctx.moveTo(cx - 19 * s, baseY - 26 * s); ctx.lineTo(cx - 7 * s, baseY - 26 * s);
      ctx.lineTo(cx - 7 * s, baseY - 13 * s); ctx.lineTo(cx - 13 * s, baseY - 6 * s);
      ctx.lineTo(cx - 19 * s, baseY - 13 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#dbe9ff'; ctx.lineWidth = 1.6 * s; ctx.stroke();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(cx - 13 * s, baseY - 17 * s, 2.6 * s, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e8f2ff'; ctx.lineWidth = 3 * s; // sword
      ctx.beginPath(); ctx.moveTo(cx + 11 * s, baseY - 18 * s); ctx.lineTo(cx + 19 * s, baseY - 32 * s); ctx.stroke();
      break;
    }
    case 'archer': {
      ctx.fillStyle = '#2e7d46'; // hood
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 9 * s, Math.PI * 0.95, Math.PI * 2.05); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx - 9 * s, hy - 2 * s); ctx.lineTo(cx - 6 * s, hy + 6 * s);
      ctx.lineTo(cx - 2 * s, hy - 1 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3.2 * s; // bow
      ctx.beginPath(); ctx.arc(cx + 13 * s, baseY - 22 * s, 14 * s, -1.2, 1.2); ctx.stroke();
      ctx.strokeStyle = '#f4f7ff'; ctx.lineWidth = 1.3 * s;
      ctx.beginPath();
      ctx.moveTo(cx + 13 * s + 14 * s * Math.cos(-1.2), baseY - 22 * s + 14 * s * Math.sin(-1.2));
      ctx.lineTo(cx + 13 * s + 14 * s * Math.cos(1.2), baseY - 22 * s + 14 * s * Math.sin(1.2));
      ctx.stroke();
      ctx.strokeStyle = '#ffe9a8'; ctx.lineWidth = 2.2 * s; // nocked arrow
      ctx.beginPath(); ctx.moveTo(cx + 8 * s, baseY - 22 * s); ctx.lineTo(cx + 26 * s, baseY - 22 * s); ctx.stroke();
      break;
    }
    case 'mage': {
      ctx.fillStyle = '#b45f1d'; // pointed hat
      ctx.beginPath(); ctx.moveTo(cx - 10 * s, hy - 4 * s); ctx.lineTo(cx + 3 * s, hy - 24 * s);
      ctx.lineTo(cx + 9 * s, hy - 4 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.ellipse(cx, hy - 4 * s, 11 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffd166';
      ctx.beginPath(); ctx.arc(cx + 3 * s, hy - 24 * s, 2.4 * s, 0, Math.PI * 2); ctx.fill();
      const flick = 1 + 0.16 * Math.sin(time / 130 + cx);
      ctx.save(); ctx.shadowColor = '#ff9f43'; ctx.shadowBlur = 14 * s;
      ctx.fillStyle = '#ff9f43';
      ctx.beginPath(); ctx.ellipse(cx + 17 * s, baseY - 45 * s, 5 * s * flick, 7.5 * s * flick, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffe066';
      ctx.beginPath(); ctx.ellipse(cx + 17 * s, baseY - 43 * s, 2.6 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'cleric': {
      ctx.fillStyle = '#e8dcc0'; // cream hood
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 9.2 * s, Math.PI * 0.92, Math.PI * 2.08); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 9 * s, hy - 2 * s); ctx.lineTo(cx + 6 * s, hy + 7 * s);
      ctx.lineTo(cx + 2 * s, hy - 1 * s); ctx.closePath(); ctx.fill();
      // the great lantern, hanging from its pole
      ctx.save(); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 16 * s;
      ctx.fillStyle = '#8a6d1d'; roundRect(ctx, cx + 15 * s, baseY - 41 * s, 12 * s, 15 * s, 3 * s); ctx.fill();
      ctx.fillStyle = '#ffd166'; roundRect(ctx, cx + 17 * s, baseY - 39 * s, 8 * s, 11 * s, 2.5 * s); ctx.fill();
      ctx.fillStyle = '#fff6d8'; roundRect(ctx, cx + 19.4 * s, baseY - 36.5 * s, 3.4 * s, 6 * s, 1.6 * s); ctx.fill();
      ctx.restore();
      break;
    }
    case 'lancer': {
      ctx.fillStyle = '#c9d6ea'; // crested helm
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 8.6 * s, Math.PI, Math.PI * 2); ctx.fill();
      ctx.fillRect(cx - 8.6 * s, hy - 2.4 * s, 17.2 * s, 3 * s);
      ctx.fillStyle = '#c792ff';
      ctx.beginPath(); ctx.ellipse(cx, hy - 10.5 * s, 6.5 * s, 3 * s, 0, 0, Math.PI * 2); ctx.fill();
      break;
    }
    case 'brute': {
      ctx.strokeStyle = '#e8ddc8'; ctx.lineWidth = 3.6 * s; // horns
      ctx.beginPath(); ctx.moveTo(cx - 7 * s, hy - 5 * s);
      ctx.quadraticCurveTo(cx - 15 * s, hy - 9 * s, cx - 14 * s, hy - 17 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 7 * s, hy - 5 * s);
      ctx.quadraticCurveTo(cx + 15 * s, hy - 9 * s, cx + 14 * s, hy - 17 * s); ctx.stroke();
      ctx.fillStyle = '#fff'; // fangs
      ctx.beginPath(); ctx.moveTo(cx - 4 * s, hy + 4.5 * s); ctx.lineTo(cx - 2.4 * s, hy + 8 * s);
      ctx.lineTo(cx - 0.8 * s, hy + 4.5 * s); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(cx + 0.8 * s, hy + 4.5 * s); ctx.lineTo(cx + 2.4 * s, hy + 8 * s);
      ctx.lineTo(cx + 4 * s, hy + 4.5 * s); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = 3.4 * s; // axe haft
      ctx.beginPath(); ctx.moveTo(cx + 12 * s, baseY - 6 * s); ctx.lineTo(cx + 18 * s, baseY - 30 * s); ctx.stroke();
      ctx.fillStyle = '#aebdd4'; // axe head
      ctx.beginPath(); ctx.moveTo(cx + 18 * s, baseY - 34 * s); ctx.lineTo(cx + 27 * s, baseY - 28 * s);
      ctx.lineTo(cx + 19 * s, baseY - 21 * s); ctx.closePath(); ctx.fill();
      break;
    }
    case 'skirmisher': {
      ctx.fillStyle = '#5e2432'; // deep hood + mask
      ctx.beginPath(); ctx.arc(cx, hy - 1 * s, 9.4 * s, Math.PI * 0.9, Math.PI * 2.1); ctx.fill();
      ctx.fillRect(cx - 7 * s, hy + 1.5 * s, 14 * s, 5.5 * s);
      ctx.strokeStyle = '#e8f2ff'; ctx.lineWidth = 2.8 * s; // twin daggers
      ctx.beginPath(); ctx.moveTo(cx - 11 * s, baseY - 16 * s); ctx.lineTo(cx - 19 * s, baseY - 26 * s); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx + 11 * s, baseY - 16 * s); ctx.lineTo(cx + 19 * s, baseY - 26 * s); ctx.stroke();
      break;
    }
    case 'hexer': {
      ctx.fillStyle = '#3d2a63'; // tall crooked hood
      ctx.beginPath(); ctx.moveTo(cx - 9 * s, hy + 2 * s); ctx.lineTo(cx - 2 * s, hy - 22 * s);
      ctx.lineTo(cx + 6 * s, hy - 13 * s); ctx.lineTo(cx + 9 * s, hy + 2 * s); ctx.closePath(); ctx.fill();
      // the gloom eye, floating over the staff
      const bobEye = Math.sin(time / 480 + cx) * 2 * s;
      ctx.save(); ctx.shadowColor = '#b388ff'; ctx.shadowBlur = 12 * s;
      ctx.fillStyle = '#e6dcff';
      ctx.beginPath(); ctx.ellipse(cx + 17 * s, baseY - 47 * s + bobEye, 7 * s, 5 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4a2a8a';
      ctx.beginPath(); ctx.arc(cx + 17 * s, baseY - 47 * s + bobEye, 2.8 * s, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      break;
    }
    case 'warden': {
      ctx.fillStyle = '#6e3a26'; // battlement helm
      ctx.fillRect(cx - 9 * s, hy - 13 * s, 18 * s, 10 * s);
      for (let i = 0; i < 3; i++) ctx.fillRect(cx - 9 * s + i * 6.5 * s, hy - 17 * s, 4.4 * s, 5 * s);
      ctx.fillStyle = '#ff7043'; // ember slit
      ctx.fillRect(cx - 6 * s, hy - 8 * s, 12 * s, 2.4 * s);
      ctx.fillStyle = '#7a3b26'; // tower shield
      roundRect(ctx, cx - 20 * s, baseY - 28 * s, 13 * s, 24 * s, 3 * s); ctx.fill();
      ctx.strokeStyle = '#ffb26b'; ctx.lineWidth = 1.6 * s;
      roundRect(ctx, cx - 20 * s, baseY - 28 * s, 13 * s, 24 * s, 3 * s); ctx.stroke();
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = 3.2 * s; // mace
      ctx.beginPath(); ctx.moveTo(cx + 12 * s, baseY - 14 * s); ctx.lineTo(cx + 19 * s, baseY - 28 * s); ctx.stroke();
      ctx.fillStyle = '#aebdd4';
      ctx.beginPath(); ctx.arc(cx + 20 * s, baseY - 31 * s, 4.6 * s, 0, Math.PI * 2); ctx.fill();
      break;
    }
    default: break;
  }
  // every lantern-bearer carries a small lantern at the belt
  if (hero && unit.kind !== 'cleric') {
    ctx.save(); ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 9 * s;
    ctx.fillStyle = '#ffd166'; roundRect(ctx, cx - 15.5 * s, baseY - 15 * s, 6.5 * s, 8.5 * s, 2 * s); ctx.fill();
    ctx.fillStyle = '#fff6d8'; roundRect(ctx, cx - 14 * s, baseY - 13.4 * s, 3.6 * s, 5.4 * s, 1.4 * s); ctx.fill();
    ctx.restore();
  }
}

function drawUnits(ctx, world, time) {
  const sorted = [...world.units].filter((u) => u.alive).sort((a, b) => a.row - b.row);
  for (const unit of sorted) {
    const cx = BOARD_X + unit.col * TILE + 32;
    const baseY = BOARD_Y + unit.row * TILE + 54;
    const bob = Math.sin(time / 480 + unit.bob) * 1.4;
    const spent = unit.side === 'player' && world.phase === 'player' && unit.acted && unit.moved;
    // soft shadow + team base disc
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(cx, baseY + 3, 20, 6.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = unit.side === 'player' ? 'rgba(40,110,255,0.85)' : 'rgba(220,50,60,0.88)';
    ctx.beginPath(); ctx.ellipse(cx, baseY + 2, 20, 7, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save();
    if (spent) ctx.globalAlpha = 0.45;
    if (unit.flash > 0) { ctx.shadowColor = '#ffffff'; ctx.shadowBlur = 18 * unit.flash; }
    drawFigure(ctx, unit, cx, baseY + bob, 1.06, time);
    ctx.restore();
    // HP bar with numbers
    const w = 46, x = cx - w / 2, y = BOARD_Y + unit.row * TILE + 2;
    ctx.fillStyle = 'rgba(6,10,20,0.85)'; roundRect(ctx, x - 1, y - 1, w + 2, 11, 3); ctx.fill();
    const frac = unit.hp / unit.maxHp;
    ctx.fillStyle = frac > 0.5 ? '#52e07a' : frac > 0.25 ? '#ffc94d' : '#ff5d5d';
    if (frac > 0) { roundRect(ctx, x, y, Math.max(4, w * frac), 9, 3); ctx.fill(); }
    text(ctx, `${unit.hp}`, cx, y + 4.5, 9, '#0a1220', true, 'center');
    // AP pips for player units
    if (unit.side === 'player') {
      for (let i = 0; i < 2; i++) {
        ctx.fillStyle = i < unit.ap ? '#ffe066' : 'rgba(255,255,255,0.25)';
        ctx.beginPath(); ctx.arc(cx - 8 + i * 16, baseY + 11, 3.6, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (unit.guardBonus > 0) text(ctx, '🛡', cx + 21, baseY - 30, 13, '#9fd0ff', true, 'center');
  }
  // floating combat text
  for (const f of world.floats) {
    const x = BOARD_X + f.col * TILE + 32;
    const y = BOARD_Y + f.row * TILE + 14 - f.age * 34;
    ctx.globalAlpha = Math.max(0, 1 - f.age);
    ctx.strokeStyle = 'rgba(6,10,20,0.85)'; ctx.lineWidth = 3.5;
    ctx.font = '700 19px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.strokeText(f.text, x, y);
    text(ctx, f.text, x, y, 19, f.color, true, 'center');
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- chrome
function drawTopBar(ctx, world, ui) {
  const grad = ctx.createLinearGradient(0, 0, 0, 92);
  grad.addColorStop(0, '#14213f'); grad.addColorStop(1, '#101a30');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, 92);
  // stars over the title bar
  ctx.fillStyle = 'rgba(220,235,255,0.7)';
  for (let i = 0; i < 40; i++) {
    ctx.globalAlpha = 0.25 + jitter(i, 3, 8) * 0.6;
    ctx.fillRect(jitter(i, 3, 1) * VIEW_W, jitter(i, 3, 2) * 84, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffd166'; ctx.fillRect(0, 92, VIEW_W, 3);
  text(ctx, '🏮 LANTERNFALL COMMAND', 24, 30, 30, '#ffd166', true);
  text(ctx, world.level.name, 24, 64, 17, INK, true);
  // mission pips
  for (let i = 0; i < 3; i++) {
    ctx.fillStyle = i <= world.levelIndex ? '#ffd166' : 'rgba(255,255,255,0.22)';
    ctx.beginPath(); ctx.arc(316 + i * 20, 64, 6, 0, Math.PI * 2); ctx.fill();
    text(ctx, `${i + 1}`, 316 + i * 20, 64, 9.5, '#16213c', true, 'center');
  }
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
  let y = 128;
  const selected = byId(world, world.selectedId);
  const hoverUnit = world.hover ? unitAt(world, world.hover.col, world.hover.row) : null;

  // --- unit card (selected, else hovered) ---
  const card = selected || hoverUnit;
  if (card) {
    ctx.fillStyle = card.side === 'player' ? '#1d3f7d' : '#6d1f2a';
    roundRect(ctx, x + 14, y - 14, 54, 54, 10); ctx.fill();
    ctx.save();
    ctx.beginPath(); roundRect(ctx, x + 14, y - 14, 54, 54, 10); ctx.clip();
    drawFigure(ctx, card, x + 41, y + 38, 0.98, 1200);
    ctx.restore();
    text(ctx, card.label, x + 80, y - 2, 21, INK, true);
    text(ctx, card.side === 'player' ? 'Your unit' : 'Enemy', x + 80, y + 20, 14, card.side === 'player' ? '#8fc2ff' : '#ff8fa3', true);
    y += 50;
    // HP bar
    ctx.fillStyle = 'rgba(255,255,255,0.14)'; roundRect(ctx, x + 14, y, w - 28, 16, 5); ctx.fill();
    ctx.fillStyle = '#52e07a'; roundRect(ctx, x + 14, y, (w - 28) * card.hp / card.maxHp, 16, 5); ctx.fill();
    text(ctx, `HP ${card.hp}/${card.maxHp}`, x + w / 2, y + 8, 13, '#0a1220', true, 'center');
    y += 32;
    text(ctx, `Move ${card.move}    Range ${card.range[0]}–${card.range[1]}    ATK ${card.atk}    Hit ${card.hit}%    Speed ${card.speed}`, x + 14, y, 15.5, INK);
    y += 22;
    const terrain = terrainAt(world, card.col, card.row);
    const litNote = card.side === 'enemy'
      ? (lightLevel(world, card.col, card.row) > 0 ? ' · 🏮 in lantern light (+10 to hit)' : ' · in the dark')
      : '';
    text(ctx, `Ground: ${terrain.name}${terrain.cover ? ` · cover ${terrain.cover}%` : ''}${terrain.guard ? ` · guard ${terrain.guard}` : ''}${terrain.high ? ' · +15 hit' : ''}${litNote}`, x + 14, y, 14.5, DIM);
    y += 22;
    if (card.ability) {
      text(ctx, `★ ${card.ability} (Q): ${card.abilityText}`, x + 14, y, 14.5, '#ffe066');
      y += 22;
    }
    if (card.side === 'player') {
      text(ctx, `AP ${'●'.repeat(card.ap)}${'○'.repeat(2 - card.ap)}   ${card.moved ? 'moved ✓' : 'can move'} · ${card.acted ? 'acted ✓' : 'can act'}`, x + 14, y, 15, DIM);
      y += 24;
    }
  } else {
    text(ctx, 'Select a unit', x + 14, y + 6, 20, INK, true);
    y += 40;
  }

  // --- combat preview ---
  y += 4;
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 20;
  text(ctx, 'COMBAT PREVIEW', x + 14, y, 13, DIM, true);
  y += 24;
  const target = hoverUnit && selected && hoverUnit.side !== selected.side ? hoverUnit : null;
  if (selected && target && inAttackRange(world, selected, target) && !selected.acted) {
    const opts = world.abilityMode
      ? { pierce: selected.kind === 'archer', splash: selected.kind === 'mage', charge: selected.kind === 'lancer' && selected.movedTiles >= 3 }
      : {};
    const p = previewAttack(world, selected, target, opts);
    ctx.fillStyle = 'rgba(255,90,90,0.14)'; roundRect(ctx, x + 12, y - 17, w - 24, 82, 9); ctx.fill();
    text(ctx, `${selected.label} → ${target.label}${world.abilityMode ? ' ★' : ''}`, x + 22, y, 17, INK, true);
    y += 25;
    text(ctx, `Damage ${p.damage}${p.lethal ? '  ☠ LETHAL' : ''}    Hit ${p.hit}%    Crit ${p.crit}%`, x + 22, y, 17, '#ffd166', true);
    y += 23;
    const notes = [];
    if (p.lanternLight) notes.push('🏮 lantern light +10%');
    if (p.cover) notes.push(`cover −${p.cover}%`);
    if (p.highGround) notes.push('high ground +15%');
    if (p.guard) notes.push(`guard −${p.guard} dmg`);
    if (p.counterDamage) notes.push(`counter ${p.counterDamage} dmg`);
    text(ctx, notes.length ? notes.join(' · ') : 'clean shot, no counter', x + 22, y, 14, DIM);
    y += 32;
    text(ctx, 'Click the foe to strike.', x + 14, y, 15, '#8dff9a', true);
    y += 22;
  } else if (selected && hoverUnit && hoverUnit.side === 'player' && world.abilityMode && selected.kind === 'cleric') {
    text(ctx, `Mend ${hoverUnit.label}: +${Math.min(12, hoverUnit.maxHp - hoverUnit.hp)} HP. Click to heal.`, x + 14, y, 15.5, '#8dff9a', true);
    y += 24;
  } else {
    text(ctx, selected ? 'Hover a foe in red range to preview.' : 'Blue = move range · Red = attack range.', x + 14, y, 15, DIM);
    y += 24;
  }
  if (world.abilityMode && selected) {
    text(ctx, `★ ${selected.ability} armed — pick a target (Q/Esc cancels).`, x + 14, y, 15, '#ffe066', true);
    y += 24;
  }

  // --- buttons ---
  y += 2;
  const buttons = [
    { id: 'ability', label: selected && selected.ability ? `★ ${selected.ability} [Q]` : '★ Ability [Q]', on: world.abilityMode },
    { id: 'end', label: '▶ End turn [Space]', on: false },
    { id: 'restart', label: '↻ Restart [R]', on: false },
  ];
  ui.buttons = [];
  buttons.forEach((b, i) => {
    const bx = x + 14 + (i % 2) * ((w - 36) / 2 + 8);
    const by = y + Math.floor(i / 2) * 48;
    const bw = i === 2 ? w - 28 : (w - 36) / 2;
    ctx.fillStyle = b.on ? '#8a6d1d' : '#22406e';
    roundRect(ctx, bx, by, bw, 40, 9); ctx.fill();
    ctx.strokeStyle = b.on ? '#ffe066' : '#3f66a8'; ctx.lineWidth = 1.5; roundRect(ctx, bx, by, bw, 40, 9); ctx.stroke();
    text(ctx, b.label, bx + bw / 2, by + 20, 16, INK, true, 'center');
    ui.buttons.push({ ...b, x: bx, y: by, w: bw, h: 40 });
  });
  y += 92;

  // --- battle log ---
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 20;
  text(ctx, 'BATTLE LOG', x + 14, y, 13, DIM, true);
  y += 19;
  for (const line of world.log.slice(-3)) {
    text(ctx, line.length > 54 ? `${line.slice(0, 53)}…` : line, x + 14, y, 13.5, '#c7d5f2');
    y += 17;
  }
  y += 2;
  ctx.strokeStyle = '#2c4476'; ctx.beginPath(); ctx.moveTo(x + 14, y); ctx.lineTo(x + w - 14, y); ctx.stroke();
  y += 20;
  text(ctx, 'HOW TO PLAY', x + 14, y, 13, DIM, true);
  y += 18;
  for (const line of HELP_LINES) { text(ctx, line, x + 14, y, 12.8, DIM); y += 16; }
}

function drawEndOverlay(ctx, world, ui, time) {
  if (world.phase !== 'won' && world.phase !== 'lost') return;
  ctx.fillStyle = 'rgba(6,10,22,0.66)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const won = world.phase === 'won';
  ctx.fillStyle = '#131f3a'; roundRect(ctx, 340, 222, 600, 342, 18); ctx.fill();
  ctx.strokeStyle = won ? '#ffd166' : '#ff5d5d'; ctx.lineWidth = 3; roundRect(ctx, 340, 222, 600, 342, 18); ctx.stroke();
  // a row of lanterns along the top of the card, lit on victory
  for (let i = 0; i < 7; i++) {
    const lx = 440 + i * 67, ly = 258 + Math.sin(time / 500 + i) * 3;
    ctx.save();
    if (won) { ctx.shadowColor = '#ffd166'; ctx.shadowBlur = 16; }
    ctx.fillStyle = won ? '#ffd166' : '#4a4030';
    roundRect(ctx, lx - 9, ly - 12, 18, 24, 5); ctx.fill();
    ctx.fillStyle = won ? '#fff6d8' : '#2c2413';
    roundRect(ctx, lx - 5, ly - 8, 10, 16, 3); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#2c2413'; ctx.fillRect(lx - 4, ly - 17, 8, 5);
  }
  text(ctx, won ? '🏮 VICTORY' : '✖ THE LANTERNS FALL', 640, 316, 46, won ? '#ffd166' : '#ff8fa3', true, 'center');
  const last = world.levelIndex >= 2;
  text(ctx, won
    ? (last ? 'All three beacons burn again. Campaign complete!' : `${world.level.name} cleared in ${world.turn} rounds.`)
    : 'Your party has fallen. Reposition, use cover, try again.', 640, 368, 19, INK, false, 'center');
  text(ctx, `Party standing: ${living(world, 'player').length}/5 · Foes left: ${living(world, 'enemy').length} · Rounds: ${world.turn}`, 640, 402, 17, DIM, false, 'center');
  // grade the win: rounds and survivors
  if (won) {
    const score = living(world, 'player').length * 20 - world.turn * 2;
    const grade = score >= 86 ? 'S' : score >= 72 ? 'A' : score >= 56 ? 'B' : 'C';
    text(ctx, `Lantern grade: ${grade}`, 640, 434, 20, '#ffe066', true, 'center');
  }
  const label = won && !last ? '▶ Next mission [Enter]' : '↻ Play again [Enter]';
  ctx.fillStyle = '#22406e'; roundRect(ctx, 490, 462, 300, 56, 12); ctx.fill();
  ctx.strokeStyle = '#ffd166'; ctx.lineWidth = 2; roundRect(ctx, 490, 462, 300, 56, 12); ctx.stroke();
  text(ctx, label, 640, 490, 20, INK, true, 'center');
  ui.buttons = [{ id: 'next', x: 490, y: 462, w: 300, h: 56 }];
}

export function drawGame(ctx, world, ui, time) {
  const grad = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  grad.addColorStop(0, '#0d1730'); grad.addColorStop(1, '#0a1224');
  ctx.fillStyle = grad; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.save();
  if (world.shake > 0.2) ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  drawTerrain(ctx, world, time);
  drawLight(ctx, world, time);
  drawOverlays(ctx, world, time);
  drawUnits(ctx, world, time);
  drawFireflies(ctx, time);
  ctx.restore();
  drawTopBar(ctx, world, ui);
  drawPanel(ctx, world, ui);
  drawEndOverlay(ctx, world, ui, time);
}

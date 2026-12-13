// Pointer and keyboard input: converts canvas pixels to board tiles and
// forwards intents (select / move / strike / ability / end turn) to main.
import { COLS, ROWS, TILE, BOARD_X, BOARD_Y, VIEW_W, VIEW_H } from './config.js';

export function tileFromEvent(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  const px = (event.clientX - rect.left) * VIEW_W / rect.width;
  const py = (event.clientY - rect.top) * VIEW_H / rect.height;
  const col = Math.floor((px - BOARD_X) / TILE);
  const row = Math.floor((py - BOARD_Y) / TILE);
  return { px, py, tile: col >= 0 && row >= 0 && col < COLS && row < ROWS ? { col, row } : null };
}

export function attachInput(canvas, handlers) {
  canvas.addEventListener('mousemove', (event) => {
    const { tile } = tileFromEvent(canvas, event);
    handlers.onHover(tile);
  });
  canvas.addEventListener('click', (event) => {
    const { px, py, tile } = tileFromEvent(canvas, event);
    handlers.onClick(px, py, tile);
  });
  window.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === ' ' || key === 'tab') event.preventDefault();
    handlers.onKey(key, event);
  });
}

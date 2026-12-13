// Tiny synthesized sound effects (WebAudio oscillators, no audio files).
// Muted until the first user gesture creates the context; M toggles.
let ctx = null;
let enabled = true;

export function setSound(on) { enabled = on; }
export function soundOn() { return enabled; }

function tone(freq, dur, type = 'sine', gain = 0.08, slide = 0) {
  if (!enabled) return;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), t + dur);
    amp.gain.setValueAtTime(gain, t);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(t); osc.stop(t + dur);
  } catch { /* audio is decoration; never break the game for it */ }
}

export const sfx = {
  select: () => tone(660, 0.07, 'triangle', 0.05),
  move: () => tone(330, 0.12, 'sine', 0.05, 120),
  hit: () => { tone(180, 0.16, 'square', 0.07, -90); tone(90, 0.2, 'sine', 0.09, -30); },
  miss: () => tone(520, 0.14, 'sine', 0.04, -260),
  heal: () => { tone(523, 0.14, 'sine', 0.05); setTimeout(() => tone(784, 0.18, 'sine', 0.05), 90); },
  turn: () => tone(440, 0.12, 'triangle', 0.06),
  win: () => [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.25, 'triangle', 0.07), i * 130)),
  lose: () => [392, 330, 262].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.07), i * 170)),
};

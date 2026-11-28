/**
 * Sintetizador suave (Web Audio API): campana celesta, sonido de globito y melodía de caja musical de cuna.
 */

let audioCtx = null;
let lullabyPlaying = false;
let lullabyTimer = null;
let lullabyIdx = 0;

const LULLABY_NOTES = [
  523.25, 523.25, 783.99, 783.99, 880.0, 880.0, 783.99, 0,
  698.46, 698.46, 659.25, 659.25, 587.33, 587.33, 523.25, 0,
  783.99, 783.99, 698.46, 698.46, 659.25, 659.25, 587.33, 0,
  783.99, 783.99, 698.46, 698.46, 659.25, 659.25, 587.33, 0
];

function getCtx() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (Ctx) audioCtx = new Ctx();
  }
  if (audioCtx && audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function playTone(freq, vol = 0.08, dur = 0.48, type = 'sine') {
  if (!freq) return;
  try {
    const ctx = getCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(vol, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.04);
  } catch {}
}

export function playSoftChime() {
  playTone(659.25, 0.09, 0.45, 'sine');
  setTimeout(() => playTone(880.0, 0.09, 0.52, 'sine'), 130);
}

export function playPopSound() {
  playTone(520, 0.07, 0.09, 'triangle');
  setTimeout(() => playTone(980, 0.06, 0.16, 'sine'), 45);
}

export function toggleLullaby(onStateChange = () => {}) {
  lullabyPlaying = !lullabyPlaying;
  clearInterval(lullabyTimer);
  if (lullabyPlaying) {
    getCtx();
    const step = () => {
      if (!lullabyPlaying) return;
      const note = LULLABY_NOTES[lullabyIdx % LULLABY_NOTES.length];
      if (note) playTone(note, 0.045, 0.58, 'sine');
      lullabyIdx += 1;
    };
    step();
    lullabyTimer = setInterval(step, 520);
  }
  onStateChange(lullabyPlaying);
  return lullabyPlaying;
}

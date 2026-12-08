/**
 * Sintetizador suave (Web Audio API): campana celesta, sonido de globito y melodía de caja musical de cuna.
 */

let audioCtx = null;
let lullabyPlaying = false;
let lullabyTimer = null;
let lullabyIdx = 0;
let userPaused = false;
let stateListener = () => {};
let gestureUnlockCleanup = null;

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

function playTone(freq, vol = 0.08, dur = 0.48, type = 'sine', { onlyIfRunning = false } = {}) {
  if (!freq) return;
  try {
    const ctx = onlyIfRunning ? audioCtx : getCtx();
    if (!ctx) return;
    if (onlyIfRunning && ctx.state !== 'running') return;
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

function clearGestureUnlock() {
  if (gestureUnlockCleanup) {
    gestureUnlockCleanup();
    gestureUnlockCleanup = null;
  }
}

function beginLullabyLoop() {
  clearInterval(lullabyTimer);
  lullabyPlaying = true;
  const step = () => {
    if (!lullabyPlaying) return;
    if (audioCtx && audioCtx.state !== 'running') return;
    const note = LULLABY_NOTES[lullabyIdx % LULLABY_NOTES.length];
    if (note) playTone(note, 0.045, 0.58, 'sine');
    lullabyIdx += 1;
  };
  step();
  lullabyTimer = setInterval(step, 520);
  stateListener(true);
}

function scheduleGestureUnlock() {
  if (gestureUnlockCleanup) return;
  const events = ['pointerdown', 'touchstart', 'keydown'];
  const unlock = () => {
    clearGestureUnlock();
    if (userPaused) return;
    const ctx = getCtx();
    if (!ctx) return;
    const onReady = () => {
      if (!userPaused && !lullabyPlaying) {
        beginLullabyLoop();
      }
    };
    if (ctx.state === 'running') {
      onReady();
    } else {
      ctx.resume().then(onReady).catch(() => {});
    }
  };
  events.forEach((evt) => window.addEventListener(evt, unlock, { capture: true, passive: true }));
  gestureUnlockCleanup = () => {
    events.forEach((evt) => window.removeEventListener(evt, unlock, { capture: true }));
  };
}

export function playSoftChime() {
  playTone(659.25, 0.09, 0.45, 'sine');
  setTimeout(() => playTone(880.0, 0.09, 0.52, 'sine'), 130);
}

export function playPopSound(soft = false) {
  if (soft) {
    playTone(520, 0.025, 0.08, 'triangle', { onlyIfRunning: true });
    setTimeout(() => playTone(980, 0.02, 0.13, 'sine', { onlyIfRunning: true }), 40);
    return;
  }
  playTone(520, 0.07, 0.09, 'triangle');
  setTimeout(() => playTone(980, 0.06, 0.16, 'sine'), 45);
}

export function startLullaby(onStateChange = null, { fromGesture = false } = {}) {
  if (typeof onStateChange === 'function') stateListener = onStateChange;
  userPaused = false;

  if (lullabyPlaying) {
    const ctx = getCtx();
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    stateListener(true);
    return true;
  }

  const ctx = getCtx();
  if (!ctx) return false;

  if (fromGesture || ctx.state === 'running') {
    clearGestureUnlock();
    beginLullabyLoop();
    return true;
  }

  // Navegador suspendió audio sin gesto previo: intentar reanudar y preparar desbloqueo al primer toque
  ctx
    .resume()
    .then(() => {
      if (!userPaused && !lullabyPlaying && ctx.state === 'running') {
        clearGestureUnlock();
        beginLullabyLoop();
      }
    })
    .catch(() => {});

  scheduleGestureUnlock();
  stateListener(false);
  return false;
}

export function stopLullaby(onStateChange = null, { byUser = false } = {}) {
  if (typeof onStateChange === 'function') stateListener = onStateChange;
  if (byUser) userPaused = true;
  clearGestureUnlock();
  clearInterval(lullabyTimer);
  lullabyTimer = null;
  lullabyPlaying = false;
  stateListener(false);
  return false;
}

export function toggleLullaby(onStateChange = null) {
  if (typeof onStateChange === 'function') stateListener = onStateChange;
  if (lullabyPlaying) {
    return stopLullaby(stateListener, { byUser: true });
  }
  return startLullaby(stateListener, { fromGesture: true });
}

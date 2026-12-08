import { playPopSound, playSoftChime } from './sound.js';

const BALLOON_PALETTE = [
  { fill: '#77bae6', stroke: '#3c80b0' },
  { fill: '#a6d5f4', stroke: '#5a9bc8' },
  { fill: '#4e96ca', stroke: '#2c6b98' },
  { fill: '#d6eefc', stroke: '#7eb7df' },
  { fill: '#f3dfa7', stroke: '#c59d4e' }
];

const BALLOON_WISHES = [
  '¡Te esperamos, Vicente Ignacio! 💙',
  '¡9 de enero · 17:00 hrs! 🎈',
  '¡Lorena & Diego felices! ✨',
  '¡Una estrellita celeste en camino! ⭐',
  '¡Nos vemos en Providencia! 🧸',
  '¡Mucho amor para Vicente! 💙'
];

const BEAR_MESSAGES = [
  '👋 ¡Hola! Soy el osito de Vicente Ignacio 💙',
  '🧸 ¡Lorena y Diego te esperan el 9 de enero!',
  '🎈 ¡Los globos celestes revientan con mensajitos!',
  '✨ ¡Qué alegría celebrar juntos esta espera!',
  '🎁 ¡No olvides revisar la lista de regalos!'
];

let bearMsgIdx = 0;

export function spawnSparkles(x, y, symbols = ['✨', '💙', '⭐', '☁️']) {
  for (let i = 0; i < 8; i++) {
    const el = document.createElement('span');
    el.className = 'sparkle-burst';
    el.textContent = symbols[i % symbols.length];
    const angle = (Math.PI * 2 * i) / 8 + Math.random() * 0.4;
    const dist = 34 + Math.random() * 44;
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    el.style.setProperty('--dy', `${Math.sin(angle) * dist - 14}px`);
    document.body.appendChild(el);
    setTimeout(() => el.remove(), 920);
  }
}

function showPopWish(x, y, force = false) {
  if (!force && document.querySelectorAll('.pop-wish').length >= 3) return;
  const wish = document.createElement('div');
  wish.className = 'pop-wish';
  wish.textContent = BALLOON_WISHES[Math.floor(Math.random() * BALLOON_WISHES.length)];
  wish.style.left = `${Math.max(115, Math.min(window.innerWidth - 115, x))}px`;
  wish.style.top = `${Math.max(70, y)}px`;
  document.body.appendChild(wish);
  setTimeout(() => wish.remove(), 1780);
}

export function spawnBalloon(leftPct = null) {
  const stage = document.getElementById('balloon-stage');
  if (!stage || stage.childElementCount > 14) return;

  const color = BALLOON_PALETTE[Math.floor(Math.random() * BALLOON_PALETTE.length)];
  const size = 48 + Math.round(Math.random() * 24);
  const dur = 8.5 + Math.random() * 5.5;
  const sway = 2.4 + Math.random() * 1.8;
  const xPct = leftPct !== null ? leftPct : 6 + Math.random() * 86;

  const wrap = document.createElement('div');
  wrap.className = 'floating-balloon';
  wrap.style.left = `${xPct}%`;
  wrap.style.setProperty('--dur', `${dur}s`);
  wrap.style.setProperty('--sway', `${sway}s`);
  wrap.innerHTML = `
    <div class="balloon-sway">
      <svg width="${size}" height="${Math.round(size * 1.65)}" viewBox="0 0 60 100" fill="none">
        <path d="M30 62 C26 74, 34 84, 29 98" stroke="#6aa6d1" stroke-width="1.5" fill="none"/>
        <ellipse cx="30" cy="31" rx="23" ry="27" fill="${color.fill}" stroke="${color.stroke}" stroke-width="1.8"/>
        <ellipse cx="22" cy="21" rx="5.5" ry="9" transform="rotate(-20 22 21)" fill="#ffffff" opacity="0.52"/>
        <path d="M26 58l4 5 4-5h-8z" fill="${color.stroke}"/>
      </svg>
    </div>
  `;

  let autoPopTimer = null;
  let cleanupTimer = null;

  const popBalloon = ({ manual = false } = {}) => {
    if (wrap.dataset.popped === '1' || !wrap.isConnected) return;
    wrap.dataset.popped = '1';
    clearTimeout(autoPopTimer);
    clearTimeout(cleanupTimer);

    const rect = wrap.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height * 0.35;

    if (manual || (cy > 35 && cy < window.innerHeight - 25)) {
      playPopSound(!manual);
      spawnSparkles(cx, cy);
      showPopWish(cx, cy, manual);
    }
    wrap.remove();
  };

  wrap.addEventListener('click', (ev) => {
    ev.stopPropagation();
    popBalloon({ manual: true });
  });

  stage.appendChild(wrap);

  // Reventar automáticamente en un punto aleatorio mientras sube por la pantalla
  const popFraction = 0.24 + Math.random() * 0.48;
  const autoPopMs = Math.max(1500, Math.round(dur * 1000 * popFraction));
  autoPopTimer = setTimeout(() => popBalloon({ manual: false }), autoPopMs);
  cleanupTimer = setTimeout(() => {
    clearTimeout(autoPopTimer);
    wrap.remove();
  }, dur * 1000 + 200);
}

export function launchBalloonBurst(count = 8) {
  for (let i = 0; i < count; i++) {
    setTimeout(() => spawnBalloon(8 + i * (84 / count) + Math.random() * 6), i * 230);
  }
}

export function triggerBearGreeting() {
  const svg = document.getElementById('bear-svg');
  const speech = document.getElementById('bear-speech');
  if (!svg || !speech) return;

  svg.classList.remove('bear-excited');
  void svg.offsetWidth;
  svg.classList.add('bear-excited');

  bearMsgIdx = (bearMsgIdx + 1) % BEAR_MESSAGES.length;
  speech.textContent = BEAR_MESSAGES[bearMsgIdx];
  speech.style.transform = 'scale(1.06)';
  setTimeout(() => {
    speech.style.transform = 'scale(1)';
  }, 220);

  const rect = svg.getBoundingClientRect();
  spawnSparkles(rect.left + rect.width * 0.65, rect.top + rect.height * 0.42, ['💙', '✨', '⭐', '👋']);
  playSoftChime();
}

import { apiFetch, subscribeSse } from './api.js';
import { attachLiveRutFormatter, validateRut } from './rut.js';
import { playSoftChime, toggleLullaby } from './sound.js';
import { launchBalloonBurst, spawnBalloon, triggerBearGreeting } from './animations.js';

const state = {
  mode: 'guest', // 'guest' | 'admin'
  settings: {},
  gifts: [],
  stats: { total: 0, available: 0, reserved: 0 },
  filterCategory: 'Todos',
  filterSearch: '',
  filterOnlyAvailable: false,
  recentlyUpdatedIds: new Set(),

  // Admin state
  adminAuthenticated: false,
  adminGifts: [],
  adminRsvps: [],
  adminNotifications: [],
  adminUnread: 0,
  adminGuestsOnline: 0,
  adminActiveTab: 'notifications',
  adminGiftFilter: 'all',
  adminSoundEnabled: true,
  adminBrowserNotifEnabled: false,
  envNotificationStatus: {}
};

let stopPublicSse = null;
let stopAdminSse = null;
let countdownTimer = null;

const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));

function escapeHtml(str = '') {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateSpanish(isoDate) {
  if (!isoDate) return 'Fecha por confirmar';
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const date = new Date(y, m - 1, d);
  const str = new Intl.DateTimeFormat('es-CL', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(date);
  return str.charAt(0).toUpperCase() + str.slice(1);
}

function formatDateTimeShort(isoStr) {
  if (!isoStr) return '';
  const date = new Date(isoStr);
  if (Number.isNaN(date.getTime())) return isoStr;
  return new Intl.DateTimeFormat('es-CL', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit'
  }).format(date);
}

function showToast({ title, body = '', tone = 'info', duration = 5000 }) {
  const container = $('#toast-container');
  const el = document.createElement('div');
  el.className = `toast ${tone}`;
  el.innerHTML = `
    <span class="toast-dot" aria-hidden="true"></span>
    <div>
      <p class="toast-title">${escapeHtml(title)}</p>
      ${body ? `<p class="toast-body">${escapeHtml(body)}</p>` : ''}
    </div>
  `;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(8px)';
    el.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

function openModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.remove('hidden');
  document.body.style.overflow = 'hidden';
}

function closeModal(id) {
  const el = document.getElementById(id);
  if (!el) return;
  el.classList.add('hidden');
  if (!$$('.modal-backdrop:not(.hidden)').length) {
    document.body.style.overflow = '';
  }
}

/* ============================================================================
 * ROUTING (Guest vs Admin)
 * ========================================================================== */
function isAdminPath() {
  return window.location.pathname.startsWith('/admin') || window.location.hash === '#admin';
}

function navigateTo(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, '', path);
  }
  syncRoute();
}

async function syncRoute() {
  const adminMode = isAdminPath();
  state.mode = adminMode ? 'admin' : 'guest';

  $('#guest-view').classList.toggle('hidden', adminMode);
  $('#admin-view').classList.toggle('hidden', !adminMode);

  $$('.guest-only').forEach((el) => el.classList.toggle('hidden', adminMode));
  $$('.admin-only').forEach((el) => el.classList.toggle('hidden', !adminMode));
  $('#nav-admin-link').classList.toggle('hidden', adminMode);

  if (adminMode) {
    $('#envelope-overlay').classList.add('hidden');
    if (stopPublicSse) {
      stopPublicSse();
      stopPublicSse = null;
    }
    await initAdminMode();
  } else {
    if (stopAdminSse) {
      stopAdminSse();
      stopAdminSse = null;
    }
    await initGuestMode();
  }
}

/* ============================================================================
 * ENVELOPE + INVITATION + COUNTDOWN
 * ========================================================================== */
function maybeShowEnvelope() {
  const alreadyOpened = sessionStorage.getItem('vicente_envelope_opened') === '1';
  const hasDirectHash = window.location.hash === '#regalos' || window.location.hash === '#confirmar';
  const overlay = $('#envelope-overlay');

  if (alreadyOpened || hasDirectHash) {
    overlay.classList.add('hidden');
    return;
  }

  overlay.classList.remove('hidden', 'is-hidden', 'is-opening');
  document.body.style.overflow = 'hidden';
}

function triggerEnvelopeOpen(scrollToSelector = null) {
  const overlay = $('#envelope-overlay');
  if (overlay.classList.contains('is-opening')) return;
  overlay.classList.add('is-opening');
  sessionStorage.setItem('vicente_envelope_opened', '1');
  playSoftChime();

  setTimeout(() => {
    overlay.classList.add('is-hidden');
    document.body.style.overflow = '';
    setTimeout(() => {
      overlay.classList.add('hidden');
      if (scrollToSelector) {
        const target = document.querySelector(scrollToSelector);
        if (target) target.scrollIntoView({ behavior: 'smooth' });
      } else {
        launchBalloonBurst(8);
        setTimeout(triggerBearGreeting, 450);
      }
    }, 650);
  }, 650);
}

function applySettingsToDom(settings) {
  state.settings = settings || {};
  $$('[data-bind]').forEach((el) => {
    const key = el.getAttribute('data-bind');
    if (settings[key] !== undefined && settings[key] !== '') {
      el.textContent = settings[key];
    }
  });

  if (settings.baby_name) {
    document.title = `Baby Shower · ${settings.baby_name}`;
  }

  const dateEl = $('#event-date-formatted');
  if (dateEl) dateEl.textContent = formatDateSpanish(settings.event_date);

  const timeEl = $('#event-time-formatted');
  if (timeEl) timeEl.textContent = settings.event_time ? `${settings.event_time} hrs` : 'Hora por confirmar';

  const mapsBtn = $('#btn-open-maps');
  if (mapsBtn) {
    if (settings.event_maps_url) {
      mapsBtn.href = settings.event_maps_url;
      mapsBtn.classList.remove('hidden');
    } else {
      mapsBtn.classList.add('hidden');
    }
  }

  startCountdown();
}

function startCountdown() {
  if (countdownTimer) clearInterval(countdownTimer);

  const tick = () => {
    const dateStr = state.settings.event_date || '2027-01-09';
    const timeStr = state.settings.event_time || '16:30';
    const [y, m, d] = dateStr.split('-').map(Number);
    const [hh, mm] = timeStr.split(':').map(Number);
    const target = new Date(y, (m || 1) - 1, d || 1, hh || 16, mm || 0, 0);
    const diff = target.getTime() - Date.now();

    const caption = $('#countdown-caption');
    if (Number.isNaN(target.getTime())) return;

    if (diff <= 0) {
      if (caption) caption.textContent = '¡Llegó el gran día de Vicente Ignacio!';
      $('#cd-days').textContent = '00';
      $('#cd-hours').textContent = '00';
      $('#cd-mins').textContent = '00';
      $('#cd-secs').textContent = '00';
      return;
    }

    if (caption) caption.textContent = 'Faltan para celebrar juntos';
    const totalSec = Math.floor(diff / 1000);
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const secs = totalSec % 60;

    $('#cd-days').textContent = String(days).padStart(2, '0');
    $('#cd-hours').textContent = String(hours).padStart(2, '0');
    $('#cd-mins').textContent = String(mins).padStart(2, '0');
    $('#cd-secs').textContent = String(secs).padStart(2, '0');
  };

  tick();
  countdownTimer = setInterval(tick, 1000);
}

/* ============================================================================
 * GUEST MODE: REAL-TIME GIFT REGISTRY + RSVP
 * ========================================================================== */
async function initGuestMode() {
  maybeShowEnvelope();
  try {
    const data = await apiFetch('/api/public/state');
    applySettingsToDom(data.settings);
    state.gifts = data.gifts || [];
    state.stats = data.stats || { total: 0, available: 0, reserved: 0 };
    renderGuestRegistry();
  } catch (err) {
    showToast({ title: 'No se pudo cargar la lista', body: err.message, tone: 'error' });
  }

  if (stopPublicSse) stopPublicSse();
  stopPublicSse = subscribeSse(
    '/api/events',
    {
      gift_updated: ({ gift, stats }) => {
        if (!gift) return;
        const idx = state.gifts.findIndex((g) => g.id === gift.id);
        const prevStatus = idx !== -1 ? state.gifts[idx].status : null;
        if (idx !== -1) {
          state.gifts[idx] = gift;
        } else {
          state.gifts.push(gift);
        }
        if (stats) state.stats = stats;

        state.recentlyUpdatedIds.add(gift.id);
        setTimeout(() => state.recentlyUpdatedIds.delete(gift.id), 1800);

        // Si el invitado tenía abierto el modal de reserva justo para ese regalo y otro lo reservó
        const openModalGiftId = Number($('#reserve-gift-id').value);
        const modalOpen = !$('#reserve-modal').classList.contains('hidden');
        const onFormStep = !$('#reserve-form-step').classList.contains('hidden');
        if (modalOpen && onFormStep && openModalGiftId === gift.id && gift.status === 'reserved') {
          const errEl = $('#reserve-error');
          errEl.textContent = 'Este regalo acaba de ser elegido por otro invitado hace un instante. Por favor elige otro disponible.';
          errEl.classList.remove('hidden');
          $('#reserve-submit-btn').disabled = true;
        }

        if (prevStatus && prevStatus !== gift.status) {
          showToast({
            title: gift.status === 'reserved' ? 'Lista actualizada en vivo' : 'Regalo disponible nuevamente',
            body:
              gift.status === 'reserved'
                ? `“${gift.name}” acaba de ser reservado.`
                : `“${gift.name}” volvió a estar disponible.`,
            tone: gift.status === 'reserved' ? 'gold' : 'success'
          });
        }
        renderGuestRegistry();
      },
      gifts_changed: ({ gifts, stats }) => {
        if (Array.isArray(gifts)) state.gifts = gifts;
        if (stats) state.stats = stats;
        renderGuestRegistry();
      },
      settings_updated: ({ settings }) => {
        if (settings) applySettingsToDom(settings);
      }
    },
    (status) => {
      const ind = $('#live-indicator');
      const txt = $('#live-indicator-text');
      if (!ind || !txt) return;
      if (status === 'connected') {
        ind.classList.remove('reconnecting');
        txt.textContent = 'Conectado en tiempo real';
      } else {
        ind.classList.add('reconnecting');
        txt.textContent = 'Reconectando en vivo...';
      }
    }
  );
}

function renderGuestRegistry() {
  const { total, available, reserved } = state.stats;
  $('#stat-available').textContent = String(available);
  $('#stat-reserved').textContent = String(reserved);
  $('#stat-total').textContent = String(total);
  const pct = total > 0 ? Math.round((reserved / total) * 100) : 0;
  $('#registry-progress-fill').style.width = `${pct}%`;

  // Categorías dinámicas
  const categories = ['Todos', ...Array.from(new Set(state.gifts.map((g) => g.category)))];
  if (!categories.includes(state.filterCategory)) state.filterCategory = 'Todos';

  const pillsEl = $('#category-pills');
  pillsEl.innerHTML = categories
    .map(
      (cat) => `
      <button
        type="button"
        class="cat-pill ${cat === state.filterCategory ? 'active' : ''}"
        data-category="${escapeHtml(cat)}"
      >
        ${escapeHtml(cat)}
      </button>
    `
    )
    .join('');

  // Filtrado
  const q = state.filterSearch.trim().toLowerCase();
  const filtered = state.gifts.filter((g) => {
    if (state.filterCategory !== 'Todos' && g.category !== state.filterCategory) return false;
    if (state.filterOnlyAvailable && g.status !== 'available') return false;
    if (q) {
      const hay = `${g.name} ${g.description} ${g.category} ${g.suggested_brand}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Ordenar: disponibles primero, luego alta prioridad, luego sort_order
  filtered.sort((a, b) => {
    if (a.status !== b.status) return a.status === 'available' ? -1 : 1;
    if (a.priority !== b.priority) return a.priority === 'alta' ? -1 : 1;
    return (a.sort_order || 0) - (b.sort_order || 0);
  });

  const grid = $('#gifts-grid');
  if (!filtered.length) {
    grid.innerHTML = `
      <div class="empty-state" style="grid-column: 1 / -1;">
        <p style="margin: 0 0 6px; font-weight: 600; color: var(--ink-700);">No encontramos regalos con ese filtro</p>
        <p style="margin: 0; font-size: 13.5px;">Prueba limpiando el buscador o seleccionando otra categoría.</p>
      </div>
    `;
    return;
  }

  grid.innerHTML = filtered
    .map((gift) => {
      const isReserved = gift.status === 'reserved';
      const pulseClass = state.recentlyUpdatedIds.has(gift.id) ? 'just-updated' : '';
      return `
        <article class="gift-card ${isReserved ? 'is-reserved' : ''} ${pulseClass}" data-gift-id="${gift.id}">
          <div class="gift-card-top">
            <span class="gift-category">${escapeHtml(gift.category)}</span>
            <span class="status-tag ${isReserved ? 'reserved' : 'available'}">
              ${isReserved ? 'No disponible' : 'Disponible'}
            </span>
          </div>

          <div>
            <h3 class="gift-title">${escapeHtml(gift.name)}</h3>
            ${
              gift.priority === 'alta' && !isReserved
                ? `<span class="gift-priority-note">★ Muy útil para sus primeros meses</span>`
                : ''
            }
          </div>

          <p class="gift-desc">${escapeHtml(gift.description || 'Regalo elegido con cariño para Vicente Ignacio.')}</p>

          ${
            gift.suggested_brand || gift.price_range || gift.reference_url
              ? `
            <div class="gift-meta">
              ${gift.suggested_brand ? `<div><strong>Sugerencia:</strong> ${escapeHtml(gift.suggested_brand)}</div>` : ''}
              ${gift.price_range ? `<div><strong>Referencia:</strong> ${escapeHtml(gift.price_range)}</div>` : ''}
              ${
                gift.reference_url && !isReserved
                  ? `<div><a href="${escapeHtml(gift.reference_url)}" target="_blank" rel="noopener noreferrer">Ver ejemplo en tienda ↗</a></div>`
                  : ''
              }
            </div>
          `
              : ''
          }

          <div class="gift-footer">
            ${
              isReserved
                ? `<div class="gift-reserved-stamp">Ya fue elegido por un invitado</div>`
                : `<button type="button" class="btn btn-primary" data-reserve-gift="${gift.id}">Elegir este regalo</button>`
            }
          </div>
        </article>
      `;
    })
    .join('');
}

function openReserveModal(giftId) {
  const gift = state.gifts.find((g) => g.id === Number(giftId));
  if (!gift || gift.status !== 'available') return;

  $('#reserve-gift-id').value = String(gift.id);
  $('#reserve-gift-category').textContent = gift.category;
  $('#reserve-gift-name').textContent = gift.name;
  $('#reserve-gift-desc').textContent = gift.description || '';

  $('#reserve-form').reset();
  $('#reserve-rut-status').textContent = '';
  $('#reserve-rut-status').className = 'rut-status';
  $('#reserve-error').classList.add('hidden');
  $('#reserve-submit-btn').disabled = false;
  $('#reserve-form-step').classList.remove('hidden');
  $('#reserve-success-step').classList.add('hidden');

  // Pre-rellenar RUT o nombre si ya lo ingresó antes en esta sesión
  const savedRut = sessionStorage.getItem('vicente_guest_rut');
  const savedName = sessionStorage.getItem('vicente_guest_name');
  if (savedRut) {
    $('#reserve-rut').value = savedRut;
    $('#reserve-rut').dispatchEvent(new Event('input'));
  }
  if (savedName) {
    $('#reserve-name').value = savedName;
  }

  openModal('reserve-modal');
  setTimeout(() => $('#reserve-rut').focus(), 60);
}

async function handleReserveSubmit(ev) {
  ev.preventDefault();
  const giftId = Number($('#reserve-gift-id').value);
  const rutVal = $('#reserve-rut').value;
  const guestName = $('#reserve-name').value.trim();
  const phone = $('#reserve-phone').value.trim();
  const message = $('#reserve-message').value.trim();
  const errEl = $('#reserve-error');
  const submitBtn = $('#reserve-submit-btn');

  errEl.classList.add('hidden');
  const rutCheck = validateRut(rutVal);
  if (!rutCheck.valid) {
    errEl.textContent = rutCheck.message;
    errEl.classList.remove('hidden');
    $('#reserve-rut').focus();
    return;
  }
  if (guestName.length < 2) {
    errEl.textContent = 'Por favor escribe tu nombre completo.';
    errEl.classList.remove('hidden');
    $('#reserve-name').focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Reservando...';

  try {
    const res = await apiFetch(`/api/gifts/${giftId}/reserve`, {
      method: 'POST',
      body: JSON.stringify({ rut: rutCheck.formatted, guestName, phone, message })
    });

    sessionStorage.setItem('vicente_guest_rut', res.rutFormatted);
    sessionStorage.setItem('vicente_guest_name', res.guestName);

    // Actualizar estado local inmediatamente (además llegará por SSE)
    const idx = state.gifts.findIndex((g) => g.id === res.gift.id);
    if (idx !== -1) state.gifts[idx] = res.gift;
    if (res.stats) state.stats = res.stats;
    renderGuestRegistry();

    // Mostrar comprobante de éxito
    $('#receipt-gift-name').textContent = res.gift.name;
    $('#receipt-rut').textContent = res.rutFormatted;
    $('#receipt-guest-name').textContent = res.guestName;

    const waBtn = $('#receipt-whatsapp-btn');
    const adminWa = (state.settings.admin_whatsapp || '').replace(/\D/g, '');
    if (adminWa) {
      const waText = encodeURIComponent(
        `¡Hola! Soy ${res.guestName} (RUT ${res.rutFormatted}). Acabo de reservar “${res.gift.name}” en la lista del Baby Shower de ${
          state.settings.baby_short_name || 'Vicente Ignacio'
        }.`
      );
      waBtn.href = `https://wa.me/${adminWa}?text=${waText}`;
      waBtn.classList.remove('hidden');
    } else {
      waBtn.classList.add('hidden');
    }

    $('#reserve-form-step').classList.add('hidden');
    $('#reserve-success-step').classList.remove('hidden');
    playSoftChime();
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove('hidden');
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Confirmar y reservar regalo';
  }
}

async function handleLookupSubmit(ev) {
  ev.preventDefault();
  const rutVal = $('#lookup-rut').value;
  const check = validateRut(rutVal);
  const resultsEl = $('#lookup-results');

  if (!check.valid) {
    resultsEl.innerHTML = `<div class="alert-box alert-error">${escapeHtml(check.message)}</div>`;
    resultsEl.classList.remove('hidden');
    return;
  }

  resultsEl.innerHTML = `<p style="color: var(--ink-500); font-size: 14px;">Buscando tu reserva...</p>`;
  resultsEl.classList.remove('hidden');

  try {
    const data = await apiFetch('/api/my-reservation', {
      method: 'POST',
      body: JSON.stringify({ rut: check.formatted })
    });

    const giftsHtml = data.gifts.length
      ? data.gifts
          .map(
            (g) => `
          <div class="gift-preview-box" style="margin-bottom: 12px;">
            <div class="gift-category">${escapeHtml(g.category)}</div>
            <h4>${escapeHtml(g.name)}</h4>
            <p>${escapeHtml(g.description || '')}</p>
            <p style="margin-top: 6px; font-size: 12.5px;">
              Reservado a nombre de <strong>${escapeHtml(g.reserved_by_name)}</strong> (${formatDateTimeShort(g.reserved_at)})
            </p>
            ${
              g.reference_url
                ? `<p style="margin-top: 6px;"><a href="${escapeHtml(g.reference_url)}" target="_blank" rel="noopener noreferrer">Ver tienda de referencia ↗</a></p>`
                : ''
            }
          </div>
        `
          )
          .join('')
      : `<div class="alert-box alert-info" style="margin-bottom: 12px;">Aún no tienes regalos reservados con el RUT <strong>${escapeHtml(
          data.rutFormatted
        )}</strong>.</div>`;

    const rsvpHtml = data.rsvp
      ? `<div class="alert-box alert-success">
          <strong>Confirmación de asistencia:</strong> ${
            data.rsvp.attending === 'yes'
              ? `Asistes (${1 + Number(data.rsvp.companions || 0)} ${
                  1 + Number(data.rsvp.companions || 0) === 1 ? 'persona' : 'personas'
                })`
              : 'Indicaste que no podrás asistir'
          }.
        </div>`
      : '';

    resultsEl.innerHTML = giftsHtml + rsvpHtml;
  } catch (err) {
    resultsEl.innerHTML = `<div class="alert-box alert-error">${escapeHtml(err.message)}</div>`;
  }
}

async function handleRsvpSubmit(ev) {
  ev.preventDefault();
  const rutVal = $('#rsvp-rut').value;
  const guestName = $('#rsvp-name').value.trim();
  const attending = document.querySelector('input[name="attending"]:checked')?.value || 'yes';
  const companions = Number($('#rsvp-companions').value || 0);
  const dietaryNotes = $('#rsvp-dietary').value.trim();
  const message = $('#rsvp-message').value.trim();
  const feedback = $('#rsvp-feedback');
  const submitBtn = $('#rsvp-submit-btn');

  feedback.classList.add('hidden');
  const rutCheck = validateRut(rutVal);
  if (!rutCheck.valid) {
    feedback.className = 'alert-box alert-error';
    feedback.textContent = rutCheck.message;
    $('#rsvp-rut').focus();
    return;
  }
  if (guestName.length < 2) {
    feedback.className = 'alert-box alert-error';
    feedback.textContent = 'Por favor ingresa tu nombre completo.';
    $('#rsvp-name').focus();
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = 'Guardando...';

  try {
    const res = await apiFetch('/api/rsvp', {
      method: 'POST',
      body: JSON.stringify({
        rut: rutCheck.formatted,
        guestName,
        attending,
        companions,
        dietaryNotes,
        message
      })
    });

    sessionStorage.setItem('vicente_guest_rut', res.rsvp.rutFormatted);
    sessionStorage.setItem('vicente_guest_name', res.rsvp.guest_name);

    feedback.className = 'alert-box alert-success';
    feedback.textContent =
      res.rsvp.attending === 'yes'
        ? `¡Confirmación guardada para ${res.rsvp.guest_name}! Qué alegría contar contigo en el Baby Shower de Vicente Ignacio.`
        : `Gracias por avisarnos, ${res.rsvp.guest_name}. ¡Llevaremos tu cariño a Vicente Ignacio!`;
    playSoftChime();
  } catch (err) {
    feedback.className = 'alert-box alert-error';
    feedback.textContent = err.message;
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = 'Guardar confirmación';
  }
}

async function handleShareInvitation() {
  const url = `${window.location.origin}/`;
  const baby = state.settings.baby_name || 'Vicente Ignacio Olave Alzamora';
  const text = `¡Te invito al Baby Shower de ${baby}! Abre tu invitación interactiva, confirma tu asistencia y revisa la lista de regalos en tiempo real:`;

  if (navigator.share) {
    try {
      await navigator.share({ title: `Baby Shower · ${baby}`, text, url });
      return;
    } catch {
      // Cancelado por usuario o no disponible
    }
  }
  try {
    await navigator.clipboard.writeText(`${text}\n${url}`);
    showToast({ title: 'Enlace copiado', body: 'Listo para pegar en WhatsApp.', tone: 'success' });
  } catch {
    showToast({ title: 'Enlace de invitación', body: url, tone: 'info' });
  }
}

/* ============================================================================
 * ADMIN PANEL
 * ========================================================================== */
async function initAdminMode() {
  try {
    const me = await apiFetch('/api/admin/me');
    state.adminAuthenticated = Boolean(me.authenticated);
  } catch {
    state.adminAuthenticated = false;
  }

  $('#admin-login-section').classList.toggle('hidden', state.adminAuthenticated);
  $('#admin-dashboard-section').classList.toggle('hidden', !state.adminAuthenticated);

  if (state.adminAuthenticated) {
    await loadAdminState();
    connectAdminRealtime();
  } else {
    setTimeout(() => $('#admin-password-input')?.focus(), 50);
  }
}

async function loadAdminState() {
  const data = await apiFetch('/api/admin/state');
  state.settings = data.settings || {};
  state.adminGifts = data.gifts || [];
  state.stats = data.stats || { total: 0, available: 0, reserved: 0 };
  state.adminRsvps = data.rsvps || [];
  state.adminNotifications = data.notifications || [];
  state.adminUnread = Number(data.unreadCount || 0);
  state.adminGuestsOnline = Number(data.guestsOnline || 0);
  state.envNotificationStatus = data.envNotificationStatus || {};

  applySettingsToDom(state.settings);
  populateAdminSettingsForm();
  renderAdminAll();
}

function connectAdminRealtime() {
  if (stopAdminSse) stopAdminSse();
  stopAdminSse = subscribeSse('/api/admin/events', {
    connected: ({ guestsOnline }) => {
      if (typeof guestsOnline === 'number') {
        state.adminGuestsOnline = guestsOnline;
        $('#admin-guests-online').textContent = String(guestsOnline);
      }
    },
    presence: ({ guestsOnline }) => {
      if (typeof guestsOnline === 'number') {
        state.adminGuestsOnline = guestsOnline;
        $('#admin-guests-online').textContent = String(guestsOnline);
      }
    },
    gift_reserved: ({ gift, stats, notification }) => {
      if (gift) {
        const idx = state.adminGifts.findIndex((g) => g.id === gift.id);
        if (idx !== -1) state.adminGifts[idx] = gift;
        else state.adminGifts.push(gift);
      }
      if (stats) state.stats = stats;
      if (notification) pushLiveAdminNotification(notification);
      renderAdminAll();
    },
    rsvp_received: ({ rsvp, notification }) => {
      if (rsvp) {
        const idx = state.adminRsvps.findIndex((r) => r.id === rsvp.id);
        if (idx !== -1) state.adminRsvps[idx] = rsvp;
        else state.adminRsvps.unshift(rsvp);
      }
      if (notification) pushLiveAdminNotification(notification);
      renderAdminAll();
    },
    gifts_changed: ({ gifts, stats }) => {
      if (Array.isArray(gifts)) state.adminGifts = gifts;
      if (stats) state.stats = stats;
      renderAdminAll();
    },
    settings_updated: ({ settings }) => {
      if (settings) {
        state.settings = settings;
        applySettingsToDom(settings);
        populateAdminSettingsForm();
      }
    },
    new_notification: ({ notification }) => {
      if (notification) pushLiveAdminNotification(notification);
      renderAdminAll();
    }
  });
}

function pushLiveAdminNotification(notification) {
  if (state.adminNotifications.some((n) => n.id === notification.id)) return;
  state.adminNotifications.unshift(notification);
  if (!notification.is_read) state.adminUnread += 1;

  if (state.adminSoundEnabled) playSoftChime();

  showToast({
    title: notification.title,
    body: notification.body,
    tone: 'gold',
    duration: 7500
  });

  if (state.adminBrowserNotifEnabled && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(notification.title, { body: notification.body });
    } catch {}
  }
}

function renderAdminAll() {
  // KPIs
  const { total, available, reserved } = state.stats;
  $('#kpi-reserved').textContent = String(reserved);
  $('#kpi-reserved-sub').textContent = `de ${total} regalos totales`;
  $('#kpi-available').textContent = String(available);

  const attendingRsvps = state.adminRsvps.filter((r) => r.attending === 'yes');
  const totalPeople = attendingRsvps.reduce((acc, r) => acc + 1 + Number(r.companions || 0), 0);
  $('#kpi-people').textContent = String(totalPeople);
  $('#kpi-people-sub').textContent = `${attendingRsvps.length} confirmaciones · ${
    state.adminRsvps.length - attendingRsvps.length
  } no asisten`;

  $('#kpi-unread').textContent = String(state.adminUnread);
  $('#admin-guests-online').textContent = String(state.adminGuestsOnline);

  const badges = [$('#admin-unread-badge'), $('#tab-unread-pill')];
  badges.forEach((b) => {
    b.textContent = String(state.adminUnread);
    b.classList.toggle('hidden', state.adminUnread === 0);
  });

  renderAdminNotifications();
  renderAdminGiftsTable();
  renderAdminRsvpsTable();
  renderAdminSharePreview();
}

function renderAdminNotifications() {
  const list = $('#admin-notifications-list');
  if (!state.adminNotifications.length) {
    list.innerHTML = `<div class="empty-state">Aún no hay notificaciones. Cuando un invitado reserve un regalo o confirme asistencia, aparecerá aquí al instante.</div>`;
    return;
  }

  list.innerHTML = state.adminNotifications
    .map(
      (n) => `
      <div class="notif-item ${n.is_read ? '' : 'unread'}" data-notif-id="${n.id}">
        <div>
          <p class="notif-title">${escapeHtml(n.title)}</p>
          <p class="notif-body">${escapeHtml(n.body)}</p>
        </div>
        <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
          <span class="notif-time">${formatDateTimeShort(n.created_at)}</span>
          ${
            !n.is_read
              ? `<button type="button" class="btn btn-ghost btn-sm" data-mark-read="${n.id}">Marcar leída</button>`
              : ''
          }
        </div>
      </div>
    `
    )
    .join('');
}

function renderAdminGiftsTable() {
  const tbody = $('#admin-gifts-tbody');
  const filtered = state.adminGifts.filter((g) => {
    if (state.adminGiftFilter === 'all') return true;
    return g.status === state.adminGiftFilter;
  });

  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="5" style="text-align:center; padding: 28px; color: var(--ink-500);">No hay regalos en esta vista.</td></tr>`;
    return;
  }

  tbody.innerHTML = filtered
    .map((g) => {
      const isReserved = g.status === 'reserved';
      return `
        <tr>
          <td>
            <strong>${escapeHtml(g.name)}</strong>
            <div style="font-size: 12px; color: var(--ink-500); margin-top: 2px;">
              ${escapeHtml(g.category)}${g.price_range ? ` · ${escapeHtml(g.price_range)}` : ''}
              ${g.priority === 'alta' ? ' · ★ Prioritario' : ''}
            </div>
          </td>
          <td>
            <span class="status-tag ${isReserved ? 'reserved' : 'available'}">
              ${isReserved ? 'Reservado' : 'Disponible'}
            </span>
          </td>
          <td>
            ${
              isReserved
                ? `<span class="rut-mono">${escapeHtml(g.reserved_by_rut_formatted || g.reserved_by_rut || '—')}</span>`
                : '<span style="color: var(--ink-400);">—</span>'
            }
          </td>
          <td>
            ${
              isReserved
                ? `
                  <div><strong>${escapeHtml(g.reserved_by_name || '')}</strong></div>
                  ${g.reserved_by_phone ? `<div style="font-size: 12.5px; color: var(--ink-500);">${escapeHtml(g.reserved_by_phone)}</div>` : ''}
                  ${g.reserved_message ? `<div style="font-size: 12.5px; font-style: italic; color: var(--ink-700); margin-top: 3px;">“${escapeHtml(g.reserved_message)}”</div>` : ''}
                  <div style="font-size: 11.5px; color: var(--ink-400); margin-top: 2px;">${formatDateTimeShort(g.reserved_at)}</div>
                `
                : '<span style="color: var(--ink-400);">Sin asignar</span>'
            }
          </td>
          <td>
            <div class="row-actions">
              <button type="button" class="btn btn-ghost btn-sm" data-edit-gift="${g.id}">Editar</button>
              ${
                isReserved
                  ? `<button type="button" class="btn btn-secondary btn-sm" data-release-gift="${g.id}">Liberar</button>`
                  : ''
              }
              <button type="button" class="btn btn-danger btn-sm" data-delete-gift="${g.id}">Eliminar</button>
            </div>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderAdminRsvpsTable() {
  const tbody = $('#admin-rsvps-tbody');
  if (!state.adminRsvps.length) {
    tbody.innerHTML = `<tr><td colspan="6" style="text-align:center; padding: 28px; color: var(--ink-500);">Todavía no hay confirmaciones registradas.</td></tr>`;
    return;
  }

  tbody.innerHTML = state.adminRsvps
    .map((r) => {
      const yes = r.attending === 'yes';
      const totalPeople = yes ? 1 + Number(r.companions || 0) : 0;
      return `
        <tr>
          <td><span class="rut-mono">${escapeHtml(r.rut_formatted || r.rut)}</span></td>
          <td>
            <strong>${escapeHtml(r.guest_name)}</strong>
            <div style="font-size: 11.5px; color: var(--ink-400);">${formatDateTimeShort(r.updated_at || r.created_at)}</div>
          </td>
          <td>
            <span class="status-tag ${yes ? 'available' : 'reserved'}">
              ${yes ? 'Sí asiste' : 'No asiste'}
            </span>
          </td>
          <td>${yes ? `${totalPeople} ${totalPeople === 1 ? 'persona' : 'personas'}` : '0'}</td>
          <td>
            ${r.dietary_notes ? `<div style="font-size: 12.5px;"><strong>Nota:</strong> ${escapeHtml(r.dietary_notes)}</div>` : ''}
            ${r.message ? `<div style="font-size: 12.5px; font-style: italic;">“${escapeHtml(r.message)}”</div>` : ''}
          </td>
          <td>
            <button type="button" class="btn btn-danger btn-sm" data-delete-rsvp="${r.id}">Borrar</button>
          </td>
        </tr>
      `;
    })
    .join('');
}

function renderAdminSharePreview() {
  const s = state.settings;
  const inviteUrl = `${window.location.origin}/`;
  const text = `✨ ¡Te invitamos al Baby Shower de ${s.baby_name || 'Vicente Ignacio Olave Alzamora'}! 🧸☁️\n\n📅 ${formatDateSpanish(
    s.event_date
  )} · ${s.event_time || '16:00'} hrs\n📍 ${s.event_location_name || ''}${
    s.event_address ? ` — ${s.event_address}` : ''
  }\n\nAbre tu invitación interactiva, confirma tu asistencia y elige un regalo disponible en tiempo real aquí:\n${inviteUrl}`;
  const preview = $('#admin-share-preview');
  if (preview) preview.textContent = text;
}

function populateAdminSettingsForm() {
  const s = state.settings;
  const form = $('#admin-settings-form');
  if (!form) return;
  for (const [key, val] of Object.entries(s)) {
    const field = form.elements.namedItem(key);
    if (field) field.value = val;
  }

  const hint = $('#env-notify-hint');
  if (hint) {
    const resendOk = state.envNotificationStatus.resendConfigured;
    const tgOk = state.envNotificationStatus.telegramConfigured;
    hint.textContent = resendOk
      ? 'Resend API activo en el servidor ✓'
      : tgOk
      ? 'Telegram activo · Para correo agrega RESEND_API_KEY en el servidor.'
      : 'Configura RESEND_API_KEY en tu servidor (Render/Railway) para enviar correos automáticos.';
  }
}

function switchAdminTab(tabName) {
  state.adminActiveTab = tabName;
  $$('.admin-tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tabName));
  ['notifications', 'gifts', 'rsvps', 'settings'].forEach((t) => {
    $(`#admin-tab-${t}`).classList.toggle('hidden', t !== tabName);
  });
}

function openAdminGiftModal(gift = null) {
  $('#ag-error').classList.add('hidden');
  $('#admin-gift-form').reset();
  if (gift) {
    $('#admin-gift-modal-title').textContent = 'Editar regalo';
    $('#ag-id').value = String(gift.id);
    $('#ag-name').value = gift.name || '';
    $('#ag-category').value = gift.category || 'Otros';
    $('#ag-priority').value = gift.priority || 'normal';
    $('#ag-desc').value = gift.description || '';
    $('#ag-brand').value = gift.suggested_brand || '';
    $('#ag-price').value = gift.price_range || '';
    $('#ag-url').value = gift.reference_url || '';
  } else {
    $('#admin-gift-modal-title').textContent = 'Agregar nuevo regalo';
    $('#ag-id').value = '';
  }
  openModal('admin-gift-modal');
  setTimeout(() => $('#ag-name').focus(), 50);
}

/* ============================================================================
 * EVENT LISTENERS
 * ========================================================================== */
function bindEvents() {
  // Formateo RUT en vivo en los 3 campos
  attachLiveRutFormatter($('#reserve-rut'), $('#reserve-rut-status'));
  attachLiveRutFormatter($('#rsvp-rut'), $('#rsvp-rut-status'));
  attachLiveRutFormatter($('#lookup-rut'), $('#lookup-rut-status'));

  // Sobre interactivo
  $('#open-envelope-btn').addEventListener('click', () => triggerEnvelopeOpen());
  $('#skip-to-gifts-btn').addEventListener('click', () => triggerEnvelopeOpen('#regalos'));

  // Osito saludando, globos celestes y melodía de cuna
  $('#interactive-bear-btn')?.addEventListener('click', triggerBearGreeting);
  $('#wave-bear-btn')?.addEventListener('click', triggerBearGreeting);
  $('#release-balloons-btn')?.addEventListener('click', () => {
    launchBalloonBurst(7);
    playSoftChime();
  });

  const handleMusicToggle = () => {
    toggleLullaby((playing) => {
      const navBtn = $('#nav-lullaby-btn');
      const cardBtn = $('#card-lullaby-btn');
      if (navBtn) navBtn.textContent = playing ? '🔇 Pausar' : '🎵 Música';
      if (cardBtn) cardBtn.textContent = playing ? '🔇 Pausar melodía' : '🎵 Melodía de cuna';
    });
  };
  $('#nav-lullaby-btn')?.addEventListener('click', handleMusicToggle);
  $('#card-lullaby-btn')?.addEventListener('click', handleMusicToggle);

  setInterval(() => {
    if (state.mode === 'guest' && $('#envelope-overlay')?.classList.contains('hidden')) {
      if (Math.random() < 0.72) spawnBalloon();
    }
  }, 3600);

  // Navegación SPA entre Guest y Admin
  const adminNavLinks = [$('#nav-admin-link'), $('#footer-admin-link')];
  adminNavLinks.forEach((link) => {
    link?.addEventListener('click', (ev) => {
      ev.preventDefault();
      navigateTo('/admin');
    });
  });

  [$('#brand-home-link'), $('#nav-back-guest')].forEach((link) => {
    link?.addEventListener('click', (ev) => {
      ev.preventDefault();
      navigateTo('/');
    });
  });

  window.addEventListener('popstate', () => syncRoute());

  // Cerrar modales
  document.addEventListener('click', (ev) => {
    const closeBtn = ev.target.closest('[data-close-modal]');
    if (closeBtn) {
      closeModal(closeBtn.getAttribute('data-close-modal'));
      return;
    }
    if (ev.target.classList.contains('modal-backdrop')) {
      closeModal(ev.target.id);
    }
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      $$('.modal-backdrop:not(.hidden)').forEach((m) => closeModal(m.id));
    }
  });

  // Compartir invitación
  $('#btn-share-invite').addEventListener('click', handleShareInvitation);

  // RSVP radio toggle
  $$('input[name="attending"]').forEach((radio) => {
    radio.addEventListener('change', () => {
      const val = document.querySelector('input[name="attending"]:checked')?.value;
      $('#rsvp-attending-extra').classList.toggle('hidden', val === 'no');
    });
  });
  $('#rsvp-form').addEventListener('submit', handleRsvpSubmit);

  // Filtros de lista de regalos
  $('#gift-search-input').addEventListener('input', (ev) => {
    state.filterSearch = ev.target.value;
    renderGuestRegistry();
  });

  $('#only-available-checkbox').addEventListener('change', (ev) => {
    state.filterOnlyAvailable = ev.target.checked;
    renderGuestRegistry();
  });

  $('#category-pills').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-category]');
    if (!btn) return;
    state.filterCategory = btn.getAttribute('data-category');
    renderGuestRegistry();
  });

  // Botón "Elegir este regalo"
  $('#gifts-grid').addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-reserve-gift]');
    if (!btn) return;
    openReserveModal(btn.getAttribute('data-reserve-gift'));
  });

  $('#reserve-form').addEventListener('submit', handleReserveSubmit);

  // Consultar mi reserva
  [$('#nav-my-reservation'), $('#banner-my-reservation-btn')].forEach((btn) => {
    btn?.addEventListener('click', () => {
      $('#lookup-results').classList.add('hidden');
      const savedRut = sessionStorage.getItem('vicente_guest_rut');
      if (savedRut) {
        $('#lookup-rut').value = savedRut;
        $('#lookup-rut').dispatchEvent(new Event('input'));
      }
      openModal('lookup-modal');
      setTimeout(() => $('#lookup-rut').focus(), 60);
    });
  });
  $('#lookup-form').addEventListener('submit', handleLookupSubmit);

  // --- ADMIN EVENTS ---
  $('#admin-login-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const errEl = $('#admin-login-error');
    const btn = $('#admin-login-submit');
    errEl.classList.add('hidden');
    btn.disabled = true;
    btn.textContent = 'Verificando...';
    try {
      await apiFetch('/api/admin/login', {
        method: 'POST',
        body: JSON.stringify({ password: $('#admin-password-input').value })
      });
      $('#admin-password-input').value = '';
      await initAdminMode();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Ingresar al Panel';
    }
  });

  $('#admin-logout-btn').addEventListener('click', async () => {
    await apiFetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
    if (stopAdminSse) {
      stopAdminSse();
      stopAdminSse = null;
    }
    state.adminAuthenticated = false;
    initAdminMode();
  });

  $$('.admin-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchAdminTab(btn.dataset.tab));
  });

  $('#admin-bell-btn').addEventListener('click', () => switchAdminTab('notifications'));

  $('#admin-sound-toggle').addEventListener('click', () => {
    state.adminSoundEnabled = !state.adminSoundEnabled;
    $('#admin-sound-toggle').textContent = `Sonido: ${state.adminSoundEnabled ? 'Activo' : 'Silenciado'}`;
    if (state.adminSoundEnabled) playSoftChime();
  });

  $('#admin-browser-notif-btn').addEventListener('click', async () => {
    if (!('Notification' in window)) {
      showToast({ title: 'No soportado', body: 'Tu navegador no soporta alertas de escritorio.', tone: 'error' });
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      state.adminBrowserNotifEnabled = true;
      $('#admin-browser-notif-btn').textContent = 'Alertas navegador: Activas';
      showToast({ title: 'Alertas activadas', body: 'Te avisaremos aquí incluso en otra pestaña.', tone: 'success' });
    } else {
      showToast({ title: 'Permiso denegado', body: 'Puedes activarlo en la configuración del navegador.', tone: 'error' });
    }
  });

  $('#admin-read-all-btn').addEventListener('click', async () => {
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' });
    state.adminNotifications.forEach((n) => (n.is_read = 1));
    state.adminUnread = 0;
    renderAdminAll();
  });

  $('#admin-test-notif-btn').addEventListener('click', async () => {
    const res = await apiFetch('/api/admin/notifications/test', { method: 'POST' });
    const ext = (res.externalResults || [])
      .map((r) => `${r.channel}: ${r.ok ? 'OK' : 'Error'}`)
      .join(', ');
    showToast({
      title: 'Prueba enviada',
      body: ext ? `Canales externos: ${ext}` : 'Recibida en el panel en tiempo real.',
      tone: 'success'
    });
  });

  $('#admin-notifications-list').addEventListener('click', async (ev) => {
    const btn = ev.target.closest('[data-mark-read]');
    if (!btn) return;
    const id = Number(btn.getAttribute('data-mark-read'));
    await apiFetch(`/api/admin/notifications/${id}/read`, { method: 'POST' });
    const item = state.adminNotifications.find((n) => n.id === id);
    if (item && !item.is_read) {
      item.is_read = 1;
      state.adminUnread = Math.max(0, state.adminUnread - 1);
      renderAdminAll();
    }
  });

  // Admin regalos
  $('#admin-gift-filter').addEventListener('change', (ev) => {
    state.adminGiftFilter = ev.target.value;
    renderAdminGiftsTable();
  });

  $('#admin-add-gift-btn').addEventListener('click', () => openAdminGiftModal(null));

  $('#admin-gifts-tbody').addEventListener('click', async (ev) => {
    const editBtn = ev.target.closest('[data-edit-gift]');
    if (editBtn) {
      const id = Number(editBtn.getAttribute('data-edit-gift'));
      const gift = state.adminGifts.find((g) => g.id === id);
      if (gift) openAdminGiftModal(gift);
      return;
    }

    const releaseBtn = ev.target.closest('[data-release-gift]');
    if (releaseBtn) {
      const id = Number(releaseBtn.getAttribute('data-release-gift'));
      const gift = state.adminGifts.find((g) => g.id === id);
      if (!gift) return;
      if (!confirm(`¿Liberar “${gift.name}” para que vuelva a estar disponible para todos los invitados?`)) return;
      await apiFetch(`/api/admin/gifts/${id}/release`, { method: 'POST' });
      showToast({ title: 'Regalo liberado', body: `“${gift.name}” ahora está disponible en tiempo real.`, tone: 'success' });
      await loadAdminState();
      return;
    }

    const delBtn = ev.target.closest('[data-delete-gift]');
    if (delBtn) {
      const id = Number(delBtn.getAttribute('data-delete-gift'));
      const gift = state.adminGifts.find((g) => g.id === id);
      if (!gift) return;
      if (!confirm(`¿Eliminar permanentemente “${gift.name}” de la lista?`)) return;
      await apiFetch(`/api/admin/gifts/${id}`, { method: 'DELETE' });
      showToast({ title: 'Regalo eliminado', body: gift.name, tone: 'info' });
      await loadAdminState();
    }
  });

  $('#admin-gift-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const id = $('#ag-id').value;
    const errEl = $('#ag-error');
    errEl.classList.add('hidden');

    const payload = {
      name: $('#ag-name').value.trim(),
      category: $('#ag-category').value,
      priority: $('#ag-priority').value,
      description: $('#ag-desc').value.trim(),
      suggested_brand: $('#ag-brand').value.trim(),
      price_range: $('#ag-price').value.trim(),
      reference_url: $('#ag-url').value.trim()
    };

    if (payload.name.length < 2) {
      errEl.textContent = 'Ingresa un nombre válido para el regalo.';
      errEl.classList.remove('hidden');
      return;
    }

    try {
      if (id) {
        await apiFetch(`/api/admin/gifts/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast({ title: 'Regalo actualizado', body: payload.name, tone: 'success' });
      } else {
        await apiFetch('/api/admin/gifts', { method: 'POST', body: JSON.stringify(payload) });
        showToast({ title: 'Regalo agregado', body: payload.name, tone: 'success' });
      }
      closeModal('admin-gift-modal');
      await loadAdminState();
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove('hidden');
    }
  });

  // Admin RSVPs
  $('#admin-rsvps-tbody').addEventListener('click', async (ev) => {
    const delBtn = ev.target.closest('[data-delete-rsvp]');
    if (!delBtn) return;
    const id = Number(delBtn.getAttribute('data-delete-rsvp'));
    if (!confirm('¿Eliminar este registro de confirmación?')) return;
    await apiFetch(`/api/admin/rsvps/${id}`, { method: 'DELETE' });
    state.adminRsvps = state.adminRsvps.filter((r) => r.id !== id);
    renderAdminAll();
  });

  // Admin Settings
  $('#admin-settings-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const formData = new FormData(ev.currentTarget);
    const payload = Object.fromEntries(formData.entries());
    const fb = $('#admin-settings-feedback');
    fb.classList.add('hidden');
    try {
      const res = await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      state.settings = res.settings;
      applySettingsToDom(res.settings);
      renderAdminSharePreview();
      fb.className = 'alert-box alert-success';
      fb.textContent = '¡Cambios guardados y actualizados en vivo en la invitación!';
    } catch (err) {
      fb.className = 'alert-box alert-error';
      fb.textContent = err.message;
    }
  });

  $('#admin-password-form').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const fb = $('#admin-password-feedback');
    fb.classList.add('hidden');
    try {
      await apiFetch('/api/admin/password', {
        method: 'PUT',
        body: JSON.stringify({
          currentPassword: $('#pwd-current').value,
          newPassword: $('#pwd-new').value
        })
      });
      $('#pwd-current').value = '';
      $('#pwd-new').value = '';
      fb.className = 'alert-box alert-success';
      fb.textContent = 'Contraseña de administrador actualizada correctamente.';
    } catch (err) {
      fb.className = 'alert-box alert-error';
      fb.textContent = err.message;
    }
  });

  $('#admin-copy-share-btn').addEventListener('click', async () => {
    const txt = $('#admin-share-preview').textContent;
    await navigator.clipboard.writeText(txt).catch(() => {});
    showToast({ title: 'Texto e invitación copiados', body: 'Pégalo directo en WhatsApp.', tone: 'success' });
  });

  $('#admin-copy-link-btn').addEventListener('click', async () => {
    const url = `${window.location.origin}/`;
    await navigator.clipboard.writeText(url).catch(() => {});
    showToast({ title: 'Enlace copiado', body: url, tone: 'success' });
  });
}

bindEvents();
syncRoute();

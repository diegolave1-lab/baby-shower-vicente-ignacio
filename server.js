import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  initDatabase,
  getAllSettings,
  getPublicSettings,
  updateSettings,
  getPublicGifts,
  getAdminGifts,
  getGiftStats,
  reserveGiftAtomic,
  lookupByRut,
  upsertRsvp,
  createGift,
  updateGift,
  releaseGift,
  deleteGift,
  getAllRsvps,
  deleteRsvp,
  getNotifications,
  createAdminNotification,
  markAllNotificationsRead,
  markNotificationRead,
  verifyAdminPassword,
  updateAdminPassword,
  createAdminSession,
  isValidAdminSession,
  deleteAdminSession
} from './src/db.js';
import { validateRut } from './src/rut.js';
import { realtime } from './src/realtime.js';
import { dispatchExternalNotification } from './src/notify.js';
import { buildCalendarIcs } from './src/ics.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');
const PORT = Number(process.env.PORT || 3000);
const SESSION_COOKIE = 'bs_vicente_admin';

initDatabase();

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon'
};

function sendJson(res, status, data, extraHeaders = {}) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(payload);
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const map = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    map[key] = val;
  }
  return map;
}

function getAdminToken(req) {
  const cookies = parseCookies(req);
  return cookies[SESSION_COOKIE] || null;
}

function requireAdmin(req, res) {
  const token = getAdminToken(req);
  if (!isValidAdminSession(token)) {
    sendJson(res, 401, { error: 'Sesión de administrador requerida.' });
    return false;
  }
  return true;
}

async function readJsonBody(req) {
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > 1024 * 1024) {
      throw Object.assign(new Error('Solicitud demasiado grande'), { statusCode: 413 });
    }
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    throw Object.assign(new Error('JSON inválido'), { statusCode: 400 });
  }
}

function escapeCsvCell(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function buildCsv(headers, rows) {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(','))
  ];
  return '\uFEFF' + lines.join('\r\n');
}

function serveStatic(req, res, pathname) {
  const safePath = pathname === '/' || pathname === '/admin' ? '/index.html' : pathname;
  const filePath = path.normalize(path.join(PUBLIC_DIR, safePath));
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }

  fs.stat(filePath, (err, stat) => {
    if (err || !stat.isFile()) {
      // Fallback SPA a index.html si no es ruta de API
      const fallback = path.join(PUBLIC_DIR, 'index.html');
      fs.readFile(fallback, (readErr, data) => {
        if (readErr) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(data);
      });
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] || 'application/octet-stream';
    const cacheControl =
      ext === '.jpg' || ext === '.png' || ext === '.webp' || ext === '.svg'
        ? 'public, max-age=86400'
        : 'no-cache';

    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': cacheControl
    });
    fs.createReadStream(filePath).pipe(res);
  });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;
    const method = req.method.toUpperCase();

    // --- SSE Streams ---
    if (method === 'GET' && pathname === '/api/events') {
      realtime.addPublicClient(res);
      return;
    }

    if (method === 'GET' && pathname === '/api/admin/events') {
      if (!requireAdmin(req, res)) return;
      realtime.addAdminClient(res);
      return;
    }

    // --- Public API ---
    if (method === 'GET' && pathname === '/api/public/state') {
      return sendJson(res, 200, {
        settings: getPublicSettings(),
        gifts: getPublicGifts(),
        stats: getGiftStats()
      });
    }

    if (method === 'GET' && pathname === '/api/calendar.ics') {
      const ics = buildCalendarIcs(getPublicSettings());
      res.writeHead(200, {
        'Content-Type': 'text/calendar; charset=utf-8',
        'Content-Disposition': 'attachment; filename="baby-shower-vicente-ignacio.ics"'
      });
      res.end(ics);
      return;
    }

    const reserveMatch = pathname.match(/^\/api\/gifts\/(\d+)\/reserve$/);
    if (method === 'POST' && reserveMatch) {
      const giftId = Number(reserveMatch[1]);
      const body = await readJsonBody(req);
      const guestName = String(body.guestName || '').trim();
      const phone = String(body.phone || '').trim().slice(0, 40);
      const message = String(body.message || '').trim().slice(0, 400);

      const rutCheck = validateRut(body.rut);
      if (!rutCheck.valid) {
        return sendJson(res, 400, { error: rutCheck.error });
      }
      if (guestName.length < 2) {
        return sendJson(res, 400, { error: 'Por favor ingresa tu nombre completo.' });
      }

      const result = reserveGiftAtomic({
        giftId,
        normalizedRut: rutCheck.normalized,
        formattedRut: rutCheck.formatted,
        guestName: guestName.slice(0, 100),
        phone,
        message
      });

      if (!result.ok) {
        return sendJson(res, result.status, { error: result.error, code: result.code });
      }

      // 1. Notificar en tiempo real a TODOS los invitados conectados
      realtime.broadcastPublic('gift_updated', {
        gift: result.giftPublic,
        stats: result.stats
      });

      // 2. Notificar en tiempo real al Panel de Administrador
      realtime.broadcastAdmin('gift_reserved', {
        gift: result.giftAdmin,
        stats: result.stats,
        notification: result.notification
      });

      // 3. Notificaciones externas opcionales (ntfy/Webhook/Email/Telegram) sin bloquear respuesta
      const fullSettings = getAllSettings();
      dispatchExternalNotification(fullSettings, {
        eventType: 'gift_reserved',
        title: result.notification.title,
        body: result.notification.body,
        metadata: {
          giftId: result.giftAdmin.id,
          giftName: result.giftAdmin.name,
          rut: rutCheck.formatted,
          guestName
        }
      }).catch(() => {});

      return sendJson(res, 200, {
        ok: true,
        gift: result.giftPublic,
        stats: result.stats,
        rutFormatted: rutCheck.formatted,
        guestName
      });
    }

    if (method === 'POST' && pathname === '/api/my-reservation') {
      const body = await readJsonBody(req);
      const rutCheck = validateRut(body.rut);
      if (!rutCheck.valid) {
        return sendJson(res, 400, { error: rutCheck.error });
      }
      const data = lookupByRut(rutCheck.normalized);
      return sendJson(res, 200, {
        rutFormatted: rutCheck.formatted,
        ...data
      });
    }

    if (method === 'POST' && pathname === '/api/rsvp') {
      const body = await readJsonBody(req);
      const rutCheck = validateRut(body.rut);
      if (!rutCheck.valid) {
        return sendJson(res, 400, { error: rutCheck.error });
      }
      const guestName = String(body.guestName || '').trim();
      if (guestName.length < 2) {
        return sendJson(res, 400, { error: 'Por favor ingresa tu nombre completo.' });
      }
      const attending = body.attending === 'no' ? 'no' : 'yes';
      const companions = attending === 'yes' ? Math.max(0, Math.min(8, Number(body.companions || 0))) : 0;
      const dietaryNotes = String(body.dietaryNotes || '').trim().slice(0, 200);
      const message = String(body.message || '').trim().slice(0, 400);

      const { rsvp, notification } = upsertRsvp({
        normalizedRut: rutCheck.normalized,
        formattedRut: rutCheck.formatted,
        guestName: guestName.slice(0, 100),
        attending,
        companions,
        dietaryNotes,
        message
      });

      realtime.broadcastAdmin('rsvp_received', { rsvp, notification });

      const fullSettings = getAllSettings();
      dispatchExternalNotification(fullSettings, {
        eventType: 'rsvp_received',
        title: notification.title,
        body: notification.body,
        metadata: { rut: rutCheck.formatted, guestName, attending, companions }
      }).catch(() => {});

      return sendJson(res, 200, {
        ok: true,
        rsvp: {
          guest_name: rsvp.guest_name,
          attending: rsvp.attending,
          companions: rsvp.companions,
          rutFormatted: rutCheck.formatted
        }
      });
    }

    // --- Admin Auth ---
    if (method === 'GET' && pathname === '/api/admin/me') {
      const authenticated = isValidAdminSession(getAdminToken(req));
      return sendJson(res, 200, { authenticated });
    }

    if (method === 'POST' && pathname === '/api/admin/login') {
      const body = await readJsonBody(req);
      const password = String(body.password || '');
      if (!verifyAdminPassword(password)) {
        return sendJson(res, 401, { error: 'Contraseña incorrecta. Intenta nuevamente.' });
      }
      const { token } = createAdminSession();
      const secureFlag = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return sendJson(
        res,
        200,
        { ok: true },
        {
          'Set-Cookie': `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${
            7 * 24 * 60 * 60
          }${secureFlag}`
        }
      );
    }

    if (method === 'POST' && pathname === '/api/admin/logout') {
      deleteAdminSession(getAdminToken(req));
      return sendJson(
        res,
        200,
        { ok: true },
        { 'Set-Cookie': `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0` }
      );
    }

    // --- Protected Admin API ---
    if (pathname.startsWith('/api/admin/')) {
      if (!requireAdmin(req, res)) return;

      if (method === 'GET' && pathname === '/api/admin/state') {
        const notifications = getNotifications(100);
        const unreadCount = notifications.filter((n) => !n.is_read).length;
        return sendJson(res, 200, {
          settings: getAllSettings(),
          gifts: getAdminGifts(),
          stats: getGiftStats(),
          rsvps: getAllRsvps(),
          notifications,
          unreadCount,
          guestsOnline: realtime.getGuestsOnline(),
          envNotificationStatus: {
            resendConfigured: Boolean(process.env.RESEND_API_KEY),
            telegramConfigured: Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_CHAT_ID)
          }
        });
      }

      if (method === 'POST' && pathname === '/api/admin/gifts') {
        const body = await readJsonBody(req);
        const name = String(body.name || '').trim();
        if (name.length < 2) {
          return sendJson(res, 400, { error: 'El nombre del regalo es obligatorio.' });
        }
        const created = createGift({
          name: name.slice(0, 120),
          category: String(body.category || 'Otros').trim().slice(0, 60),
          description: String(body.description || '').trim().slice(0, 400),
          suggested_brand: String(body.suggested_brand || '').trim().slice(0, 120),
          price_range: String(body.price_range || '').trim().slice(0, 60),
          reference_url: String(body.reference_url || '').trim().slice(0, 300),
          priority: body.priority === 'alta' ? 'alta' : 'normal'
        });

        const stats = getGiftStats();
        realtime.broadcastPublic('gifts_changed', { gifts: getPublicGifts(), stats });
        realtime.broadcastAdmin('gifts_changed', { gifts: getAdminGifts(), stats });
        return sendJson(res, 201, { ok: true, gift: created.giftAdmin, stats });
      }

      const adminGiftMatch = pathname.match(/^\/api\/admin\/gifts\/(\d+)$/);
      if (adminGiftMatch) {
        const giftId = Number(adminGiftMatch[1]);

        if (method === 'PUT') {
          const body = await readJsonBody(req);
          const updated = updateGift(giftId, {
            name: body.name !== undefined ? String(body.name).trim().slice(0, 120) : undefined,
            category: body.category !== undefined ? String(body.category).trim().slice(0, 60) : undefined,
            description: body.description !== undefined ? String(body.description).trim().slice(0, 400) : undefined,
            suggested_brand:
              body.suggested_brand !== undefined ? String(body.suggested_brand).trim().slice(0, 120) : undefined,
            price_range: body.price_range !== undefined ? String(body.price_range).trim().slice(0, 60) : undefined,
            reference_url:
              body.reference_url !== undefined ? String(body.reference_url).trim().slice(0, 300) : undefined,
            priority: body.priority
          });
          if (!updated) return sendJson(res, 404, { error: 'Regalo no encontrado.' });
          const stats = getGiftStats();
          realtime.broadcastPublic('gifts_changed', { gifts: getPublicGifts(), stats });
          realtime.broadcastAdmin('gifts_changed', { gifts: getAdminGifts(), stats });
          return sendJson(res, 200, { ok: true, gift: updated.giftAdmin, stats });
        }

        if (method === 'DELETE') {
          const deleted = deleteGift(giftId);
          if (!deleted) return sendJson(res, 404, { error: 'Regalo no encontrado.' });
          const stats = getGiftStats();
          realtime.broadcastPublic('gifts_changed', { gifts: getPublicGifts(), stats });
          realtime.broadcastAdmin('gifts_changed', { gifts: getAdminGifts(), stats });
          return sendJson(res, 200, { ok: true, stats });
        }
      }

      const releaseMatch = pathname.match(/^\/api\/admin\/gifts\/(\d+)\/release$/);
      if (method === 'POST' && releaseMatch) {
        const giftId = Number(releaseMatch[1]);
        const released = releaseGift(giftId);
        if (!released) return sendJson(res, 404, { error: 'Regalo no encontrado.' });
        const stats = getGiftStats();
        realtime.broadcastPublic('gift_updated', { gift: released.giftPublic, stats });
        realtime.broadcastAdmin('gifts_changed', { gifts: getAdminGifts(), stats });
        return sendJson(res, 200, { ok: true, gift: released.giftAdmin, stats });
      }

      if (method === 'PUT' && pathname === '/api/admin/settings') {
        const body = await readJsonBody(req);
        const updated = updateSettings(body);
        realtime.broadcastPublic('settings_updated', { settings: getPublicSettings() });
        realtime.broadcastAdmin('settings_updated', { settings: updated });
        return sendJson(res, 200, { ok: true, settings: updated });
      }

      if (method === 'PUT' && pathname === '/api/admin/password') {
        const body = await readJsonBody(req);
        const currentPassword = String(body.currentPassword || '');
        const newPassword = String(body.newPassword || '').trim();
        if (!verifyAdminPassword(currentPassword)) {
          return sendJson(res, 400, { error: 'La contraseña actual no es correcta.' });
        }
        if (newPassword.length < 4) {
          return sendJson(res, 400, { error: 'La nueva contraseña debe tener al menos 4 caracteres.' });
        }
        updateAdminPassword(newPassword);
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'POST' && pathname === '/api/admin/notifications/read-all') {
        markAllNotificationsRead();
        return sendJson(res, 200, { ok: true });
      }

      const readOneMatch = pathname.match(/^\/api\/admin\/notifications\/(\d+)\/read$/);
      if (method === 'POST' && readOneMatch) {
        markNotificationRead(Number(readOneMatch[1]));
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'POST' && pathname === '/api/admin/notifications/test') {
        const settings = getAllSettings();
        const notif = createAdminNotification({
          type: 'test',
          title: 'Prueba de notificación en tiempo real',
          body: '¡Tu sistema de alertas para el Baby Shower de Vicente Ignacio funciona perfecto!'
        });
        realtime.broadcastAdmin('new_notification', { notification: notif });
        const externalResults = await dispatchExternalNotification(settings, {
          eventType: 'test',
          title: notif.title,
          body: notif.body
        });
        return sendJson(res, 200, { ok: true, notification: notif, externalResults });
      }

      const rsvpDelMatch = pathname.match(/^\/api\/admin\/rsvps\/(\d+)$/);
      if (method === 'DELETE' && rsvpDelMatch) {
        const deleted = deleteRsvp(Number(rsvpDelMatch[1]));
        if (!deleted) return sendJson(res, 404, { error: 'Registro RSVP no encontrado.' });
        return sendJson(res, 200, { ok: true });
      }

      if (method === 'GET' && pathname === '/api/admin/export/gifts.csv') {
        const gifts = getAdminGifts();
        const csv = buildCsv(
          [
            'ID',
            'Regalo',
            'Categoría',
            'Estado',
            'Prioridad',
            'RUT Invitado',
            'Nombre Invitado',
            'Contacto',
            'Dedicatoria',
            'Fecha Reserva',
            'Rango Precio'
          ],
          gifts.map((g) => [
            g.id,
            g.name,
            g.category,
            g.status === 'reserved' ? 'No disponible (Reservado)' : 'Disponible',
            g.priority === 'alta' ? 'Alta' : 'Normal',
            g.reserved_by_rut_formatted || '',
            g.reserved_by_name || '',
            g.reserved_by_phone || '',
            g.reserved_message || '',
            g.reserved_at || '',
            g.price_range || ''
          ])
        );
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="regalos-vicente-ignacio.csv"'
        });
        res.end(csv);
        return;
      }

      if (method === 'GET' && pathname === '/api/admin/export/rsvps.csv') {
        const rsvps = getAllRsvps();
        const csv = buildCsv(
          ['RUT', 'Nombre Invitado', 'Asiste', 'Acompañantes', 'Total Personas', 'Notas / Alergias', 'Mensaje', 'Fecha'],
          rsvps.map((r) => [
            r.rut_formatted,
            r.guest_name,
            r.attending === 'yes' ? 'Sí' : 'No',
            r.companions,
            r.attending === 'yes' ? 1 + Number(r.companions || 0) : 0,
            r.dietary_notes || '',
            r.message || '',
            r.updated_at || r.created_at
          ])
        );
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="confirmados-vicente-ignacio.csv"'
        });
        res.end(csv);
        return;
      }

      return sendJson(res, 404, { error: 'Ruta de administrador no encontrada.' });
    }

    // --- Static Files ---
    serveStatic(req, res, pathname);
  } catch (err) {
    const status = err.statusCode || 500;
    console.error('[Server Error]', err);
    if (!res.headersSent) {
      sendJson(res, status, { error: err.message || 'Error interno del servidor.' });
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`✨ Baby Shower Vicente Ignacio corriendo en http://localhost:${PORT}`);
});

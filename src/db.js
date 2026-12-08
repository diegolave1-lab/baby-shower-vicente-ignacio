import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';

export function normalizeGuestName(name = '') {
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'babyshower.db');
fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });

export const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA busy_timeout = 5000;');
db.exec('PRAGMA foreign_keys = ON;');

const DEFAULT_SETTINGS = {
  baby_name: 'Vicente Ignacio Olave Alzamora',
  baby_short_name: 'Vicente Ignacio',
  parents_names: 'Lorena Alzamora & Diego Olave',
  event_date: '2027-01-09',
  event_time: '16:30',
  event_location_name: 'Francisco Puelma N°26, Providencia',
  event_address: 'Depto. 301, Torre 30 · Providencia',
  event_maps_url: 'https://www.google.com/maps/search/?api=1&query=Francisco+Puelma+26,+Providencia,+Santiago,+Chile',
  welcome_message:
    'Una pequeña estrella está por iluminar nuestras vidas. Queremos compartir contigo la alegría de esperar a nuestro amado Vicente Ignacio en una tarde llena de cariño, risas y buenos deseos.',
  dress_code: 'Cómodo · Tonos suaves opcionales',
  rsvp_deadline: 'Por favor confirmar antes del evento',
  max_gifts_per_rut: '1',
  notify_webhook_url: '',
  notify_email_to: '',
  admin_whatsapp: ''
};

const INITIAL_GIFTS = [
  {
    name: 'Pañales Recién Nacido (Pack Grande)',
    category: 'Ropa y Pañales',
    description: 'Pañales talla RN (hasta 4,5 kg), hipoalergénicos y suaves para sus primeros días.',
    suggested_brand: 'Huggies Natural Care / Pampers Confort Sec',
    price_range: '$15.000 – $22.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Pañales Talla P (Pack Grande)',
    category: 'Ropa y Pañales',
    description: 'Pañales talla P (4 a 7,5 kg), ideales para acompañarlo en sus primeros meses.',
    suggested_brand: 'Huggies Natural Care / Babysec Premium',
    price_range: '$16.000 – $24.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Set de Toallitas Húmedas Sin Perfume (Pack x6)',
    category: 'Baño y Cuidado',
    description: 'Toallitas con 99% agua purificada, sin alcohol ni fragancias, para piel sensible.',
    suggested_brand: 'WaterWipes / Huggies Puro y Natural',
    price_range: '$12.000 – $18.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Coche de Paseo Compacto',
    category: 'Paseo y Viaje',
    description: 'Coche plegable liviano con reclinado completo y toldo con filtro UV para paseos cómodos.',
    suggested_brand: 'Infanti / Joie / Chicco',
    price_range: '$90.000 – $160.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Mochila Portabebé Ergonómica',
    category: 'Paseo y Viaje',
    description: 'Portabebé ergonómico que respeta la postura en M de sus piernitas desde los primeros meses.',
    suggested_brand: 'Ergobaby / Boba / Infanti',
    price_range: '$45.000 – $85.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Bolso Maternal Organizador',
    category: 'Paseo y Viaje',
    description: 'Mochila maternal con mudador portátil incluido y compartimentos térmicos para mamaderas.',
    suggested_brand: 'Tonos neutros / celeste o beige',
    price_range: '$28.000 – $48.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Monitor de Bebé con Cámara',
    category: 'Dormitorio',
    description: 'Cámara con visión nocturna y audio bidireccional para cuidar sus siestas con tranquilidad.',
    suggested_brand: 'Motorola / VTech / Tapo',
    price_range: '$45.000 – $75.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Saco de Dormir de Algodón (0–6 meses)',
    category: 'Dormitorio',
    description: 'Saquito respirable 100% algodón para dormir seguro y abrigadito toda la noche.',
    suggested_brand: 'Carter’s / Pillín / Bebé Urbano',
    price_range: '$20.000 – $32.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Manta Tejida de Algodón o Muselina',
    category: 'Dormitorio',
    description: 'Mantita liviana y suave en tonos celeste pastel, crema o arena para acurrucarlo.',
    suggested_brand: 'Algodón orgánico / Muselina bambú',
    price_range: '$18.000 – $30.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Móvil Musical para Cuna',
    category: 'Dormitorio',
    description: 'Móvil de nubes, estrellitas u ositos con melodías suaves para acompañar la hora de dormir.',
    suggested_brand: 'Fisher-Price / Tiny Love / Artesanal',
    price_range: '$25.000 – $42.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Bañera Plegable con Termómetro',
    category: 'Baño y Cuidado',
    description: 'Bañera plegable con cojín reductor de recién nacido y sensor de temperatura del agua.',
    suggested_brand: 'Stokke / Infanti / Bebesit',
    price_range: '$30.000 – $55.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Set de Toallas con Capucha (x2)',
    category: 'Baño y Cuidado',
    description: 'Toallas 100% algodón con capucha de osito para envolverlo tibiecito al salir del baño.',
    suggested_brand: 'Carter’s / H&M Baby / Colloky',
    price_range: '$16.000 – $26.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Kit de Higiene y Termómetro Digital',
    category: 'Baño y Cuidado',
    description: 'Estuche con cepillo de cerdas suaves, cortaúñas de bebé, aspirador nasal y termómetro.',
    suggested_brand: 'Chicco / Safety 1st / Philips Avent',
    price_range: '$18.000 – $32.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Cojín de Lactancia Ergonómico',
    category: 'Alimentación',
    description: 'Cojín firme con funda lavable de algodón para hacer más cómoda cada toma.',
    suggested_brand: 'Boppy / Infanti / Artesanal',
    price_range: '$22.000 – $38.000',
    reference_url: '',
    priority: 'alta'
  },
  {
    name: 'Set de Mamaderas Anticólicos',
    category: 'Alimentación',
    description: 'Pack de mamaderas libres de BPA con válvula anticólicos y tetina flujo recién nacido.',
    suggested_brand: 'Philips Avent / Dr. Brown’s / Tommee Tippee',
    price_range: '$22.000 – $36.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Esterilizador de Mamaderas',
    category: 'Alimentación',
    description: 'Esterilizador a vapor para microondas o eléctrico, práctico y rápido para uso diario.',
    suggested_brand: 'Philips Avent / Chicco',
    price_range: '$28.000 – $55.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Set de Ropita de Algodón (Talla 0–3 o 3–6 meses)',
    category: 'Ropa y Pañales',
    description: 'Bodys manga larga/corta, ositos o piluchos de algodón suave con broches cómodos.',
    suggested_brand: 'Carter’s / Pillín / Colloky / Limonada',
    price_range: '$18.000 – $35.000',
    reference_url: '',
    priority: 'normal'
  },
  {
    name: 'Gimnasio de Actividades y Alfombra Sensorial',
    category: 'Estimulación',
    description: 'Alfombra acolchada con arcos colgantes y texturas para estimular sus sentidos y motricidad.',
    suggested_brand: 'Fisher-Price / Tiny Love / Skip Hop',
    price_range: '$35.000 – $65.000',
    reference_url: '',
    priority: 'normal'
  }
];

function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash || '').split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gifts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'Otros',
      description TEXT NOT NULL DEFAULT '',
      suggested_brand TEXT NOT NULL DEFAULT '',
      price_range TEXT NOT NULL DEFAULT '',
      reference_url TEXT NOT NULL DEFAULT '',
      priority TEXT NOT NULL DEFAULT 'normal',
      status TEXT NOT NULL DEFAULT 'available',
      reserved_by_rut TEXT,
      reserved_by_name TEXT,
      reserved_by_phone TEXT,
      reserved_message TEXT,
      reserved_at TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS rsvps (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      rut TEXT NOT NULL UNIQUE,
      guest_name TEXT NOT NULL,
      attending TEXT NOT NULL DEFAULT 'yes',
      companions INTEGER NOT NULL DEFAULT 0,
      dietary_notes TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      expires_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_gifts_rut ON gifts(reserved_by_rut);
    CREATE INDEX IF NOT EXISTS idx_gifts_status ON gifts(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read, created_at);
  `);

  const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    insertSetting.run(key, value);
  }

  // Inicializar contraseña admin si no existe aún
  const existingHash = db.prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'").get();
  if (!existingHash) {
    const initialPassword = process.env.ADMIN_PASSWORD || 'vicente2026';
    insertSetting.run('admin_password_hash', hashPassword(initialPassword));
  }

  // Sembrar catálogo inicial solo si la tabla gifts está vacía
  const giftCount = db.prepare('SELECT COUNT(*) as count FROM gifts').get();
  if (Number(giftCount.count) === 0) {
    const insertGift = db.prepare(`
      INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    INITIAL_GIFTS.forEach((gift, index) => {
      insertGift.run(
        gift.name,
        gift.category,
        gift.description,
        gift.suggested_brand,
        gift.price_range,
        gift.reference_url,
        gift.priority,
        index + 1
      );
    });
  }
}

export function getAllSettings({ includeSecrets = false } = {}) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const row of rows) {
    if (!includeSecrets && row.key === 'admin_password_hash') continue;
    obj[row.key] = row.value;
  }
  return obj;
}

export function getPublicSettings() {
  const all = getAllSettings();
  // Ocultar configuraciones internas de notificación del administrador en la API pública
  const { notify_webhook_url, notify_email_to, ...publicSettings } = all;
  return publicSettings;
}

export function updateSettings(updates) {
  const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS));
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const [key, val] of Object.entries(updates)) {
      if (!allowedKeys.has(key)) continue;
      upsert.run(key, String(val ?? '').trim());
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
  return getAllSettings();
}

export function sanitizeGiftForPublic(row) {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    description: row.description,
    suggested_brand: row.suggested_brand,
    price_range: row.price_range,
    reference_url: row.reference_url,
    priority: row.priority,
    status: row.status,
    reserved_at: row.status === 'reserved' ? row.reserved_at : null,
    sort_order: row.sort_order
  };
}

export function formatGiftForAdmin(row) {
  return {
    ...row
  };
}

export function getPublicGifts() {
  const rows = db
    .prepare(
      `SELECT * FROM gifts ORDER BY CASE WHEN status = 'available' THEN 0 ELSE 1 END, sort_order ASC, id ASC`
    )
    .all();
  return rows.map(sanitizeGiftForPublic);
}

export function getAdminGifts() {
  const rows = db.prepare('SELECT * FROM gifts ORDER BY sort_order ASC, id ASC').all();
  return rows.map(formatGiftForAdmin);
}

export function getGiftStats() {
  const row = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) as available,
        SUM(CASE WHEN status = 'reserved' THEN 1 ELSE 0 END) as reserved
      FROM gifts`
    )
    .get();
  return {
    total: Number(row.total || 0),
    available: Number(row.available || 0),
    reserved: Number(row.reserved || 0)
  };
}

/**
 * Reserva atómica de un regalo asociándolo al nombre del invitado.
 * Protegida contra condiciones de carrera mediante transacción BEGIN IMMEDIATE.
 */
export function reserveGiftAtomic({ giftId, guestName }) {
  const cleanName = String(guestName || '').trim().replace(/\s+/g, ' ');
  const normName = normalizeGuestName(cleanName);

  db.exec('BEGIN IMMEDIATE');
  try {
    const gift = db.prepare('SELECT * FROM gifts WHERE id = ?').get(giftId);
    if (!gift) {
      db.exec('ROLLBACK');
      return { ok: false, status: 404, error: 'El regalo seleccionado ya no existe.' };
    }

    if (gift.status !== 'available') {
      db.exec('ROLLBACK');
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RESERVED',
        error: '¡Ups! Otro invitado acaba de elegir este regalo hace un momento. Por favor elige otro disponible.'
      };
    }

    const maxSetting = db.prepare("SELECT value FROM settings WHERE key = 'max_gifts_per_rut'").get();
    const maxPerGuest = Number(maxSetting?.value ?? 1);

    if (maxPerGuest > 0) {
      const reservedRows = db
        .prepare("SELECT id, name, reserved_by_name FROM gifts WHERE status = 'reserved'")
        .all();
      const existing = reservedRows.filter((g) => normalizeGuestName(g.reserved_by_name) === normName);

      if (existing.length >= maxPerGuest) {
        db.exec('ROLLBACK');
        const names = existing.map((g) => `“${g.name}”`).join(', ');
        return {
          ok: false,
          status: 409,
          code: 'GUEST_LIMIT_REACHED',
          error:
            maxPerGuest === 1
              ? `Ya existe un regalo reservado a nombre de ${cleanName} (${names}). Si eres otra persona con el mismo nombre, agrega tu apellido.`
              : `${cleanName} ya alcanzó el máximo de ${maxPerGuest} regalos reservados (${names}).`
        };
      }
    }

    const nowIso = new Date().toISOString();
    db.prepare(
      `UPDATE gifts
       SET status = 'reserved',
           reserved_by_rut = NULL,
           reserved_by_name = ?,
           reserved_by_phone = '',
           reserved_message = '',
           reserved_at = ?
       WHERE id = ? AND status = 'available'`
    ).run(cleanName, nowIso, giftId);

    const updatedGift = db.prepare('SELECT * FROM gifts WHERE id = ?').get(giftId);

    const notifTitle = `Nuevo regalo reservado: ${updatedGift.name}`;
    const notifBody = `Invitado: ${cleanName}`;

    const notifRes = db
      .prepare(
        `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
         VALUES ('gift_reserved', ?, ?, ?, 0, ?)`
      )
      .run(
        notifTitle,
        notifBody,
        JSON.stringify({
          giftId: updatedGift.id,
          giftName: updatedGift.name,
          guestName: cleanName
        }),
        nowIso
      );

    const notification = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifRes.lastInsertRowid);

    db.exec('COMMIT');

    return {
      ok: true,
      giftPublic: sanitizeGiftForPublic(updatedGift),
      giftAdmin: formatGiftForAdmin(updatedGift),
      notification: { ...notification },
      stats: getGiftStats()
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

export function lookupByName(rawName) {
  const norm = normalizeGuestName(rawName);
  const allReserved = db
    .prepare("SELECT * FROM gifts WHERE status = 'reserved' ORDER BY reserved_at DESC")
    .all();

  let matchedGifts = allReserved.filter((g) => normalizeGuestName(g.reserved_by_name) === norm);
  if (!matchedGifts.length && norm.length >= 3) {
    matchedGifts = allReserved.filter((g) => normalizeGuestName(g.reserved_by_name).includes(norm));
  }

  const gifts = matchedGifts.map((g) => ({
    id: g.id,
    name: g.name,
    category: g.category,
    description: g.description,
    suggested_brand: g.suggested_brand,
    price_range: g.price_range,
    reference_url: g.reference_url,
    reserved_by_name: g.reserved_by_name,
    reserved_message: g.reserved_message,
    reserved_at: g.reserved_at
  }));

  const allRsvps = db.prepare('SELECT * FROM rsvps ORDER BY updated_at DESC, id DESC').all();
  let rsvpRow = allRsvps.find((r) => normalizeGuestName(r.guest_name) === norm);
  if (!rsvpRow && norm.length >= 3) {
    rsvpRow = allRsvps.find((r) => normalizeGuestName(r.guest_name).includes(norm));
  }

  const rsvp = rsvpRow
    ? {
        guest_name: rsvpRow.guest_name,
        attending: rsvpRow.attending,
        companions: rsvpRow.companions,
        dietary_notes: rsvpRow.dietary_notes,
        message: rsvpRow.message,
        updated_at: rsvpRow.updated_at
      }
    : null;

  return { gifts, rsvp };
}

export function upsertRsvp({ guestName, attending, companions, dietaryNotes, message }) {
  const cleanName = String(guestName || '').trim().replace(/\s+/g, ' ');
  const nameKey = `name:${normalizeGuestName(cleanName)}`;
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE');
  try {
    const existing = db.prepare('SELECT id FROM rsvps WHERE rut = ?').get(nameKey);
    db.prepare(
      `INSERT INTO rsvps (rut, guest_name, attending, companions, dietary_notes, message, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(rut) DO UPDATE SET
         guest_name = excluded.guest_name,
         attending = excluded.attending,
         companions = excluded.companions,
         dietary_notes = excluded.dietary_notes,
         message = excluded.message,
         updated_at = excluded.updated_at`
    ).run(nameKey, cleanName, attending, companions, dietaryNotes || '', message || '', nowIso, nowIso);

    const saved = db.prepare('SELECT * FROM rsvps WHERE rut = ?').get(nameKey);

    const statusLabel = attending === 'yes' ? 'Confirmó asistencia' : 'No podrá asistir';
    const totalPeople = attending === 'yes' ? 1 + Number(companions || 0) : 0;
    const title = existing ? `RSVP actualizado: ${cleanName}` : `${statusLabel}: ${cleanName}`;
    const bodyParts = [
      attending === 'yes'
        ? `Asisten: ${totalPeople} ${totalPeople === 1 ? 'persona' : 'personas'}`
        : 'Estado: No podrá asistir',
      dietaryNotes ? `Nota / Alergias: ${dietaryNotes}` : null,
      message ? `Mensaje para Vicente: “${message}”` : null
    ].filter(Boolean);

    const notifRes = db
      .prepare(
        `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
         VALUES ('rsvp_received', ?, ?, ?, 0, ?)`
      )
      .run(
        title,
        bodyParts.join('\n'),
        JSON.stringify({
          rsvpId: saved.id,
          guestName: cleanName,
          attending,
          companions
        }),
        nowIso
      );

    const notification = db
      .prepare('SELECT * FROM notifications WHERE id = ?')
      .get(notifRes.lastInsertRowid);

    db.exec('COMMIT');
    return {
      rsvp: { ...saved },
      notification: { ...notification }
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

export function createGift({ name, category, description, suggested_brand, price_range, reference_url, priority }) {
  const maxOrderRow = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as maxOrder FROM gifts').get();
  const nextOrder = Number(maxOrderRow.maxOrder) + 1;
  const res = db
    .prepare(
      `INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      name,
      category || 'Otros',
      description || '',
      suggested_brand || '',
      price_range || '',
      reference_url || '',
      priority === 'alta' ? 'alta' : 'normal',
      nextOrder
    );
  const created = db.prepare('SELECT * FROM gifts WHERE id = ?').get(res.lastInsertRowid);
  return {
    giftPublic: sanitizeGiftForPublic(created),
    giftAdmin: formatGiftForAdmin(created)
  };
}

export function updateGift(id, { name, category, description, suggested_brand, price_range, reference_url, priority }) {
  const existing = db.prepare('SELECT * FROM gifts WHERE id = ?').get(id);
  if (!existing) return null;

  db.prepare(
    `UPDATE gifts
     SET name = ?, category = ?, description = ?, suggested_brand = ?, price_range = ?, reference_url = ?, priority = ?
     WHERE id = ?`
  ).run(
    name ?? existing.name,
    category ?? existing.category,
    description ?? existing.description,
    suggested_brand ?? existing.suggested_brand,
    price_range ?? existing.price_range,
    reference_url ?? existing.reference_url,
    priority === 'alta' ? 'alta' : 'normal',
    id
  );

  const updated = db.prepare('SELECT * FROM gifts WHERE id = ?').get(id);
  return {
    giftPublic: sanitizeGiftForPublic(updated),
    giftAdmin: formatGiftForAdmin(updated)
  };
}

export function releaseGift(id) {
  const existing = db.prepare('SELECT * FROM gifts WHERE id = ?').get(id);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare(
      `UPDATE gifts
       SET status = 'available',
           reserved_by_rut = NULL,
           reserved_by_name = NULL,
           reserved_by_phone = NULL,
           reserved_message = NULL,
           reserved_at = NULL
       WHERE id = ?`
    ).run(id);

    if (existing.status === 'reserved') {
      db.prepare(
        `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
         VALUES ('gift_released', ?, ?, ?, 1, ?)`
      ).run(
        `Regalo liberado: ${existing.name}`,
        `Estaba reservado por ${existing.reserved_by_name || 'un invitado'}. Ahora vuelve a estar disponible.`,
        JSON.stringify({ giftId: id, previousGuest: existing.reserved_by_name }),
        nowIso
      );
    }

    const updated = db.prepare('SELECT * FROM gifts WHERE id = ?').get(id);
    db.exec('COMMIT');
    return {
      giftPublic: sanitizeGiftForPublic(updated),
      giftAdmin: formatGiftForAdmin(updated)
    };
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {}
    throw err;
  }
}

export function deleteGift(id) {
  const res = db.prepare('DELETE FROM gifts WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getAllRsvps() {
  return db
    .prepare('SELECT * FROM rsvps ORDER BY updated_at DESC, id DESC')
    .all()
    .map((r) => ({ ...r }));
}

export function deleteRsvp(id) {
  const res = db.prepare('DELETE FROM rsvps WHERE id = ?').run(id);
  return res.changes > 0;
}

export function getNotifications(limit = 100) {
  return db
    .prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT ?')
    .all(limit)
    .map((n) => ({ ...n }));
}

export function createAdminNotification({ type, title, body, metadata = {} }) {
  const nowIso = new Date().toISOString();
  const res = db
    .prepare(
      `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
       VALUES (?, ?, ?, ?, 0, ?)`
    )
    .run(type, title, body, JSON.stringify(metadata), nowIso);
  const row = db.prepare('SELECT * FROM notifications WHERE id = ?').get(res.lastInsertRowid);
  return { ...row };
}

export function markAllNotificationsRead() {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE is_read = 0').run();
}

export function markNotificationRead(id) {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ?').run(id);
}

export function verifyAdminPassword(password) {
  const row = db.prepare("SELECT value FROM settings WHERE key = 'admin_password_hash'").get();
  return verifyPassword(password, row?.value);
}

export function updateAdminPassword(newPassword) {
  const hash = hashPassword(newPassword);
  db.prepare(
    `INSERT INTO settings (key, value) VALUES ('admin_password_hash', ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value`
  ).run(hash);
}

export function createAdminSession() {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 días
  db.prepare('DELETE FROM admin_sessions WHERE expires_at < ?').run(Date.now());
  db.prepare('INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)').run(token, expiresAt);
  return { token, expiresAt };
}

export function isValidAdminSession(token) {
  if (!token) return false;
  const row = db.prepare('SELECT token, expires_at FROM admin_sessions WHERE token = ?').get(token);
  if (!row) return false;
  if (Number(row.expires_at) < Date.now()) {
    db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
    return false;
  }
  return true;
}

export function deleteAdminSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(token);
}

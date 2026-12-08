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
  event_time: '17:00',
  event_location_name: 'Francisco Puelma N°26, Providencia',
  event_address: 'Sala de Eventos',
  parking_note: 'Entrada al estacionamiento por Francisco Puelma, antes de llegar a Inés Matte Urrejola.',
  event_maps_url: 'https://www.google.com/maps/search/?api=1&query=Francisco+Puelma+26,+Providencia,+Santiago,+Chile',
  welcome_message:
    'Una pequeña estrella está por iluminar nuestras vidas. Queremos compartir contigo la alegría de esperar a nuestro amado Vicente Ignacio en una tarde llena de cariño, risas y buenos deseos.',
  gift_details_note:
    'La lista de regalos es solo una sugerencia, también puedes regalar otra cosa si lo prefieres. Si eliges algo de la lista, selecciónalo para eliminarlo para el resto.',
  dress_code: 'Cómodo · Tonos suaves opcionales',
  rsvp_deadline: 'Por favor confirmar antes del evento',
  max_gifts_per_rut: '1',
  notify_webhook_url: '',
  notify_email_to: '',
  admin_whatsapp: ''
};

const CATALOG_VERSION = 'v2_custom_20_gifts_ui2';

const INITIAL_GIFTS = [
  {
    name: 'Pack 3 de Tuto Celeste Bebé Niño',
    category: 'Ropa y Pañales',
    description: 'Pack de 3 tutos suaves en tonos celestes para acompañar a Vicente Ignacio en sus primeros meses.',
    suggested_brand: 'Opaline · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/155576756/pack-3-de-tuto-celeste-bebe-nino/155576757',
    priority: 'normal'
  },
  {
    name: 'Mochila Maternal Praga V2 Greige',
    category: 'Paseo y Viaje',
    description:
      'Mochila maternal organizadora color greige con bolsillos térmicos frontales, cambiador, porta mamaderas térmico y portachupetes.',
    suggested_brand: 'Carestino',
    price_range: '',
    reference_url: 'https://www.carestino.cl/producto/mochila-maternal-praga-v2-greige',
    priority: 'alta'
  },
  {
    name: 'Pack 4 Bodys Algodón Bebé Niño Carter’s',
    category: 'Ropa y Pañales',
    description: 'Pack de 4 bodys de algodón suave para bebé niño, cómodos y prácticos para el uso diario.',
    suggested_brand: 'Carter’s · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/17643027/pack-4-bodys-algodon-bebe-nino-carter-s/17643032',
    priority: 'normal'
  },
  {
    name: 'Pack 5 Bodys Algodón Bebé Niño Carter’s',
    category: 'Ropa y Pañales',
    description: 'Pack de 5 bodys de algodón bebé niño con broches cómodos y telas suaves para su piel.',
    suggested_brand: 'Carter’s · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/17722897/pack-5-bodys-algodon-bebe-nino-carters/17722898',
    priority: 'normal'
  },
  {
    name: 'Toallas Húmedas Aquababy 99% Agua (Caja x12 · 720 uds)',
    category: 'Baño y Cuidado',
    description: 'Caja con 12 paquetes de 60 toallitas húmedas (720 unidades en total), fórmula 99% agua para piel sensible.',
    suggested_brand: 'Aqua Baby · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/145555641/Toalla-Humeda-Aquababy-60-Agua-(X12)/145555642',
    priority: 'alta'
  },
  {
    name: 'Calentador de Mamadera 4 en 1',
    category: 'Alimentación',
    description: 'Calentador de mamaderas 4 en 1 práctico y seguro para entibiar la leche a la temperatura ideal.',
    suggested_brand: 'Balia · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/152180892/calentador-de-mamadera-4-en-1/152180894',
    priority: 'alta'
  },
  {
    name: 'Bolsas de Leche con Boquilla y Sensor de Temperatura (60 uds)',
    category: 'Alimentación',
    description: 'Pack de 60 bolsas para almacenar leche materna con boquilla práctica antiderrames y sensor de temperatura.',
    suggested_brand: 'Momcozy · Falabella',
    price_range: '',
    reference_url:
      'https://www.falabella.com/falabella-cl/product/80141793/bolsas-leche-con-boquilla-y-sensor-de-temperatura-60-uds-momcozy/80141793',
    priority: 'normal'
  },
  {
    name: 'Termómetro Bebé Frente y Oído',
    category: 'Baño y Cuidado',
    description: 'Termómetro digital para bebé de medición rápida y precisa en frente y oído.',
    suggested_brand: 'Balia · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/152195838/termometro-frente-y-oido/152195839',
    priority: 'normal'
  },
  {
    name: 'Bañera Plegable Portátil con Cojín y Termómetro (Azul)',
    category: 'Baño y Cuidado',
    description: 'Bañera plegable portátil color azul con cojín reductor y termómetro integrado para la hora del baño.',
    suggested_brand: 'Vidita · Falabella',
    price_range: '',
    reference_url:
      'https://www.falabella.com/falabella-cl/product/139611764/Banera-Tina-Bano-Bebe-Plegable-Portatil-Con-Cojin-Termometro-Azul/139611765',
    priority: 'alta'
  },
  {
    name: 'Set de Regalo 4 Mamaderas Natural, Chupete y Cepillo (SCD838/11)',
    category: 'Alimentación',
    description:
      'Set completo Philips Avent Natural anticólicos con 4 mamaderas, chupete anatómico y cepillo limpiador.',
    suggested_brand: 'Philips Avent · Falabella',
    price_range: '',
    reference_url:
      'https://www.falabella.com/falabella-cl/product/80144082/set-de-regalo-4-mamaderas-natural-chupete-y-cepillo-avent-scd838-11/80144082',
    priority: 'alta'
  },
  {
    name: 'Set 8 Piezas Baby Gift Celeste Mickey Árboles',
    category: 'Ropa y Pañales',
    description: 'Caja de regalo Disney Mickey en tonos celestes con 8 accesorios esenciales para recién nacido.',
    suggested_brand: 'Bambino · Falabella',
    price_range: '',
    reference_url:
      'https://www.falabella.com/falabella-cl/product/142125914/Set-8-Piezas-Baby-Gift-Celeste-Mickey-Arboles-Nino/142125915',
    priority: 'normal'
  },
  {
    name: 'Estuche Recién Nacido (Aceite, 1ra Colonia, Baby Wash, Emulsionado y Gloss)',
    category: 'Baño y Cuidado',
    description: 'Estuche completo de cuidado diario para recién nacido con aceite infantil, primera colonia, baby wash, emulsionado y gloss.',
    suggested_brand: 'Simond’s · Preunic',
    price_range: '',
    reference_url:
      'https://preunic.cl/products/estuche-recien-nacido-aceite-infantil-1ra-colonia-baby-wash-emulsionado-y-gloss',
    priority: 'normal'
  },
  {
    name: 'Pack 18 Piezas Ropa Bebé (0–3 meses)',
    category: 'Ropa y Pañales',
    description: 'Set completo de 18 piezas de ropita y accesorios esenciales para recién nacido (talla 0 a 3 meses).',
    suggested_brand: 'Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/154299642/pack-18-piezas-0-3-meses/154299643',
    priority: 'alta'
  },
  {
    name: 'Peluche de Apego Sensorial Algodón Zimba',
    category: 'Estimulación',
    description: 'Peluche de apego sensorial de algodón en tono azul con texturas suaves para acompañar y estimular al recién nacido.',
    suggested_brand: 'Lubabycas · Falabella',
    price_range: '',
    reference_url:
      'https://www.falabella.com/falabella-cl/product/127925934/Peluche-De-Apego-Sensorial-Algodon-Zimba-Lubabycas/127925935',
    priority: 'normal'
  },
  {
    name: 'Gimnasio Didáctico Gatito',
    category: 'Estimulación',
    description:
      'Gimnasio didáctico 2 en 1 con manta acolchada hipoalergénica, arcos flexibles desmontables y juguetes sensoriales (mordillo, sonajero y espejo).',
    suggested_brand: 'Carestino',
    price_range: '',
    reference_url: 'https://www.carestino.cl/producto/gimnasio-didactico-carestino-gatito/',
    priority: 'alta'
  },
  {
    name: 'Set de Esenciales para Recién Nacido',
    category: 'Baño y Cuidado',
    description: 'Set completo de cuidado e higiene esencial para los primeros meses del recién nacido.',
    suggested_brand: 'Mommy’s Helper · Mamás Mateas',
    price_range: '',
    reference_url: 'https://mamasmateas.com/products/set-de-esenciales-para-recien-nacido?variant=46789065900282',
    priority: 'normal'
  },
  {
    name: '1era Crema Lavante para Bebé 500 ml',
    category: 'Baño y Cuidado',
    description: 'Crema lavante suave para cuerpo y rostro de piel sensible del bebé, ideal para uso diario (500 ml).',
    suggested_brand: 'Uriage · Paris',
    price_range: '',
    reference_url: 'https://www.paris.cl/1era-crema-lavante-para-bebe-500-ml-514961999.html',
    priority: 'normal'
  },
  {
    name: 'Chupete Avent Ultra Air Animals y Piña',
    category: 'Alimentación',
    description: 'Chupetes livianos y respirables Philips Avent Ultra Air que dejan respirar la piel sensible del bebé.',
    suggested_brand: 'Philips Avent · Falabella',
    price_range: '',
    reference_url: 'https://www.falabella.com/falabella-cl/product/126241322/Chupete-Avent-ultra-air-Animals-y-Pina/126241323',
    priority: 'normal'
  },
  {
    name: 'Pack 4 Bodys Manga Larga 100% Algodón Tender Nature',
    category: 'Ropa y Pañales',
    description: 'Pack de 4 bodys manga larga 100% algodón, suaves y abrigaditos para el día a día del bebé.',
    suggested_brand: 'Tedmimak · Paris',
    price_range: '',
    reference_url: 'https://www.paris.cl/pack-4-bodys-manga-larga-100percent-algodon-tedmimak-tender-nature-bebe-MK0ALJHPDT-1.html',
    priority: 'normal'
  },
  {
    name: 'Conjunto 2 Piezas 100% Algodón Cute Baby',
    category: 'Ropa y Pañales',
    description: 'Conjunto de 1 polerón y 1 pantalón 100% algodón hipoalergénico, suave y cómodo para uso diario.',
    suggested_brand: 'Tedmimak · Paris',
    price_range: '',
    reference_url: 'https://www.paris.cl/conjunto-2-piezas-100percent-de-algodon-tedmimak-nino-cute-baby-MKJJ0VWOZZ-1.html',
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

  // Migración hacia la lista personalizada, horario 17:00 y dirección Sala de Eventos (sin borrar reservas si ya está en v2)
  const currentCatalog = db.prepare("SELECT value FROM settings WHERE key = 'catalog_version'").get();
  if (currentCatalog?.value !== CATALOG_VERSION) {
    const insertGift = db.prepare(`
      INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    db.exec('BEGIN IMMEDIATE');
    try {
      const isAlreadyV2 = Boolean(currentCatalog?.value && currentCatalog.value.startsWith('v2_'));
      if (!isAlreadyV2) {
        db.prepare('DELETE FROM gifts').run();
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
      } else {
        const existingUrls = new Set(
          db
            .prepare('SELECT reference_url FROM gifts')
            .all()
            .map((r) => String(r.reference_url || '').trim())
        );
        let nextOrder = Number(db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM gifts').get().m || 0);
        for (const gift of INITIAL_GIFTS) {
          if (gift.reference_url && existingUrls.has(gift.reference_url)) continue;
          nextOrder += 1;
          insertGift.run(
            gift.name,
            gift.category,
            gift.description,
            gift.suggested_brand,
            gift.price_range,
            gift.reference_url,
            gift.priority,
            nextOrder
          );
        }
      }

      const oldAddr = db.prepare("SELECT value FROM settings WHERE key = 'event_address'").get();
      if (!oldAddr || oldAddr.value === 'Depto. 301, Torre 30 · Providencia') {
        db.prepare(
          `INSERT INTO settings (key, value) VALUES ('event_address', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(DEFAULT_SETTINGS.event_address);
      }

      const oldTime = db.prepare("SELECT value FROM settings WHERE key = 'event_time'").get();
      if (!oldTime || oldTime.value === '16:30') {
        db.prepare(
          `INSERT INTO settings (key, value) VALUES ('event_time', ?)
           ON CONFLICT(key) DO UPDATE SET value = excluded.value`
        ).run(DEFAULT_SETTINGS.event_time);
      }

      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('parking_note', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(DEFAULT_SETTINGS.parking_note);

      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('gift_details_note', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(DEFAULT_SETTINGS.gift_details_note);

      db.prepare(
        `INSERT INTO settings (key, value) VALUES ('catalog_version', ?)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value`
      ).run(CATALOG_VERSION);
      db.exec('COMMIT');
    } catch (err) {
      try {
        db.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }
}

export function getAllSettings({ includeSecrets = false } = {}) {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const obj = {};
  for (const row of rows) {
    if (row.key === 'catalog_version') continue;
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
    const title = existing ? `RSVP actualizado: ${cleanName}` : `${statusLabel}: ${cleanName}`;
    const bodyParts = [
      attending === 'yes' ? 'Estado: Sí asiste' : 'Estado: No podrá asistir',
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

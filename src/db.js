import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';

export function normalizeGuestName(name = '') {
  return String(name)
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

const RAW_DATABASE_URL = String(process.env.DATABASE_URL || '').trim();
const IS_POSTGRES = Boolean(RAW_DATABASE_URL);

let pgPool = null;
let sqliteDb = null;

function buildPgPool(rawUrl) {
  let connectionString = rawUrl;
  let isLocal = false;
  try {
    const parsed = new URL(rawUrl);
    isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    parsed.searchParams.delete('channel_binding');
    if (!isLocal) {
      parsed.searchParams.delete('sslmode');
    }
    connectionString = parsed.toString();
  } catch {
    // Usar rawUrl tal cual si no se pudo parsear
  }

  return new pg.Pool({
    connectionString,
    ssl: isLocal ? false : { rejectUnauthorized: false },
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 15000
  });
}

if (IS_POSTGRES) {
  pgPool = buildPgPool(RAW_DATABASE_URL);
} else {
  const DB_PATH = process.env.DB_PATH || path.resolve(process.cwd(), 'data', 'babyshower.db');
  fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
  sqliteDb = new DatabaseSync(DB_PATH);
  sqliteDb.exec('PRAGMA journal_mode = WAL;');
  sqliteDb.exec('PRAGMA busy_timeout = 5000;');
  sqliteDb.exec('PRAGMA foreign_keys = ON;');
}

export function getDbEngine() {
  return IS_POSTGRES ? 'postgresql' : 'sqlite';
}

function toPgSql(sql) {
  let idx = 0;
  return sql.replace(/\?/g, () => `$${++idx}`);
}

function makeTxExecutor(pgClient = null) {
  return {
    async all(sql, params = []) {
      if (IS_POSTGRES) {
        const res = await (pgClient || pgPool).query(toPgSql(sql), params);
        return res.rows;
      }
      return sqliteDb.prepare(sql).all(...params);
    },
    async get(sql, params = []) {
      if (IS_POSTGRES) {
        const res = await (pgClient || pgPool).query(toPgSql(sql), params);
        return res.rows[0] || undefined;
      }
      return sqliteDb.prepare(sql).get(...params);
    },
    async run(sql, params = []) {
      if (IS_POSTGRES) {
        const res = await (pgClient || pgPool).query(toPgSql(sql), params);
        return { changes: Number(res.rowCount || 0) };
      }
      const res = sqliteDb.prepare(sql).run(...params);
      return { changes: Number(res.changes || 0), lastInsertRowid: Number(res.lastInsertRowid || 0) };
    },
    async insertId(sql, params = []) {
      if (IS_POSTGRES) {
        const pgSql = /\bRETURNING\b/i.test(sql) ? toPgSql(sql) : `${toPgSql(sql)} RETURNING id`;
        const res = await (pgClient || pgPool).query(pgSql, params);
        return Number(res.rows[0]?.id || 0);
      }
      const res = sqliteDb.prepare(sql).run(...params);
      return Number(res.lastInsertRowid || 0);
    },
    async exec(sql) {
      if (IS_POSTGRES) {
        await (pgClient || pgPool).query(sql);
        return;
      }
      sqliteDb.exec(sql);
    }
  };
}

const rootDb = makeTxExecutor(null);

async function withTransaction(fn) {
  if (IS_POSTGRES) {
    const client = await pgPool.connect();
    try {
      await client.query('BEGIN');
      const tx = makeTxExecutor(client);
      const result = await fn(tx);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      try {
        await client.query('ROLLBACK');
      } catch {}
      throw err;
    } finally {
      client.release();
    }
  } else {
    sqliteDb.exec('BEGIN IMMEDIATE');
    try {
      const result = await fn(rootDb);
      sqliteDb.exec('COMMIT');
      return result;
    } catch (err) {
      try {
        sqliteDb.exec('ROLLBACK');
      } catch {}
      throw err;
    }
  }
}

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

export async function initDatabase() {
  const idCol = IS_POSTGRES ? 'SERIAL PRIMARY KEY' : 'INTEGER PRIMARY KEY AUTOINCREMENT';
  const bigIntCol = IS_POSTGRES ? 'BIGINT NOT NULL' : 'INTEGER NOT NULL';
  const nowDefault = IS_POSTGRES ? "DEFAULT (CURRENT_TIMESTAMP::TEXT)" : "DEFAULT (datetime('now'))";

  await rootDb.exec(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS gifts (
      id ${idCol},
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
      created_at TEXT NOT NULL ${nowDefault}
    );

    CREATE TABLE IF NOT EXISTS rsvps (
      id ${idCol},
      rut TEXT NOT NULL UNIQUE,
      guest_name TEXT NOT NULL,
      attending TEXT NOT NULL DEFAULT 'yes',
      companions INTEGER NOT NULL DEFAULT 0,
      dietary_notes TEXT NOT NULL DEFAULT '',
      message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL ${nowDefault},
      updated_at TEXT NOT NULL ${nowDefault}
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id ${idCol},
      type TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      metadata_json TEXT NOT NULL DEFAULT '{}',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL ${nowDefault}
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      token TEXT PRIMARY KEY,
      created_at TEXT NOT NULL ${nowDefault},
      expires_at ${bigIntCol}
    );

    CREATE INDEX IF NOT EXISTS idx_gifts_rut ON gifts(reserved_by_rut);
    CREATE INDEX IF NOT EXISTS idx_gifts_status ON gifts(status);
    CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(is_read, created_at);
  `);

  for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
    await rootDb.run('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO NOTHING', [key, value]);
  }

  // Inicializar contraseña admin si no existe aún
  const existingHash = await rootDb.get("SELECT value FROM settings WHERE key = 'admin_password_hash'");
  if (!existingHash) {
    const initialPassword = process.env.ADMIN_PASSWORD || 'vicente2026';
    await rootDb.run(
      "INSERT INTO settings (key, value) VALUES ('admin_password_hash', ?) ON CONFLICT (key) DO NOTHING",
      [hashPassword(initialPassword)]
    );
  }

  // Migración hacia la lista personalizada, horario 17:00 y dirección Sala de Eventos (sin borrar reservas si ya está en v2)
  const currentCatalog = await rootDb.get("SELECT value FROM settings WHERE key = 'catalog_version'");
  if (currentCatalog?.value !== CATALOG_VERSION) {
    await withTransaction(async (tx) => {
      const isAlreadyV2 = Boolean(currentCatalog?.value && currentCatalog.value.startsWith('v2_'));
      if (!isAlreadyV2) {
        await tx.run('DELETE FROM gifts');
        for (let index = 0; index < INITIAL_GIFTS.length; index += 1) {
          const gift = INITIAL_GIFTS[index];
          await tx.run(
            `INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              gift.name,
              gift.category,
              gift.description,
              gift.suggested_brand,
              gift.price_range,
              gift.reference_url,
              gift.priority,
              index + 1
            ]
          );
        }
      } else {
        const rows = await tx.all('SELECT reference_url FROM gifts');
        const existingUrls = new Set(rows.map((r) => String(r.reference_url || '').trim()));
        const maxRow = await tx.get('SELECT COALESCE(MAX(sort_order), 0) as m FROM gifts');
        let nextOrder = Number(maxRow?.m || 0);
        for (const gift of INITIAL_GIFTS) {
          if (gift.reference_url && existingUrls.has(gift.reference_url)) continue;
          nextOrder += 1;
          await tx.run(
            `INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              gift.name,
              gift.category,
              gift.description,
              gift.suggested_brand,
              gift.price_range,
              gift.reference_url,
              gift.priority,
              nextOrder
            ]
          );
        }
      }

      const oldAddr = await tx.get("SELECT value FROM settings WHERE key = 'event_address'");
      if (!oldAddr || oldAddr.value === 'Depto. 301, Torre 30 · Providencia') {
        await tx.run(
          `INSERT INTO settings (key, value) VALUES ('event_address', ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
          [DEFAULT_SETTINGS.event_address]
        );
      }

      const oldTime = await tx.get("SELECT value FROM settings WHERE key = 'event_time'");
      if (!oldTime || oldTime.value === '16:30') {
        await tx.run(
          `INSERT INTO settings (key, value) VALUES ('event_time', ?)
           ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
          [DEFAULT_SETTINGS.event_time]
        );
      }

      await tx.run(
        `INSERT INTO settings (key, value) VALUES ('parking_note', ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [DEFAULT_SETTINGS.parking_note]
      );

      await tx.run(
        `INSERT INTO settings (key, value) VALUES ('gift_details_note', ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [DEFAULT_SETTINGS.gift_details_note]
      );

      await tx.run(
        `INSERT INTO settings (key, value) VALUES ('catalog_version', ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [CATALOG_VERSION]
      );
    });
  }
}

export async function getAllSettings({ includeSecrets = false } = {}) {
  const rows = await rootDb.all('SELECT key, value FROM settings');
  const obj = {};
  for (const row of rows) {
    if (row.key === 'catalog_version') continue;
    if (!includeSecrets && row.key === 'admin_password_hash') continue;
    obj[row.key] = row.value;
  }
  return obj;
}

export async function getPublicSettings() {
  const all = await getAllSettings();
  const { notify_webhook_url, notify_email_to, ...publicSettings } = all;
  return publicSettings;
}

export async function updateSettings(updates) {
  const allowedKeys = new Set(Object.keys(DEFAULT_SETTINGS));
  await withTransaction(async (tx) => {
    for (const [key, val] of Object.entries(updates)) {
      if (!allowedKeys.has(key)) continue;
      await tx.run(
        `INSERT INTO settings (key, value) VALUES (?, ?)
         ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
        [key, String(val ?? '').trim()]
      );
    }
  });
  return getAllSettings();
}

export function sanitizeGiftForPublic(row) {
  return {
    id: Number(row.id),
    name: row.name,
    category: row.category,
    description: row.description,
    suggested_brand: row.suggested_brand,
    price_range: row.price_range,
    reference_url: row.reference_url,
    priority: row.priority,
    status: row.status,
    reserved_at: row.status === 'reserved' ? row.reserved_at : null,
    sort_order: Number(row.sort_order || 0)
  };
}

export function formatGiftForAdmin(row) {
  return {
    ...row,
    id: Number(row.id),
    sort_order: Number(row.sort_order || 0)
  };
}

export async function getPublicGifts() {
  const rows = await rootDb.all(
    `SELECT * FROM gifts ORDER BY CASE WHEN status = 'available' THEN 0 ELSE 1 END, sort_order ASC, id ASC`
  );
  return rows.map(sanitizeGiftForPublic);
}

export async function getAdminGifts() {
  const rows = await rootDb.all('SELECT * FROM gifts ORDER BY sort_order ASC, id ASC');
  return rows.map(formatGiftForAdmin);
}

export async function getGiftStats(executor = rootDb) {
  const row = await executor.get(
    `SELECT
      COUNT(*) as total,
      SUM(CASE WHEN status = 'available' THEN 1 ELSE 0 END) as available,
      SUM(CASE WHEN status = 'reserved' THEN 1 ELSE 0 END) as reserved
    FROM gifts`
  );
  return {
    total: Number(row?.total || 0),
    available: Number(row?.available || 0),
    reserved: Number(row?.reserved || 0)
  };
}

/**
 * Reserva atómica de un regalo asociándolo al nombre del invitado.
 * Protegida contra condiciones de carrera mediante transacción (+ FOR UPDATE en PostgreSQL).
 */
export async function reserveGiftAtomic({ giftId, guestName }) {
  const cleanName = String(guestName || '').trim().replace(/\s+/g, ' ');
  const normName = normalizeGuestName(cleanName);

  return withTransaction(async (tx) => {
    const lockSql = IS_POSTGRES ? 'SELECT * FROM gifts WHERE id = ? FOR UPDATE' : 'SELECT * FROM gifts WHERE id = ?';
    const gift = await tx.get(lockSql, [giftId]);
    if (!gift) {
      return { ok: false, status: 404, error: 'El regalo seleccionado ya no existe.' };
    }

    if (gift.status !== 'available') {
      return {
        ok: false,
        status: 409,
        code: 'ALREADY_RESERVED',
        error: '¡Ups! Otro invitado acaba de elegir este regalo hace un momento. Por favor elige otro disponible.'
      };
    }

    const maxSetting = await tx.get("SELECT value FROM settings WHERE key = 'max_gifts_per_rut'");
    const maxPerGuest = Number(maxSetting?.value ?? 1);

    if (maxPerGuest > 0) {
      const reservedRows = await tx.all("SELECT id, name, reserved_by_name FROM gifts WHERE status = 'reserved'");
      const existing = reservedRows.filter((g) => normalizeGuestName(g.reserved_by_name) === normName);

      if (existing.length >= maxPerGuest) {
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
    await tx.run(
      `UPDATE gifts
       SET status = 'reserved',
           reserved_by_rut = NULL,
           reserved_by_name = ?,
           reserved_by_phone = '',
           reserved_message = '',
           reserved_at = ?
       WHERE id = ? AND status = 'available'`,
      [cleanName, nowIso, giftId]
    );

    const updatedGift = await tx.get('SELECT * FROM gifts WHERE id = ?', [giftId]);

    const notifTitle = `Nuevo regalo reservado: ${updatedGift.name}`;
    const notifBody = `Invitado: ${cleanName}`;

    const notifId = await tx.insertId(
      `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
       VALUES ('gift_reserved', ?, ?, ?, 0, ?)`,
      [
        notifTitle,
        notifBody,
        JSON.stringify({
          giftId: Number(updatedGift.id),
          giftName: updatedGift.name,
          guestName: cleanName
        }),
        nowIso
      ]
    );

    const notification = await tx.get('SELECT * FROM notifications WHERE id = ?', [notifId]);
    const stats = await getGiftStats(tx);

    return {
      ok: true,
      giftPublic: sanitizeGiftForPublic(updatedGift),
      giftAdmin: formatGiftForAdmin(updatedGift),
      notification: { ...notification, id: Number(notification.id), is_read: Number(notification.is_read) },
      stats
    };
  });
}

export async function lookupByName(rawName) {
  const norm = normalizeGuestName(rawName);
  const allReserved = await rootDb.all("SELECT * FROM gifts WHERE status = 'reserved' ORDER BY reserved_at DESC");

  let matchedGifts = allReserved.filter((g) => normalizeGuestName(g.reserved_by_name) === norm);
  if (!matchedGifts.length && norm.length >= 3) {
    matchedGifts = allReserved.filter((g) => normalizeGuestName(g.reserved_by_name).includes(norm));
  }

  const gifts = matchedGifts.map((g) => ({
    id: Number(g.id),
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

  const allRsvps = await rootDb.all('SELECT * FROM rsvps ORDER BY updated_at DESC, id DESC');
  let rsvpRow = allRsvps.find((r) => normalizeGuestName(r.guest_name) === norm);
  if (!rsvpRow && norm.length >= 3) {
    rsvpRow = allRsvps.find((r) => normalizeGuestName(r.guest_name).includes(norm));
  }

  const rsvp = rsvpRow
    ? {
        guest_name: rsvpRow.guest_name,
        attending: rsvpRow.attending,
        companions: Number(rsvpRow.companions || 0),
        dietary_notes: rsvpRow.dietary_notes,
        message: rsvpRow.message,
        updated_at: rsvpRow.updated_at
      }
    : null;

  return { gifts, rsvp };
}

export async function upsertRsvp({ guestName, attending, companions = 0, dietaryNotes = '', message = '' }) {
  const cleanName = String(guestName || '').trim().replace(/\s+/g, ' ');
  const nameKey = `name:${normalizeGuestName(cleanName)}`;
  const nowIso = new Date().toISOString();

  return withTransaction(async (tx) => {
    const existing = await tx.get('SELECT id FROM rsvps WHERE rut = ?', [nameKey]);
    await tx.run(
      `INSERT INTO rsvps (rut, guest_name, attending, companions, dietary_notes, message, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (rut) DO UPDATE SET
         guest_name = excluded.guest_name,
         attending = excluded.attending,
         companions = excluded.companions,
         dietary_notes = excluded.dietary_notes,
         message = excluded.message,
         updated_at = excluded.updated_at`,
      [nameKey, cleanName, attending, companions, dietaryNotes || '', message || '', nowIso, nowIso]
    );

    const saved = await tx.get('SELECT * FROM rsvps WHERE rut = ?', [nameKey]);

    const statusLabel = attending === 'yes' ? 'Confirmó asistencia' : 'No podrá asistir';
    const title = existing ? `RSVP actualizado: ${cleanName}` : `${statusLabel}: ${cleanName}`;
    const bodyParts = [
      attending === 'yes' ? 'Estado: Sí asiste' : 'Estado: No podrá asistir',
      message ? `Mensaje para Vicente: “${message}”` : null
    ].filter(Boolean);

    const notifId = await tx.insertId(
      `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
       VALUES ('rsvp_received', ?, ?, ?, 0, ?)`,
      [
        title,
        bodyParts.join('\n'),
        JSON.stringify({
          rsvpId: Number(saved.id),
          guestName: cleanName,
          attending
        }),
        nowIso
      ]
    );

    const notification = await tx.get('SELECT * FROM notifications WHERE id = ?', [notifId]);
    return {
      rsvp: { ...saved, id: Number(saved.id), companions: Number(saved.companions || 0) },
      notification: { ...notification, id: Number(notification.id), is_read: Number(notification.is_read) }
    };
  });
}

export async function createGift({ name, category, description, suggested_brand, price_range, reference_url, priority }) {
  const maxOrderRow = await rootDb.get('SELECT COALESCE(MAX(sort_order), 0) as maxorder FROM gifts');
  const nextOrder = Number(maxOrderRow?.maxorder || 0) + 1;
  const newId = await rootDb.insertId(
    `INSERT INTO gifts (name, category, description, suggested_brand, price_range, reference_url, priority, sort_order)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      name,
      category || 'Otros',
      description || '',
      suggested_brand || '',
      price_range || '',
      reference_url || '',
      priority === 'alta' ? 'alta' : 'normal',
      nextOrder
    ]
  );
  const created = await rootDb.get('SELECT * FROM gifts WHERE id = ?', [newId]);
  return {
    giftPublic: sanitizeGiftForPublic(created),
    giftAdmin: formatGiftForAdmin(created)
  };
}

export async function updateGift(id, { name, category, description, suggested_brand, price_range, reference_url, priority }) {
  const existing = await rootDb.get('SELECT * FROM gifts WHERE id = ?', [id]);
  if (!existing) return null;

  await rootDb.run(
    `UPDATE gifts
     SET name = ?, category = ?, description = ?, suggested_brand = ?, price_range = ?, reference_url = ?, priority = ?
     WHERE id = ?`,
    [
      name ?? existing.name,
      category ?? existing.category,
      description ?? existing.description,
      suggested_brand ?? existing.suggested_brand,
      price_range ?? existing.price_range,
      reference_url ?? existing.reference_url,
      priority === 'alta' ? 'alta' : 'normal',
      id
    ]
  );

  const updated = await rootDb.get('SELECT * FROM gifts WHERE id = ?', [id]);
  return {
    giftPublic: sanitizeGiftForPublic(updated),
    giftAdmin: formatGiftForAdmin(updated)
  };
}

export async function releaseGift(id) {
  const existing = await rootDb.get('SELECT * FROM gifts WHERE id = ?', [id]);
  if (!existing) return null;

  const nowIso = new Date().toISOString();
  return withTransaction(async (tx) => {
    await tx.run(
      `UPDATE gifts
       SET status = 'available',
           reserved_by_rut = NULL,
           reserved_by_name = NULL,
           reserved_by_phone = NULL,
           reserved_message = NULL,
           reserved_at = NULL
       WHERE id = ?`,
      [id]
    );

    if (existing.status === 'reserved') {
      await tx.run(
        `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
         VALUES ('gift_released', ?, ?, ?, 1, ?)`,
        [
          `Regalo liberado: ${existing.name}`,
          `Estaba reservado por ${existing.reserved_by_name || 'un invitado'}. Ahora vuelve a estar disponible.`,
          JSON.stringify({ giftId: id, previousGuest: existing.reserved_by_name }),
          nowIso
        ]
      );
    }

    const updated = await tx.get('SELECT * FROM gifts WHERE id = ?', [id]);
    return {
      giftPublic: sanitizeGiftForPublic(updated),
      giftAdmin: formatGiftForAdmin(updated)
    };
  });
}

export async function deleteGift(id) {
  const res = await rootDb.run('DELETE FROM gifts WHERE id = ?', [id]);
  return res.changes > 0;
}

export async function getAllRsvps() {
  const rows = await rootDb.all('SELECT * FROM rsvps ORDER BY updated_at DESC, id DESC');
  return rows.map((r) => ({ ...r, id: Number(r.id), companions: Number(r.companions || 0) }));
}

export async function deleteRsvp(id) {
  const res = await rootDb.run('DELETE FROM rsvps WHERE id = ?', [id]);
  return res.changes > 0;
}

export async function getNotifications(limit = 100) {
  const rows = await rootDb.all('SELECT * FROM notifications ORDER BY id DESC LIMIT ?', [limit]);
  return rows.map((n) => ({ ...n, id: Number(n.id), is_read: Number(n.is_read) }));
}

export async function createAdminNotification({ type, title, body, metadata = {} }) {
  const nowIso = new Date().toISOString();
  const id = await rootDb.insertId(
    `INSERT INTO notifications (type, title, body, metadata_json, is_read, created_at)
     VALUES (?, ?, ?, ?, 0, ?)`,
    [type, title, body, JSON.stringify(metadata), nowIso]
  );
  const row = await rootDb.get('SELECT * FROM notifications WHERE id = ?', [id]);
  return { ...row, id: Number(row.id), is_read: Number(row.is_read) };
}

export async function markAllNotificationsRead() {
  await rootDb.run('UPDATE notifications SET is_read = 1 WHERE is_read = 0');
}

export async function markNotificationRead(id) {
  await rootDb.run('UPDATE notifications SET is_read = 1 WHERE id = ?', [id]);
}

export async function verifyAdminPassword(password) {
  const row = await rootDb.get("SELECT value FROM settings WHERE key = 'admin_password_hash'");
  return verifyPassword(password, row?.value);
}

export async function updateAdminPassword(newPassword) {
  const hash = hashPassword(newPassword);
  await rootDb.run(
    `INSERT INTO settings (key, value) VALUES ('admin_password_hash', ?)
     ON CONFLICT (key) DO UPDATE SET value = excluded.value`,
    [hash]
  );
}

export async function createAdminSession() {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 7 * 24 * 60 * 60 * 1000; // 7 días
  await rootDb.run('DELETE FROM admin_sessions WHERE expires_at < ?', [Date.now()]);
  await rootDb.run('INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)', [token, expiresAt]);
  return { token, expiresAt };
}

export async function isValidAdminSession(token) {
  if (!token) return false;
  const row = await rootDb.get('SELECT token, expires_at FROM admin_sessions WHERE token = ?', [token]);
  if (!row) return false;
  if (Number(row.expires_at) < Date.now()) {
    await rootDb.run('DELETE FROM admin_sessions WHERE token = ?', [token]);
    return false;
  }
  return true;
}

export async function deleteAdminSession(token) {
  if (!token) return;
  await rootDb.run('DELETE FROM admin_sessions WHERE token = ?', [token]);
}

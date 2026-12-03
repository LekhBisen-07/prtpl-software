// =====================================================
//  PRTPL — PostgreSQL access (Electron main process only)
//  The page never sees the password. It calls these functions through
//  preload.js → main.js. Connection settings are read from prtpl-db.json
//  in the app's data folder (see database/prtpl-db.example.json).
// =====================================================
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const { Pool } = require('pg');

const CONFIG_PATH = path.join(app.getPath('userData'), 'prtpl-db.json');

const CORE_COLUMNS = [
  { key: 'sr', label: 'Sr No', type: 'number' },
  { key: 'vehicleNo', label: 'Vehicle No', type: 'text', required: true },
  { key: 'driver', label: 'Driver', type: 'text' },
  { key: 'incharge', label: 'Incharge', type: 'text' }
];
const CORE_LABELS = CORE_COLUMNS.map(c => c.label.toLowerCase());
const SQL_TYPE = { text: 'text', number: 'numeric', date: 'date' };
const CUSTOM_KEY = /^c_[a-z0-9_]{1,40}$/;

let pool = null;

function getPool() {
  if (pool) return pool;
  let cfg;
  try {
    cfg = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    throw new Error('Database settings not found. Create this file: ' + CONFIG_PATH);
  }
  pool = new Pool({
    host: cfg.host || 'localhost',
    port: Number(cfg.port) || 5432,
    database: cfg.database || 'prtpl',
    user: cfg.user,
    password: cfg.password,
    max: 5,
    connectionTimeoutMillis: 5000
  });
  pool.on('error', () => { /* idle connection errors are reported per query */ });
  return pool;
}

async function close() {
  if (pool) { await pool.end(); pool = null; }
}

/* ---------- helpers ---------- */
const q = name => '"' + name + '"';   // only used with keys this file generated
function normVeh(v) { return String(v == null ? '' : v).trim().toUpperCase().replace(/\s+/g, ' '); }
function clean(v) { const s = v == null ? '' : String(v).trim(); return s === '' ? null : s; }
function castValue(v, type) {
  const s = clean(v);
  if (s === null) return null;
  if (type === 'number') {
    const n = Number(s);
    if (!Number.isFinite(n)) throw new Error('"' + s + '" is not a number.');
    return n;
  }
  if (type === 'date') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw new Error('"' + s + '" is not a date. Use the format 2026-12-31.');
    return s;
  }
  return s;
}
function slugBase(label) {
  let base = ('c_' + label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '')).slice(0, 40).replace(/_$/, '');
  if (base === 'c_') base = 'c_field';
  return base;
}

// Runs fn inside one transaction. fn returns { error } to cancel with a message.
async function tx(fn) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const out = await fn(client);
    if (out && out.error) await client.query('ROLLBACK');
    else await client.query('COMMIT');
    return out;
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}

async function customColumns(c) {
  const r = await c.query('SELECT key, label, col_type AS type FROM vehicle_columns ORDER BY position, label');
  return r.rows.filter(x => CUSTOM_KEY.test(x.key));
}

async function logEvent(c, tag, action, detail) {
  await c.query('INSERT INTO activity_log (tag, action, detail) VALUES ($1, $2, $3)', [tag, action, detail || null]);
}

/* ---------- read ---------- */
async function loadAll() {
  const p = getPool();
  const custom = await customColumns(p);
  const columns = CORE_COLUMNS.concat(custom.map(c => ({ key: c.key, label: c.label, type: c.type, custom: true })));

  const selects = ['id::text AS id', 'sr', 'vehicle_no AS "vehicleNo"', 'driver', 'incharge'];
  custom.forEach(c => {
    selects.push(c.type === 'date'
      ? `to_char(${q(c.key)}, 'YYYY-MM-DD') AS ${q(c.key)}`
      : `${q(c.key)}::text AS ${q(c.key)}`);
  });

  const rows = (await p.query(`SELECT ${selects.join(', ')} FROM vehicle_details ORDER BY sr, id`)).rows;
  const log = (await p.query('SELECT t, tag, action, detail FROM activity_log ORDER BY t DESC, id DESC LIMIT 500')).rows;
  return { columns, rows, log };
}

async function testConnection() {
  const r = await getPool().query('SELECT current_database() AS database, current_user AS user');
  return r.rows[0];
}

/* ---------- vehicles ---------- */
async function addVehicle(values) {
  const veh = normVeh(values.vehicleNo);
  if (!veh) return { error: 'Vehicle No is required.' };
  return tx(async c => {
    const dup = await c.query('SELECT 1 FROM vehicle_details WHERE vehicle_no = $1', [veh]);
    if (dup.rowCount) return { error: 'Vehicle ' + veh + ' already exists. Use Modify to change it.' };

    const custom = await customColumns(c);
    const names = ['vehicle_no', 'driver', 'incharge'];
    const params = [veh, clean(values.driver), clean(values.incharge)];
    custom.forEach(col => {
      names.push(q(col.key));
      params.push(castValue(values[col.key], col.type));
    });
    const ph = params.map((_, i) => '$' + (i + 1));
    await c.query(
      `INSERT INTO vehicle_details (sr, ${names.join(', ')}) ` +
      `VALUES ((SELECT COALESCE(MAX(sr), 0) + 1 FROM vehicle_details), ${ph.join(', ')})`,
      params
    );
    await logEvent(c, 'add', 'Vehicle added', veh + (params[1] ? ' · ' + params[1] : ''));
    return { ok: true };
  });
}

async function updateVehicle(id, values) {
  const veh = normVeh(values.vehicleNo);
  if (!veh) return { error: 'Vehicle No is required.' };
  return tx(async c => {
    const before = await c.query('SELECT vehicle_no FROM vehicle_details WHERE id = $1 FOR UPDATE', [id]);
    if (!before.rowCount) return { error: 'Record not found.' };
    const dup = await c.query('SELECT 1 FROM vehicle_details WHERE vehicle_no = $1 AND id <> $2', [veh, id]);
    if (dup.rowCount) return { error: 'Vehicle ' + veh + ' already exists in another record.' };

    const custom = await customColumns(c);
    const sets = ['vehicle_no = $1', 'driver = $2', 'incharge = $3', 'updated_at = now()'];
    const params = [veh, clean(values.driver), clean(values.incharge)];
    custom.forEach(col => {
      params.push(castValue(values[col.key], col.type));
      sets.push(q(col.key) + ' = $' + params.length);
    });
    params.push(id);
    await c.query(`UPDATE vehicle_details SET ${sets.join(', ')} WHERE id = $${params.length}`, params);

    const old = before.rows[0].vehicle_no;
    await logEvent(c, 'edit', 'Vehicle modified', old === veh ? veh : old + ' → ' + veh);
    return { ok: true };
  });
}

async function deleteVehicle(id) {
  return tx(async c => {
    const r = await c.query('DELETE FROM vehicle_details WHERE id = $1 RETURNING vehicle_no', [id]);
    if (!r.rowCount) return { error: 'Record not found.' };
    // keep Sr No continuous, as the old local version did
    await c.query(
      `WITH r AS (SELECT id, ROW_NUMBER() OVER (ORDER BY sr, id) AS rn FROM vehicle_details)
       UPDATE vehicle_details v SET sr = r.rn FROM r WHERE v.id = r.id AND v.sr <> r.rn`
    );
    await logEvent(c, 'del', 'Vehicle deleted', r.rows[0].vehicle_no);
    return { ok: true };
  });
}

/* ---------- columns ---------- */
// Returns an error message, or null when the column was created.
async function createColumn(c, label, type) {
  label = String(label || '').trim();
  if (!label) return 'Column name is required.';
  if (label.length > 60) return 'Column name is too long (60 characters at most).';
  if (!SQL_TYPE[type]) return 'Unknown column type.';
  if (CORE_LABELS.includes(label.toLowerCase())) return 'A column named "' + label + '" already exists.';

  const existing = await customColumns(c);
  if (existing.some(x => x.label.toLowerCase() === label.toLowerCase())) return 'A column named "' + label + '" already exists.';

  const base = slugBase(label);
  const used = new Set(existing.map(x => x.key));
  let key = base, n = 2;
  while (used.has(key)) key = base.slice(0, 30) + '_' + (n++);

  await c.query(`ALTER TABLE vehicle_details ADD COLUMN ${q(key)} ${SQL_TYPE[type]}`);
  await c.query(
    'INSERT INTO vehicle_columns (key, label, col_type, position) VALUES ($1, $2, $3, (SELECT COALESCE(MAX(position), 0) + 1 FROM vehicle_columns))',
    [key, label, type]
  );
  await logEvent(c, 'col', 'Column added', label + ' (' + type + ')');
  return null;
}

async function addColumn(label, type) {
  return tx(async c => {
    const err = await createColumn(c, label, type);
    return err ? { error: err } : { ok: true };
  });
}

/* ---------- Excel import: all rows in one transaction ---------- */
// payload: { newColumns: [{label}], rows: [{vehicleNo, driver, incharge, extra: {label: value}}] }
async function importVehicles(payload) {
  const newColumns = (payload && payload.newColumns) || [];
  const rows = (payload && payload.rows) || [];
  return tx(async c => {
    for (const nc of newColumns) {
      const err = await createColumn(c, nc.label, 'text');
      if (err && !/already exists/.test(err)) return { error: err };
    }

    const custom = await customColumns(c);
    const byLabel = new Map(custom.map(x => [x.label.toLowerCase(), x]));
    let sr = Number((await c.query('SELECT COALESCE(MAX(sr), 0) AS m FROM vehicle_details')).rows[0].m);
    let added = 0, updated = 0;

    for (const row of rows) {
      const veh = normVeh(row.vehicleNo);
      if (!veh) continue;

      // only fields with a value are written; blank cells never erase data
      const pairs = [['driver', clean(row.driver)], ['incharge', clean(row.incharge)]];
      Object.entries(row.extra || {}).forEach(([label, raw]) => {
        const col = byLabel.get(String(label).trim().toLowerCase());
        if (col) pairs.push([col.key, castValue(raw, col.type)]);
      });
      const usable = pairs.filter(([, v]) => v !== null);

      const found = await c.query('SELECT id FROM vehicle_details WHERE vehicle_no = $1', [veh]);
      if (found.rowCount) {
        if (usable.length) {
          const sets = usable.map(([col], i) => `${q(col)} = $${i + 1}`);
          const params = usable.map(([, v]) => v);
          params.push(found.rows[0].id);
          await c.query(`UPDATE vehicle_details SET ${sets.join(', ')}, updated_at = now() WHERE id = $${params.length}`, params);
        }
        updated++;
      } else {
        sr++;
        const names = ['sr', 'vehicle_no', ...usable.map(([col]) => q(col))];
        const params = [sr, veh, ...usable.map(([, v]) => v)];
        await c.query(
          `INSERT INTO vehicle_details (${names.join(', ')}) VALUES (${params.map((_, i) => '$' + (i + 1)).join(', ')})`,
          params
        );
        added++;
      }
    }

    await logEvent(c, 'up', 'Excel imported', added + ' added, ' + updated + ' updated');
    return { added, updated };
  });
}

async function clearLog() {
  return tx(async c => {
    await c.query('DELETE FROM activity_log');
    return { ok: true };
  });
}

module.exports = {
  close, testConnection, loadAll,
  addVehicle, updateVehicle, deleteVehicle,
  addColumn, importVehicles, clearLog
};

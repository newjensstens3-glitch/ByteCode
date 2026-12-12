const path = require('path');
const fs = require('fs');

let Database = null;
let database = null;
let loadError = null;
let lastDbPath = null;

/**
 * Load better-sqlite3 without killing the process when its native binary is missing
 * or does not match the running Node ABI (e.g. node-v137 = Node 24).
 * Fix: npm rebuild better-sqlite3  ->  docs/troubleshooting-native-modules.md
 */
function loadDriver() {
  if (Database || loadError) return;
  try {
    Database = require('better-sqlite3');
  } catch (err) {
    loadError = err;
    console.error([
      '',
      '  ============================================================',
      '   better-sqlite3 konnte nicht geladen werden',
      '  ============================================================',
      `   Node ${process.version} (ABI ${process.versions.modules}) - ${process.platform}/${process.arch}`,
      '',
      '   Die native Binary fehlt oder passt nicht zur Node-Version.',
      '   Fix (im Ordner dieser Installation bzw. des Projekts):',
      '',
      '       npm rebuild better-sqlite3',
      '',
      '   Danach den Server neu starten.',
      '   Details: docs/troubleshooting-native-modules.md',
      ''
    ].join('\n'));
  }
}

/**
 * Open the database. Throws a readable error instead of a raw bindings stack trace.
 */
function openDatabase() {
  loadDriver();
  if (loadError) {
    const e = new Error(
      `better-sqlite3 native binding for ${process.platform}/${process.arch} on Node ${process.version} ` +
      `(ABI ${process.versions.modules}) could not be loaded. Run "npm rebuild better-sqlite3" and restart. ` +
      `Original error: ${loadError.message}`
    );
    e.cause = loadError;
    e.code = 'SQLITE_BINDING_MISSING';
    throw e;
  }
  if (database) return database;

  const dbPath = path.resolve(process.env.DB_PATH || './data/bytecode.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  database = new Database(dbPath);
  database.pragma('journal_mode = WAL');
  database.pragma('foreign_keys = ON');
  lastDbPath = dbPath;
  console.log(`[DB] Opened ${dbPath}`);

  return database;
}

/**
 * Lazy proxy: the native addon loads on the first query, not on require(),
 * so a missing/mismatched binary no longer aborts the whole process immediately.
 */
const db = new Proxy({}, {
  get(_target, prop) {
    const real = openDatabase();
    const value = real[prop];
    return typeof value === 'function' ? value.bind(real) : value;
  },
  has(_target, prop) {
    return prop in openDatabase();
  }
});

function initializeDatabase() {
  const conn = openDatabase();

  conn.exec(`
    CREATE TABLE IF NOT EXISTS agents (
      id TEXT PRIMARY KEY,
      hostname TEXT,
      os TEXT,
      arch TEXT,
      pid INTEGER,
      api_key TEXT UNIQUE NOT NULL,
      internal_ip TEXT,
      external_ip TEXT,
      last_seen TEXT DEFAULT (datetime('now')),
      first_seen TEXT DEFAULT (datetime('now')),
      status TEXT DEFAULT 'active',
      beacon_interval INTEGER DEFAULT 30,
      metadata TEXT DEFAULT '{}',
      server_pool TEXT DEFAULT '[]'
    );

    CREATE TABLE IF NOT EXISTS tasks (
      id TEXT PRIMARY KEY,
      agent_id TEXT NOT NULL REFERENCES agents(id),
      type TEXT NOT NULL,
      payload TEXT DEFAULT '{}',
      status TEXT DEFAULT 'pending',
      created_at TEXT DEFAULT (datetime('now')),
      picked_at TEXT,
      completed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY,
      task_id TEXT REFERENCES tasks(id),
      agent_id TEXT NOT NULL REFERENCES agents(id),
      output TEXT,
      error TEXT,
      status TEXT DEFAULT 'success',
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS operators (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_tasks_agent_status ON tasks(agent_id, status);
    CREATE INDEX IF NOT EXISTS idx_results_agent ON results(agent_id);
    CREATE INDEX IF NOT EXISTS idx_agents_api_key ON agents(api_key);
  `);

  // Auto-migrate: add columns that may be missing from older databases
  const agentCols = conn.prepare('PRAGMA table_info(agents)').all().map(c => c.name);
  const migrations = [
    ['server_pool', 'ALTER TABLE agents ADD COLUMN server_pool TEXT DEFAULT "[]"'],
    ['internal_ip', 'ALTER TABLE agents ADD COLUMN internal_ip TEXT'],
    ['external_ip', 'ALTER TABLE agents ADD COLUMN external_ip TEXT'],
    ['metadata', 'ALTER TABLE agents ADD COLUMN metadata TEXT DEFAULT "{}"'],
    ['beacon_interval', 'ALTER TABLE agents ADD COLUMN beacon_interval INTEGER DEFAULT 30'],
    ['status', 'ALTER TABLE agents ADD COLUMN status TEXT DEFAULT "active"']
  ];

  for (const [column, sql] of migrations) {
    if (!agentCols.includes(column)) {
      conn.prepare(sql).run();
      console.log(`[DB] Migration: added ${column} column to agents`);
    }
  }

  // Seed default admin if no operators exist
  const count = conn.prepare('SELECT COUNT(*) as count FROM operators').get().count;
  if (count === 0) {
    const bcrypt = require('bcryptjs');
    const { v4: uuidv4 } = require('uuid');
    const username = 'admin';
    const password = 'bytecode';
    const passwordHash = bcrypt.hashSync(password, 10);
    const id = uuidv4();

    conn.prepare('INSERT INTO operators (id, username, password_hash) VALUES (?, ?, ?)')
      .run(id, username, passwordHash);

    console.log('[DB] Seeded default operator: admin / bytecode');
  }

  console.log('[DB] Database initialized successfully');
}

function getDbPath() {
  return lastDbPath || path.resolve(process.env.DB_PATH || './data/bytecode.db');
}

function isDriverAvailable() {
  loadDriver();
  return !loadError;
}

function driverErrorMessage() {
  return loadError ? loadError.message : null;
}

module.exports = { db, initializeDatabase, openDatabase, getDbPath, isDriverAvailable, driverErrorMessage };

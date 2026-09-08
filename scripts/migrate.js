const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PROJECT_ROOT = path.resolve(__dirname, "..");

function readEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return {};
  const env = {};
  const content = fs.readFileSync(filePath, "utf8");
  for (const line of content.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const match = trimmed.match(/^([\w.-]+)\s*=\s*(.*)$/);
    if (match) {
      let val = match[2].trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      env[match[1]] = val;
    }
  }
  return env;
}

function getMergedEnv() {
  const localEnv = readEnvFile(path.join(PROJECT_ROOT, ".env.local"));
  const defaultEnv = readEnvFile(path.join(PROJECT_ROOT, ".env"));
  return { ...defaultEnv, ...localEnv, ...process.env };
}

function hashPassword(password, saltInput) {
  const salt = saltInput || crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

async function migrateSqlite(env) {
  const Database = require("better-sqlite3");
  const dbPath = env.DB_PATH || path.join(PROJECT_ROOT, "radhika.db");
  console.log(`[Migration] Running migrations for SQLite at: ${dbPath}`);

  const db = new Database(dbPath);
  db.pragma("journal_mode = WAL");

  const schemaSqlPath = path.join(PROJECT_ROOT, "db", "migrations", "schema.sql");
  if (!fs.existsSync(schemaSqlPath)) {
    throw new Error(`Schema migration file missing at ${schemaSqlPath}`);
  }

  // SQLite table definitions
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      email TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stock_models (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_no TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stock_colors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      color_name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stock_calibers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caliber_name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stock_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_no TEXT NOT NULL,
      model_id INTEGER NULL,
      product_type TEXT NOT NULL DEFAULT '',
      quantity TEXT NOT NULL,
      description TEXT NULL,
      color TEXT NOT NULL,
      color_id INTEGER NULL,
      caliber TEXT NOT NULL,
      caliber_id INTEGER NULL,
      in_stock INTEGER NOT NULL DEFAULT 1,
      has_dial INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS stock_product_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      imagekit_file_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES stock_products(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS inventory_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      model_no TEXT NOT NULL,
      image_url TEXT NOT NULL,
      storage_type TEXT NOT NULL DEFAULT 'url',
      mime_type TEXT NULL,
      original_file_name TEXT NULL,
      image_blob BLOB NULL,
      checksum_sha256 TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS notes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_number TEXT NOT NULL,
      description TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS activity_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      field TEXT NULL,
      old_value TEXT NULL,
      new_value TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (product_id) REFERENCES stock_products(id) ON DELETE CASCADE
    );
  `);

  // Seed default admin if missing
  const adminCount = db.prepare("SELECT COUNT(*) as count FROM admins").get().count;
  if (adminCount === 0) {
    const adminUser = env.ADMIN_USERNAME || "admin";
    const adminPass = env.ADMIN_PASSWORD || "admin123";
    const passHash = hashPassword(adminPass);
    db.prepare("INSERT INTO admins (username, password_hash) VALUES (?, ?)").run(adminUser, passHash);
    console.log(`[Migration] Seeded default admin user "${adminUser}" into SQLite.`);
  }

  db.close();
  console.log("[Migration] SQLite migration completed successfully!");
}

async function migrateMysql(env) {
  const mysql = require("mysql2/promise");
  console.log(`[Migration] Running migrations for MySQL database "${env.DB_NAME}" on host ${env.DB_HOST}...`);

  const connection = await mysql.createConnection({
    host: env.DB_HOST,
    user: env.DB_USER,
    password: env.DB_PASSWORD,
    database: env.DB_NAME,
    multipleStatements: true,
  });

  const schemaSqlPath = path.join(PROJECT_ROOT, "db", "migrations", "schema.sql");
  const sqlContent = fs.readFileSync(schemaSqlPath, "utf8");

  await connection.query(sqlContent);

  // Check if admin exists
  const [rows] = await connection.query("SELECT COUNT(*) as count FROM admins");
  const count = Number(rows[0]?.count || 0);

  if (count === 0) {
    const adminUser = env.ADMIN_USERNAME || "admin";
    const adminPass = env.ADMIN_PASSWORD || "admin123";
    const passHash = hashPassword(adminPass);
    await connection.query("INSERT INTO admins (username, password_hash) VALUES (?, ?)", [adminUser, passHash]);
    console.log(`[Migration] Seeded default admin user "${adminUser}" into MySQL.`);
  }

  await connection.end();
  console.log("[Migration] MySQL migration completed successfully!");
}

async function main() {
  const env = getMergedEnv();
  const isMysql = Boolean(env.DB_HOST && env.DB_HOST.trim());

  try {
    if (isMysql) {
      await migrateMysql(env);
    } else {
      await migrateSqlite(env);
    }
  } catch (err) {
    console.error("[Migration Error]:", err);
    process.exit(1);
  }
}

main();

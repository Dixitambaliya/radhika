import Database from "better-sqlite3";
import path from "path";
import fs from "fs";

let dbPath: string;

// In production Electron, DB_PATH is passed directly by electron-main.js so both
// processes always agree on the exact file location.
if (process.env.DB_PATH) {
  dbPath = process.env.DB_PATH;
} else if (process.env.APPDATA) {
  const appData = path.join(process.env.APPDATA, "RadhikaInventory");
  if (!fs.existsSync(appData)) {
    fs.mkdirSync(appData, { recursive: true });
  }
  dbPath = path.join(appData, "radhika.db");
} else {
  dbPath = path.join(process.cwd(), "radhika.db");
}

console.log(`Using SQLite database at: ${dbPath}`);
if (!fs.existsSync(dbPath)) {
  console.warn(`WARNING: Database file does not exist at ${dbPath}`);
} else {
  const stats = fs.statSync(dbPath);
  console.log(`Database file exists. Size: ${stats.size} bytes`);
}

let sqlite: Database.Database;
try {
  sqlite = new Database(dbPath, { verbose: console.log });
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("synchronous = NORMAL");
  sqlite.function("REGEXP", { deterministic: true }, (pattern: unknown, value: unknown) => {
    try {
      return new RegExp(String(pattern)).test(String(value ?? "")) ? 1 : 0;
    } catch {
      return 0;
    }
  });
  console.log("Successfully opened SQLite database.");
} catch (err) {
  console.error(`FAILED to open SQLite database at ${dbPath}:`, err);
  // Throwing here will likely crash the Next.js process or cause 500 errors on all API routes
  throw err;
}

type QueryResultRow = Record<string, unknown>;

function normalizeWhitespace(sql: string): string {
  return sql.replace(/\s+/g, " ").trim();
}

function quoteSqlString(value: string): string {
  return `'${value.replace(/'/g, "''")}'`;
}

function getSqliteTableInfo(tableName: string): Array<{ name: string }> {
  const pragmaSql = `PRAGMA table_info(${quoteSqlString(tableName)})`;
  return sqlite.prepare(pragmaSql).all() as Array<{ name: string }>;
}

function getSqliteForeignKeys(tableName: string): Array<{ from: string; table: string }> {
  const pragmaSql = `PRAGMA foreign_key_list(${quoteSqlString(tableName)})`;
  return sqlite.prepare(pragmaSql).all() as Array<{ from: string; table: string }>;
}

function getSqliteIndexes(
  tableName: string,
): Array<{ Key_name: string; Non_unique: number; Column_name: string }> {
  const indexListSql = `PRAGMA index_list(${quoteSqlString(tableName)})`;
  const indexes = sqlite.prepare(indexListSql).all() as Array<{ name: string; unique: number }>;
  const rows: Array<{ Key_name: string; Non_unique: number; Column_name: string }> = [];

  for (const index of indexes) {
    const indexInfoSql = `PRAGMA index_info(${quoteSqlString(index.name)})`;
    const columns = sqlite.prepare(indexInfoSql).all() as Array<{ name: string }>;

    for (const column of columns) {
      rows.push({
        Key_name: index.name,
        Non_unique: index.unique ? 0 : 1,
        Column_name: column.name,
      });
    }
  }

  return rows;
}

function handleSpecialQuery(sql: string, params: any[]): QueryResultRow[] | null {
  const normalizedSql = normalizeWhitespace(sql);

  if (/^SELECT GET_LOCK\(\?, \?\) AS lockStatus$/i.test(normalizedSql)) {
    return [{ lockStatus: 1 }];
  }

  if (/^SELECT RELEASE_LOCK\(\?\) AS released$/i.test(normalizedSql)) {
    return [{ released: 1 }];
  }

  if (/FROM information_schema\.TABLES/i.test(normalizedSql)) {
    const tableName = String(params[0] ?? "");
    const result = sqlite
      .prepare("SELECT COUNT(*) AS count FROM sqlite_master WHERE type = 'table' AND name = ?")
      .all(tableName) as QueryResultRow[];
    return result;
  }

  if (/FROM information_schema\.COLUMNS/i.test(normalizedSql)) {
    const tableName = String(params[0] ?? "");
    const columnName = String(params[1] ?? "");
    const count = getSqliteTableInfo(tableName).filter((column) => column.name === columnName).length;
    return [{ count }];
  }

  if (/FROM information_schema\.KEY_COLUMN_USAGE/i.test(normalizedSql)) {
    const tableName = String(params[0] ?? "");
    const columnName = String(params[1] ?? "");
    const referencedTable = String(params[2] ?? "");
    const count = getSqliteForeignKeys(tableName).filter(
      (row) => row.from === columnName && row.table === referencedTable,
    ).length;
    return [{ count }];
  }

  if (/^SHOW INDEX FROM /i.test(normalizedSql)) {
    const match = normalizedSql.match(/^SHOW INDEX FROM ([^\s]+)(?: WHERE (.+))?$/i);
    if (!match) {
      return [];
    }

    const tableName = match[1].replace(/[`"'"]/g, "");
    const whereClause = match[2] ?? "";
    const columnMatch = whereClause.match(/Column_name = '([^']+)'/i);
    const uniqueOnly = /Non_unique = 0/i.test(whereClause);
    const filtered = getSqliteIndexes(tableName).filter((row) => {
      if (columnMatch && row.Column_name !== columnMatch[1]) {
        return false;
      }

      if (uniqueOnly && row.Non_unique !== 0) {
        return false;
      }

      return true;
    });

    return filtered;
  }

  return null;
}

function translateSqlForSqlite(sql: string): string {
  return sql
    .replace(/INSERT IGNORE/gi, "INSERT OR IGNORE")
    .replace(/BIGINT UNSIGNED NOT NULL AUTO_INCREMENT/gi, "INTEGER PRIMARY KEY AUTOINCREMENT")
    .replace(/BIGINT UNSIGNED/gi, "INTEGER")
    .replace(/TINYINT\(1\)/gi, "INTEGER")
    .replace(/LONGBLOB/gi, "BLOB")
    .replace(/DECIMAL\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, "REAL")
    .replace(/ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci/gi, "")
    .replace(/UNIQUE KEY \w+ \((.*?)\)/gi, "UNIQUE ($1)")
    .replace(/\s*PRIMARY KEY\s*\(\s*id\s*\),?/gi, "")
    .replace(/,\s*KEY \w+ \((.*?)\)/gi, "")
    .replace(/AUTO_INCREMENT/gi, "AUTOINCREMENT")
    .replace(/TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP/gi, "DATETIME DEFAULT CURRENT_TIMESTAMP")
    .replace(/ON UPDATE CURRENT_TIMESTAMP/gi, "")
    .replace(/\s+AFTER\s+[A-Za-z_][A-Za-z0-9_]*/gi, "")
    .replace(
      /ALTER TABLE\s+([^\s]+)\s+ADD INDEX\s+([`"A-Za-z0-9_]+)\s+\(([^)]+)\)/gi,
      "CREATE INDEX IF NOT EXISTS $2 ON $1 ($3)",
    )
    .replace(/ALTER TABLE\s+([^\s]+)\s+DROP INDEX\s+([`"A-Za-z0-9_]+)/gi, "DROP INDEX IF EXISTS $2")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*\)/g, "\n)")
    .trim();
}

// Compatibility layer for mysql2/promise
export const sqliteDriver = {
  async query<T = any>(sql: string, params: any[] = []): Promise<[T, any]> {
    const specialRows = handleSpecialQuery(sql, params);
    if (specialRows) {
      return [specialRows as unknown as T, null];
    }

    const normalizedSql = normalizeWhitespace(sql);

    if (/^ALTER TABLE .+ ADD CONSTRAINT .+ FOREIGN KEY /i.test(normalizedSql)) {
      return [{ affectedRows: 0, insertId: 0 } as unknown as T, null];
    }

    const sqliteSql = translateSqlForSqlite(sql);
    const statementType = sqliteSql.toUpperCase();

    if (
      statementType.startsWith("SELECT") ||
      statementType.startsWith("SHOW") ||
      statementType.startsWith("PRAGMA")
    ) {
      const rows = sqlite.prepare(sqliteSql).all(...params);
      return [rows as unknown as T, null];
    } else {
      const result = sqlite.prepare(sqliteSql).run(...params);
      return [{ 
        insertId: result.lastInsertRowid, 
        affectedRows: result.changes 
      } as unknown as T, null];
    }
  },

  async getConnection() {
    return {
      query: this.query.bind(this) as <T = any>(sql: string, params?: any[]) => Promise<[T, any]>,
      beginTransaction: async () => { sqlite.prepare("BEGIN TRANSACTION").run(); },
      commit: async () => { sqlite.prepare("COMMIT").run(); },
      rollback: async () => { sqlite.prepare("ROLLBACK").run(); },
      release: () => {}, // Connection pooling is not needed for SQLite
    };
  },

  async beginTransaction() {
     sqlite.prepare("BEGIN TRANSACTION").run();
  },

  async commit() {
     sqlite.prepare("COMMIT").run();
  },

  async rollback() {
     sqlite.prepare("ROLLBACK").run();
  }
};

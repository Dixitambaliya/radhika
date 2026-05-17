import Database from "better-sqlite3";
import fs from "fs";
import path from "path";

function getDefaultProjectDbPath(): string {
  return path.join(process.cwd(), "radhika.db");
}

function quoteIdentifier(value: string): string {
  return `\`${value.replace(/`/g, "``")}\``;
}

function normalizeColumnList(value: string): string {
  return value
    .split(",")
    .map((column) => column.trim())
    .filter(Boolean)
    .join(", ");
}

function collectAlterMetadata(sql: string): {
  primaryKeyTables: Set<string>;
  autoIncrementTables: Set<string>;
  indexStatements: string[];
} {
  const primaryKeyTables = new Set<string>();
  const autoIncrementTables = new Set<string>();
  const indexStatements: string[] = [];
  const seenIndexes = new Set<string>();
  const alterTablePattern = /ALTER TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+([\s\S]*?);/gi;

  for (const match of sql.matchAll(alterTablePattern)) {
    const tableName = match[1];
    const alterBody = match[2];

    if (/ADD PRIMARY KEY\s*\(\s*[`"]?id[`"]?\s*\)/i.test(alterBody)) {
      primaryKeyTables.add(tableName);
    }

    if (/MODIFY\s+[`"]?id[`"]?\s+[^;]*AUTO_INCREMENT/i.test(alterBody)) {
      autoIncrementTables.add(tableName);
    }

    const keyPattern = /ADD\s+(UNIQUE\s+)?KEY\s+[`"]?([A-Za-z0-9_]+)[`"]?\s*\(([^)]+)\)/gi;
    for (const keyMatch of alterBody.matchAll(keyPattern)) {
      const isUnique = Boolean(keyMatch[1]);
      const indexName = keyMatch[2];
      const columns = normalizeColumnList(keyMatch[3]);
      const normalizedKey = `${tableName}:${indexName}`;

      if (seenIndexes.has(normalizedKey)) {
        continue;
      }

      seenIndexes.add(normalizedKey);
      indexStatements.push(
        `CREATE ${isUnique ? "UNIQUE " : ""}INDEX IF NOT EXISTS ${quoteIdentifier(indexName)} ON ${quoteIdentifier(tableName)} (${columns});`,
      );
    }
  }

  return {
    primaryKeyTables,
    autoIncrementTables,
    indexStatements,
  };
}

function rewriteCreateTableStatements(
  sql: string,
  primaryKeyTables: Set<string>,
  autoIncrementTables: Set<string>,
): string {
  return sql.replace(
    /CREATE TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s*\(([\s\S]*?)\)\s*ENGINE=[^;]+;/gi,
    (_fullStatement, tableName: string, tableBody: string) => {
      let nextBody = tableBody;

      if (autoIncrementTables.has(tableName)) {
        nextBody = nextBody.replace(
          /(^|\n)\s*[`"]id[`"]\s+[^,\n]+/i,
          "$1  `id` INTEGER PRIMARY KEY AUTOINCREMENT",
        );
      } else if (primaryKeyTables.has(tableName)) {
        nextBody = nextBody.replace(
          /(^|\n)\s*[`"]id[`"]\s+[^,\n]+/i,
          "$1  `id` INTEGER PRIMARY KEY",
        );
      }

      nextBody = nextBody
        .replace(/,\s*PRIMARY KEY\s*\(\s*[`"]?id[`"]?\s*\)/gi, "")
        .replace(/,\s*(UNIQUE\s+KEY|KEY)\s+[`"]?[^(`"]+[`"]?\s*\([^)]+\)/gi, "")
        .replace(/,\s*CONSTRAINT\s+[`"]?[^`"]+[`"]?\s+FOREIGN KEY\s*\([^)]+\)\s*REFERENCES\s+[`"]?[^`"]+[`"]?\s*\([^)]+\)(?:\s+ON DELETE\s+\w+)?(?:\s+ON UPDATE\s+\w+)?/gi, "")
        .replace(/\s+GENERATED ALWAYS AS\s*\([\s\S]*?\)\s*STORED/gi, "")
        .replace(/,\s*,/g, ",")
        .replace(/,\s*\n\s*\)/g, "\n)");

      return `CREATE TABLE \`${tableName}\` (${nextBody}\n);`;
    },
  );
}

function translateSqlForSqlite(sql: string): string {
  const { primaryKeyTables, autoIncrementTables, indexStatements } = collectAlterMetadata(sql);
  let nextSql = rewriteCreateTableStatements(sql, primaryKeyTables, autoIncrementTables);

  nextSql = nextSql
    .replace(/\r\n/g, "\n")
    .replace(/\/\*![\s\S]*?\*\/\s*;/g, "")
    .replace(/^--.*$/gm, "")
    .replace(/^SET\s+SQL_MODE\s*=.*;$/gim, "")
    .replace(/^SET\s+time_zone\s*=.*;$/gim, "")
    .replace(/^START TRANSACTION;$/gim, "BEGIN TRANSACTION;")
    .replace(/^COMMIT;$/gim, "COMMIT;")
    .replace(/^LOCK TABLES.*;$/gim, "")
    .replace(/^UNLOCK TABLES;$/gim, "")
    .replace(/INSERT IGNORE/gi, "INSERT OR IGNORE")
    .replace(/\btinyint\s*\(\s*1\s*\)/gi, "INTEGER")
    .replace(/\bbigint\s+UNSIGNED\b/gi, "INTEGER")
    .replace(/\bbigint\b/gi, "INTEGER")
    .replace(/\bint\s*\(\s*\d+\s*\)\s+UNSIGNED\b/gi, "INTEGER")
    .replace(/\bint\s*\(\s*\d+\s*\)\b/gi, "INTEGER")
    .replace(/\bint\s+UNSIGNED\b/gi, "INTEGER")
    .replace(/\bint\b/gi, "INTEGER")
    .replace(/\bdouble\b/gi, "REAL")
    .replace(/\bdecimal\s*\(\s*\d+\s*,\s*\d+\s*\)/gi, "REAL")
    .replace(/\blongblob\b/gi, "BLOB")
    .replace(/\blongtext\b/gi, "TEXT")
    .replace(/\bvarchar\s*\(\s*\d+\s*\)/gi, "TEXT")
    .replace(/\bchar\s*\(\s*\d+\s*\)/gi, "TEXT")
    .replace(/\btimestamp\b/gi, "DATETIME")
    .replace(/COLLATE\s+\w+/gi, "")
    .replace(/CHARACTER SET\s+\w+/gi, "")
    .replace(/\bUNSIGNED\b/gi, "")
    .replace(/DEFAULT current_timestamp\(\)/gi, "DEFAULT CURRENT_TIMESTAMP")
    .replace(/ON UPDATE CURRENT_TIMESTAMP/gi, "")
    .replace(
      /ALTER TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+ADD CONSTRAINT[\s\S]*?;/gi,
      "",
    )
    .replace(
      /ALTER TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+ADD PRIMARY KEY[\s\S]*?;/gi,
      "",
    )
    .replace(
      /ALTER TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+ADD KEY[\s\S]*?;/gi,
      "",
    )
    .replace(
      /ALTER TABLE\s+[`"]?([A-Za-z0-9_]+)[`"]?\s+MODIFY[\s\S]*?;/gi,
      "",
    )
    .replace(/AUTO_INCREMENT=\d+/gi, "")
    .replace(/,\s*,/g, ",")
    .replace(/,\s*\)/g, "\n)")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (indexStatements.length) {
    nextSql = `${nextSql}\n\n${indexStatements.join("\n")}`;
  }

  return nextSql;
}

function splitSqlStatements(sql: string): string[] {
  const statements: string[] = [];
  let current = "";
  let inSingleQuote = false;
  let inDoubleQuote = false;
  let inBacktick = false;
  let escaped = false;

  for (let index = 0; index < sql.length; index += 1) {
    const char = sql[index];
    current += char;

    if (escaped) {
      escaped = false;
      continue;
    }

    if (char === "\\") {
      escaped = true;
      continue;
    }

    if (!inDoubleQuote && !inBacktick && char === "'") {
      inSingleQuote = !inSingleQuote;
      continue;
    }

    if (!inSingleQuote && !inBacktick && char === "\"") {
      inDoubleQuote = !inDoubleQuote;
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && char === "`") {
      inBacktick = !inBacktick;
      continue;
    }

    if (!inSingleQuote && !inDoubleQuote && !inBacktick && char === ";") {
      const statement = current.trim();
      if (statement) {
        statements.push(statement);
      }
      current = "";
    }
  }

  const tail = current.trim();
  if (tail) {
    statements.push(tail);
  }

  return statements;
}

function removeSidecarFiles(sqlitePath: string): void {
  for (const suffix of ["-wal", "-shm"]) {
    const sidecarPath = `${sqlitePath}${suffix}`;
    if (fs.existsSync(sidecarPath)) {
      fs.unlinkSync(sidecarPath);
    }
  }
}

function backupExistingDatabase(sqlitePath: string): string | null {
  if (!fs.existsSync(sqlitePath)) {
    return null;
  }

  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupPath = `${sqlitePath}.bak-${timestamp}`;
  fs.copyFileSync(sqlitePath, backupPath);
  return backupPath;
}

function importSqlDump(sqlFilePath: string, sqlitePath: string): void {
  if (!fs.existsSync(sqlFilePath)) {
    throw new Error(`SQL file not found at ${sqlFilePath}`);
  }

  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });

  const backupPath = backupExistingDatabase(sqlitePath);
  removeSidecarFiles(sqlitePath);
  if (fs.existsSync(sqlitePath)) {
    fs.unlinkSync(sqlitePath);
  }

  console.log(`Reading SQL dump from ${sqlFilePath}`);
  const rawSql = fs.readFileSync(sqlFilePath, "utf8");

  console.log("Translating MySQL dump to SQLite-compatible SQL...");
  const translatedSql = translateSqlForSqlite(rawSql);
  const statements = splitSqlStatements(translatedSql);

  const database = new Database(sqlitePath);

  try {
    database.pragma("journal_mode = WAL");
    database.exec("BEGIN TRANSACTION");

    let executed = 0;
    for (const statement of statements) {
      const normalized = statement.trim().toUpperCase();
      if (!normalized || normalized === "BEGIN TRANSACTION;" || normalized === "COMMIT;") {
        continue;
      }

      database.exec(statement);
      executed += 1;
    }

    database.exec("COMMIT");
    console.log(`Import complete. Executed ${executed} SQL statements.`);

    const tables = database
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name")
      .all() as Array<{ name: string }>;

    console.log(`Imported ${tables.length} tables: ${tables.map((row) => row.name).join(", ")}`);
    if (backupPath) {
      console.log(`Backup created at ${backupPath}`);
    }
  } catch (error) {
    try {
      database.exec("ROLLBACK");
    } catch {
      // Ignore rollback failures after a broken transaction.
    }

    throw error;
  } finally {
    database.close();
  }
}

function main(): void {
  const sqlFilePath = path.resolve(process.argv[2] || path.join(process.cwd(), "radhika (1).sql"));
  const sqlitePath = path.resolve(process.argv[3] || getDefaultProjectDbPath());

  console.log(`Target SQLite DB: ${sqlitePath}`);
  importSqlDump(sqlFilePath, sqlitePath);
}

main();

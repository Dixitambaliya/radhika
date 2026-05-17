import mysql from "mysql2/promise";
import Database from "better-sqlite3";
import dotenv from "dotenv";
import path from "path";
import fs from "fs";

dotenv.config({ path: ".env.local" });

const DB_CONFIG = {
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
};

const tables = [
  "stock_models",
  "stock_colors",
  "stock_calibers",
  "stock_products",
  "stock_product_images",
  "inventory_images",
  "activity_logs"
];

async function main() {
  const sqlitePath = path.join(process.cwd(), "radhika.db");
  if (fs.existsSync(sqlitePath)) {
    fs.unlinkSync(sqlitePath);
  }
  
  const sqlite = new Database(sqlitePath);
  const mysqlConn = await mysql.createConnection(DB_CONFIG);

  console.log("Exporting MySQL data to SQLite...");

  for (const table of tables) {
    console.log(`Processing table: ${table}`);
    
    // Get data from MySQL
    const [rows]: any = await mysqlConn.query(`SELECT * FROM ${table}`);
    if (rows.length === 0) {
      console.log(`  Table ${table} is empty. Skipping.`);
      continue;
    }

    const columns = Object.keys(rows[0]);
    const placeholders = columns.map(() => "?").join(",");
    const insertSql = `INSERT INTO ${table} (${columns.join(",")}) VALUES (${placeholders})`;

    // Use specific SQLite types for better performance/compatibility
    // ID will be INTEGER PRIMARY KEY to support lastInsertRowid
    const createSql = `CREATE TABLE IF NOT EXISTS ${table} (${columns.map(c => {
        if (c === "id") return "id INTEGER PRIMARY KEY";
        return `${c} TEXT`;
    }).join(",")})`;
    
    sqlite.prepare(createSql).run();

    const insert = sqlite.prepare(insertSql);
    const transaction = sqlite.transaction((data) => {
      for (const row of data) {
        const values = columns.map(c => {
            const val = row[c];
            if (val === null || val === undefined) return null;
            if (typeof val === "object") return JSON.stringify(val); // Handle dates/arrays
            return val;
        });
        insert.run(...values);
      }
    });

    transaction(rows);
    console.log(`  Inserted ${rows.length} rows into ${table}.`);
  }

  console.log(`\nExport complete! Local SQLite DB created at ${sqlitePath}`);
  await mysqlConn.end();
  sqlite.close();
}

main().catch(console.error);

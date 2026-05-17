import Database from "better-sqlite3";

const db = new Database("radhika.db");

const tables = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
console.log("Tables found:", tables.map(t => (t as any).name).join(", "));

for (const tableRow of tables) {
    const table = (tableRow as any).name;
    try {
        const count = db.prepare(`SELECT COUNT(*) as count FROM "${table}"`).get() as any;
        console.log(`Table ${table}: ${count.count} rows`);
    } catch (e) {
        console.log(`Table ${table}: Could not get count`);
    }
}

db.close();

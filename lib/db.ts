import mysql from "mysql2/promise";
import { sqliteDriver } from "./sqlite-driver";
import { DbInterface } from "./db-types";

// Check if we are running in the Next.js standalone server environment,
// where we might want to favor the local SQLite file.
const isLocalDB = process.env.ELECTRON_RUN_AS_NODE === "1" || !process.env.DB_HOST;

export const db: DbInterface = (isLocalDB 
  ? sqliteDriver 
  : mysql.createPool({
      host: process.env.DB_HOST,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      database: process.env.DB_NAME,
      waitForConnections: true,
      connectionLimit: 10,
    })) as unknown as DbInterface;

import crypto from "crypto";
import { db } from "@/lib/db";
import { buildAdminsSql } from "@/db/schema/admins";

export const ADMINS_TABLE = "admins";

export type AdminUserRow = {
  id: number;
  username: string;
  password_hash: string;
  email?: string | null;
  created_at?: string;
  updated_at?: string;
};

export function hashPassword(password: string, saltInput?: string): string {
  const salt = saltInput || crypto.randomBytes(16).toString("hex");
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;

  // Support legacy plain text or simple sha256 if present
  if (!storedHash.includes(":")) {
    const plainMatch = crypto.timingSafeEqual(Buffer.from(password), Buffer.from(storedHash));
    if (plainMatch) return true;

    const sha256 = crypto.createHash("sha256").update(password).digest("hex");
    return crypto.timingSafeEqual(Buffer.from(sha256), Buffer.from(storedHash));
  }

  const [salt, expectedHash] = storedHash.split(":");
  if (!salt || !expectedHash) return false;

  const actualHash = crypto.pbkdf2Sync(password, salt, 100000, 64, "sha512").toString("hex");

  const expectedBuffer = Buffer.from(expectedHash, "hex");
  const actualBuffer = Buffer.from(actualHash, "hex");

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }

  return crypto.timingSafeEqual(expectedBuffer, actualBuffer);
}

let adminsSchemaPromise: Promise<void> | null = null;

export async function ensureAdminsTableExist(): Promise<void> {
  if (adminsSchemaPromise) {
    return adminsSchemaPromise;
  }

  adminsSchemaPromise = (async () => {
    try {
      const connection = await db.getConnection();
      try {
        await connection.query(buildAdminsSql(ADMINS_TABLE));

        // Check if admins table has any records
        const [rows] = await connection.query(`SELECT COUNT(*) as count FROM ${ADMINS_TABLE}`);
        const count = Number((rows as any)?.[0]?.count ?? (rows as any)?.[0]?.["COUNT(*)"] ?? 0);

        if (count === 0) {
          const defaultUsername = process.env.ADMIN_USERNAME?.trim() || "admin";
          const defaultPassword = process.env.ADMIN_PASSWORD || "admin123";
          const hashed = hashPassword(defaultPassword);

          await connection.query(
            `INSERT INTO ${ADMINS_TABLE} (username, password_hash) VALUES (?, ?)`,
            [defaultUsername, hashed]
          );
          console.log(`Initialized ${ADMINS_TABLE} table with default admin user "${defaultUsername}".`);
        }
      } finally {
        connection.release();
      }
    } catch (err) {
      console.error("Failed to ensure admins table existence:", err);
      adminsSchemaPromise = null;
      throw err;
    }
  })();

  return adminsSchemaPromise;
}

export async function findAdminByUsername(username: string): Promise<AdminUserRow | null> {
  await ensureAdminsTableExist();
  const connection = await db.getConnection();
  try {
    const [rows] = await connection.query(
      `SELECT id, username, password_hash, email, created_at, updated_at FROM ${ADMINS_TABLE} WHERE username = ? LIMIT 1`,
      [username.trim()]
    );
    const resultList = rows as AdminUserRow[];
    return resultList.length > 0 ? resultList[0] : null;
  } finally {
    connection.release();
  }
}

export async function createAdmin(
  username: string,
  password: string,
  email?: string
): Promise<{ id: number; username: string }> {
  await ensureAdminsTableExist();
  const connection = await db.getConnection();
  try {
    const hashedPassword = hashPassword(password);
    const [result] = await connection.query(
      `INSERT INTO ${ADMINS_TABLE} (username, password_hash, email) VALUES (?, ?, ?)`,
      [username.trim(), hashedPassword, email?.trim() || null]
    );
    const insertId = (result as any)?.insertId || 0;
    return { id: insertId, username: username.trim() };
  } finally {
    connection.release();
  }
}

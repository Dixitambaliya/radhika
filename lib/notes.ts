import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "@/lib/db";
import { ensureInventorySchema, listInventoryModels } from "@/lib/inventory";

export const NOTES_TABLE = "notes";

type NoteRow = RowDataPacket & {
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
};

let notesSchemaReady = false;
let notesSchemaPromise: Promise<void> | null = null;

function sanitizeText(value: unknown, maxLength: number): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

export function validateNotePayload(payload: unknown):
  | {
      ok: true;
      data: { modelNumber: string; description: string };
    }
  | { ok: false; error: string } {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const row = payload as Record<string, unknown>;
  const modelNumber = sanitizeText(row.modelNumber, 120);
  const description = sanitizeText(row.description, 5000);

  if (!modelNumber) {
    return { ok: false, error: "modelNumber is required." };
  }

  if (description.length < 5) {
    return { ok: false, error: "description must be at least 5 characters." };
  }

  if (description.length > 5000) {
    return { ok: false, error: "description must be at most 5000 characters." };
  }

  return {
    ok: true,
    data: {
      modelNumber,
      description,
    },
  };
}

export async function ensureNotesSchema(): Promise<void> {
  if (notesSchemaReady) {
    return;
  }

  if (notesSchemaPromise) {
    await notesSchemaPromise;
    return;
  }

  notesSchemaPromise = (async () => {
    await ensureInventorySchema();
    await db.query(`
      CREATE TABLE IF NOT EXISTS ${NOTES_TABLE} (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
        model_number VARCHAR(120) NOT NULL,
        description TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        KEY idx_${NOTES_TABLE}_model_number (model_number),
        KEY idx_${NOTES_TABLE}_created_at (created_at)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);
    notesSchemaReady = true;
  })();

  try {
    await notesSchemaPromise;
  } finally {
    notesSchemaPromise = null;
  }
}

export async function createNote(modelNumber: string, description: string): Promise<{
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
}> {
  await ensureNotesSchema();

  const models = await listInventoryModels();
  const modelExists = models.some((model) => model.modelNo === modelNumber);
  if (!modelExists) {
    throw new Error("Model number does not exist.");
  }

  const [insertResult] = await db.query<ResultSetHeader>(
    `INSERT INTO ${NOTES_TABLE} (model_number, description)
     VALUES (?, ?)`,
    [modelNumber, description],
  );

  const [rows] = await db.query<NoteRow[]>(
    `SELECT
        id,
        model_number AS modelNumber,
        description,
        created_at AS createdAt
     FROM ${NOTES_TABLE}
     WHERE id = ?`,
    [insertResult.insertId],
  );

  if (!rows.length) {
    throw new Error("Failed to save note.");
  }

  return rows[0];
}

export async function updateNote(
  id: number,
  modelNumber: string,
  description: string,
): Promise<{
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
} | null> {
  await ensureNotesSchema();

  const models = await listInventoryModels();
  const modelExists = models.some((model) => model.modelNo === modelNumber);
  if (!modelExists) {
    throw new Error("Model number does not exist.");
  }

  const [updateResult] = await db.query<ResultSetHeader>(
    `UPDATE ${NOTES_TABLE}
     SET model_number = ?, description = ?
     WHERE id = ?`,
    [modelNumber, description, id],
  );

  if (updateResult.affectedRows === 0) {
    return null;
  }

  const [rows] = await db.query<NoteRow[]>(
    `SELECT
        id,
        model_number AS modelNumber,
        description,
        created_at AS createdAt
     FROM ${NOTES_TABLE}
     WHERE id = ?`,
    [id],
  );

  return rows[0] ?? null;
}

export async function deleteNote(id: number): Promise<boolean> {
  await ensureNotesSchema();

  const [result] = await db.query<ResultSetHeader>(
    `DELETE FROM ${NOTES_TABLE} WHERE id = ?`,
    [id],
  );

  return result.affectedRows > 0;
}

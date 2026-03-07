import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { db } from "@/lib/db";

export const PRODUCTS_TABLE = "stock_products";
export const PRODUCT_IMAGES_TABLE = "stock_product_images";
export const PRODUCT_MODELS_TABLE = "stock_models";

export interface ProductImageInput {
  imageUrl: string;
  fileId: string;
}

export interface ProductInput {
  modelId: number | null;
  modelNo: string;
  type: string;
  quantity: string;
  description: string;
  color: string;
  caliber: string;
  inStock: boolean;
  images: ProductImageInput[];
}

type ParseResult =
  | { ok: true; data: ProductInput }
  | { ok: false; error: string };

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

export const PRODUCT_SELECT_SQL = `
  SELECT
    id,
    model_id AS modelId,
    model_no AS modelNo,
    product_type AS type,
    quantity,
    description,
    color,
    caliber,
    in_stock AS inStock,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM ${PRODUCTS_TABLE}
`;

type IndexRow = RowDataPacket & {
  Key_name: string;
  Non_unique: number;
  Column_name: string;
};

type InformationSchemaCountRow = RowDataPacket & {
  count: number;
};

type ModelLookupRow = RowDataPacket & {
  id: number;
  modelNo: string;
};

function asPositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }

  const text = asText(value);
  if (!text) {
    return null;
  }

  const parsed = Number.parseInt(text, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

function asSqlIdentifier(identifier: string): string {
  return `\`${identifier.replace(/`/g, "``")}\``;
}

async function hasColumn(
  connection: PoolConnection,
  table: string,
  column: string,
): Promise<boolean> {
  const [rows] = await connection.query<InformationSchemaCountRow[]>(
    `SELECT COUNT(*) AS count
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [table, column],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

async function hasForeignKey(
  connection: PoolConnection,
  table: string,
  column: string,
  referencedTable: string,
): Promise<boolean> {
  const [rows] = await connection.query<InformationSchemaCountRow[]>(
    `SELECT COUNT(*) AS count
     FROM information_schema.KEY_COLUMN_USAGE
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?
       AND REFERENCED_TABLE_NAME = ?`,
    [table, column, referencedTable],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

async function ensureModelIdIndexAndForeignKey(connection: PoolConnection): Promise<void> {
  const [modelIdIndexes] = await connection.query<IndexRow[]>(
    `SHOW INDEX FROM ${PRODUCTS_TABLE} WHERE Column_name = 'model_id'`,
  );

  if (!modelIdIndexes.length) {
    await connection.query(
      `ALTER TABLE ${PRODUCTS_TABLE}
       ADD INDEX idx_${PRODUCTS_TABLE}_model_id (model_id)`,
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "model_id", PRODUCT_MODELS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        `ALTER TABLE ${PRODUCTS_TABLE}
         ADD CONSTRAINT fk_${PRODUCTS_TABLE}_model_id
         FOREIGN KEY (model_id) REFERENCES ${PRODUCT_MODELS_TABLE}(id)
         ON UPDATE CASCADE
         ON DELETE RESTRICT`,
      );
    } catch (error) {
      console.error("Failed adding model_id foreign key; continuing.", error);
    }
  }
}

export async function ensureProductSchema(): Promise<void> {
  if (schemaReady) {
    return;
  }

  if (schemaPromise) {
    await schemaPromise;
    return;
  }

  schemaPromise = (async () => {
    const connection = await db.getConnection();

    try {
      await connection.beginTransaction();

      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${PRODUCT_MODELS_TABLE} (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          model_no VARCHAR(120) NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_${PRODUCT_MODELS_TABLE}_model_no (model_no)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${PRODUCTS_TABLE} (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          model_no VARCHAR(120) NOT NULL,
          model_id BIGINT UNSIGNED NULL,
          product_type VARCHAR(120) NOT NULL DEFAULT '',
          quantity VARCHAR(255) NOT NULL,
          description TEXT NULL,
          color VARCHAR(120) NOT NULL,
          caliber VARCHAR(120) NOT NULL,
          in_stock TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_${PRODUCTS_TABLE}_model_no (model_no),
          KEY idx_${PRODUCTS_TABLE}_model_id (model_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${PRODUCT_IMAGES_TABLE} (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          product_id BIGINT UNSIGNED NOT NULL,
          image_url TEXT NOT NULL,
          imagekit_file_id VARCHAR(255) NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_${PRODUCT_IMAGES_TABLE}_product_id (product_id),
          CONSTRAINT fk_${PRODUCT_IMAGES_TABLE}_product_id
            FOREIGN KEY (product_id) REFERENCES ${PRODUCTS_TABLE}(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      const modelIdExists = await hasColumn(connection, PRODUCTS_TABLE, "model_id");
      if (!modelIdExists) {
        await connection.query(
          `ALTER TABLE ${PRODUCTS_TABLE}
           ADD COLUMN model_id BIGINT UNSIGNED NULL AFTER model_no`,
        );
      }

      const productTypeExists = await hasColumn(connection, PRODUCTS_TABLE, "product_type");
      if (!productTypeExists) {
        await connection.query(
          `ALTER TABLE ${PRODUCTS_TABLE}
           ADD COLUMN product_type VARCHAR(120) NOT NULL DEFAULT '' AFTER model_id`,
        );
      }

      await connection.query(
        `INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no)
         SELECT DISTINCT TRIM(model_no)
         FROM ${PRODUCTS_TABLE}
         WHERE model_no IS NOT NULL
           AND TRIM(model_no) <> ''`,
      );

      await connection.query(
        `UPDATE ${PRODUCTS_TABLE} p
         JOIN ${PRODUCT_MODELS_TABLE} m ON m.model_no = p.model_no
         SET p.model_id = m.id
         WHERE p.model_id IS NULL`,
      );

      const [uniqueIndexes] = await connection.query<IndexRow[]>(
        `SHOW INDEX FROM ${PRODUCTS_TABLE}
         WHERE Column_name = 'model_no'
           AND Non_unique = 0`,
      );

      for (const index of uniqueIndexes) {
        if (index.Key_name === "PRIMARY") {
          continue;
        }

        await connection.query(
          `ALTER TABLE ${PRODUCTS_TABLE}
           DROP INDEX ${asSqlIdentifier(index.Key_name)}`,
        );
      }

      const [modelNoIndexes] = await connection.query<IndexRow[]>(
        `SHOW INDEX FROM ${PRODUCTS_TABLE} WHERE Column_name = 'model_no'`,
      );
      if (!modelNoIndexes.length) {
        await connection.query(
          `ALTER TABLE ${PRODUCTS_TABLE}
           ADD INDEX idx_${PRODUCTS_TABLE}_model_no (model_no)`,
        );
      }

      await ensureModelIdIndexAndForeignKey(connection);

      await connection.commit();
      schemaReady = true;
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
  })();

  try {
    await schemaPromise;
  } finally {
    schemaPromise = null;
  }
}

export async function resolveModelRecord(
  connection: PoolConnection,
  modelNoInput: string,
  modelIdInput: number | null,
): Promise<{ id: number; modelNo: string }> {
  const modelNo = modelNoInput.trim();

  if (modelIdInput) {
    const [rows] = await connection.query<ModelLookupRow[]>(
      `SELECT id, model_no AS modelNo
       FROM ${PRODUCT_MODELS_TABLE}
       WHERE id = ?`,
      [modelIdInput],
    );

    if (rows.length) {
      const existing = rows[0];
      if (modelNo && modelNo !== existing.modelNo) {
        await connection.query(
          `UPDATE ${PRODUCT_MODELS_TABLE}
           SET model_no = ?
           WHERE id = ?`,
          [modelNo, modelIdInput],
        );
        return { id: modelIdInput, modelNo };
      }

      return existing;
    }
  }

  if (!modelNo) {
    throw new Error("modelNo is required");
  }

  await connection.query(`INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no) VALUES (?)`, [modelNo]);

  const [rows] = await connection.query<ModelLookupRow[]>(
    `SELECT id, model_no AS modelNo
     FROM ${PRODUCT_MODELS_TABLE}
     WHERE model_no = ?`,
    [modelNo],
  );

  if (!rows.length) {
    throw new Error("Unable to resolve model");
  }

  return rows[0];
}


export function parseProductInput(payload: unknown): ParseResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const row = payload as Record<string, unknown>;
  const hasInStockValue = Object.prototype.hasOwnProperty.call(row, "inStock");
  const parsedInStock = hasInStockValue ? asBoolean(row.inStock) : true;
  const parsedImages = asImages(row.images);

  const parsed: ProductInput = {
    modelId: asPositiveInt(row.modelId),
    modelNo: asText(row.modelNo),
    type: asText(row.type),
    quantity: asText(row.quantity),
    description: asText(row.description),
    color: asText(row.color),
    caliber: asText(row.caliber),
    inStock: parsedInStock,
    images: parsedImages,
  };

  if (
    (!parsed.modelNo && !parsed.modelId) ||
    !parsed.type ||
    !parsed.quantity ||
    !parsed.color ||
    !parsed.caliber
  ) {
    return {
      ok: false,
      error: "modelNo/modelId, type, quantity, color, and caliber are required",
    };
  }

  return { ok: true, data: parsed };
}

export function asText(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  return String(value).trim();
}

export function asBoolean(value: unknown): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  const text = asText(value).toLowerCase();
  return (
    text === "true" ||
    text === "1" ||
    text === "yes" ||
    text === "in" ||
    text === "in stock"
  );
}

function asImages(value: unknown): ProductImageInput[] {
  if (!Array.isArray(value)) {
    return [];
  }

  const images: ProductImageInput[] = [];

  for (const item of value) {
    if (!item || typeof item !== "object") {
      continue;
    }

    const row = item as Record<string, unknown>;
    const imageUrl = asText(row.imageUrl);
    const fileId = asText(row.fileId);

    if (!imageUrl || !fileId) {
      continue;
    }

    images.push({ imageUrl, fileId });
  }

  return images;
}

export function toNullableText(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

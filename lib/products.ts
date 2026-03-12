import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { db } from "@/lib/db";

export const PRODUCTS_TABLE = "stock_products";
export const PRODUCT_IMAGES_TABLE = "stock_product_images";
export const PRODUCT_MODELS_TABLE = "stock_models";
export const PRODUCT_COLORS_TABLE = "stock_colors";
export const PRODUCT_CALIBERS_TABLE = "stock_calibers";

export interface ProductImageInput {
  imageUrl: string;
  fileId: string;
}

export interface ProductInput {
  modelId: number | null;
  modelNo: string;
  colorId: number | null;
  caliberId: number | null;
  type: string;
  quantity: string;
  description: string;
  color: string;
  caliber: string;
  inStock: boolean;
  hasDial: boolean;
  images: ProductImageInput[];
}

type ParseResult =
  | { ok: true; data: ProductInput }
  | { ok: false; error: string };

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

export const PRODUCT_SELECT_SQL = `
  SELECT
    p.id,
    p.model_id AS modelId,
    p.model_no AS modelNo,
    p.color_id AS colorId,
    p.caliber_id AS caliberId,
    p.product_type AS type,
    p.quantity,
    p.description,
    COALESCE(c.color_name, p.color) AS color,
    COALESCE(cb.caliber_name, p.caliber) AS caliber,
    p.in_stock AS inStock,
    p.has_dial AS hasDial,
    p.created_at AS createdAt,
    p.updated_at AS updatedAt
  FROM ${PRODUCTS_TABLE} p
  LEFT JOIN ${PRODUCT_COLORS_TABLE} c ON c.id = p.color_id
  LEFT JOIN ${PRODUCT_CALIBERS_TABLE} cb ON cb.id = p.caliber_id
`;

type IndexRow = RowDataPacket & {
  Key_name: string;
  Non_unique: number;
  Column_name: string;
};

type InformationSchemaCountRow = RowDataPacket & {
  count: number;
};

type LookupQueryRow = RowDataPacket & {
  id: number;
  value: string;
};

type LookupResolvedRow = {
  id: number;
  value: string;
};

type LockStatusRow = RowDataPacket & {
  lockStatus: number | null;
};

type ReleaseStatusRow = RowDataPacket & {
  released: number | null;
};

const SCHEMA_LOCK_WAIT_SECONDS = 30;
const DEADLOCK_RETRY_ATTEMPTS = 4;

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

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function isRetryableLockError(error: unknown): boolean {
  if (!error || typeof error !== "object") {
    return false;
  }

  const row = error as {
    code?: unknown;
    errno?: unknown;
  };

  return (
    row.code === "ER_LOCK_DEADLOCK" ||
    row.code === "ER_LOCK_WAIT_TIMEOUT" ||
    row.errno === 1213 ||
    row.errno === 1205
  );
}

async function withRetryOnLock<T>(action: () => Promise<T>, label: string): Promise<T> {
  let lastError: unknown;

  for (let attempt = 1; attempt <= DEADLOCK_RETRY_ATTEMPTS; attempt += 1) {
    try {
      return await action();
    } catch (error) {
      lastError = error;

      if (!isRetryableLockError(error) || attempt === DEADLOCK_RETRY_ATTEMPTS) {
        throw error;
      }

      const backoffMs = 80 * attempt + Math.floor(Math.random() * 70);
      console.warn(
        `${label} hit a lock conflict (attempt ${attempt}/${DEADLOCK_RETRY_ATTEMPTS}); retrying in ${backoffMs}ms.`,
      );
      await delay(backoffMs);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Unexpected lock retry failure");
}

async function withAdvisoryLock<T>(
  connection: PoolConnection,
  lockName: string,
  action: () => Promise<T>,
): Promise<T> {
  const [lockRows] = await connection.query<LockStatusRow[]>(
    "SELECT GET_LOCK(?, ?) AS lockStatus",
    [lockName, SCHEMA_LOCK_WAIT_SECONDS],
  );

  if (lockRows[0]?.lockStatus !== 1) {
    throw new Error(`Unable to acquire schema lock '${lockName}' within ${SCHEMA_LOCK_WAIT_SECONDS}s`);
  }

  try {
    return await action();
  } finally {
    try {
      await connection.query<ReleaseStatusRow[]>("SELECT RELEASE_LOCK(?) AS released", [lockName]);
    } catch (releaseError) {
      console.error("Failed to release schema lock.", releaseError);
    }
  }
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

async function ensureColorIdIndexAndForeignKey(connection: PoolConnection): Promise<void> {
  const [colorIdIndexes] = await connection.query<IndexRow[]>(
    `SHOW INDEX FROM ${PRODUCTS_TABLE} WHERE Column_name = 'color_id'`,
  );

  if (!colorIdIndexes.length) {
    await connection.query(
      `ALTER TABLE ${PRODUCTS_TABLE}
       ADD INDEX idx_${PRODUCTS_TABLE}_color_id (color_id)`,
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "color_id", PRODUCT_COLORS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        `ALTER TABLE ${PRODUCTS_TABLE}
         ADD CONSTRAINT fk_${PRODUCTS_TABLE}_color_id
         FOREIGN KEY (color_id) REFERENCES ${PRODUCT_COLORS_TABLE}(id)
         ON UPDATE CASCADE
         ON DELETE RESTRICT`,
      );
    } catch (error) {
      console.error("Failed adding color_id foreign key; continuing.", error);
    }
  }
}

async function ensureCaliberIdIndexAndForeignKey(connection: PoolConnection): Promise<void> {
  const [caliberIdIndexes] = await connection.query<IndexRow[]>(
    `SHOW INDEX FROM ${PRODUCTS_TABLE} WHERE Column_name = 'caliber_id'`,
  );

  if (!caliberIdIndexes.length) {
    await connection.query(
      `ALTER TABLE ${PRODUCTS_TABLE}
       ADD INDEX idx_${PRODUCTS_TABLE}_caliber_id (caliber_id)`,
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "caliber_id", PRODUCT_CALIBERS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        `ALTER TABLE ${PRODUCTS_TABLE}
         ADD CONSTRAINT fk_${PRODUCTS_TABLE}_caliber_id
         FOREIGN KEY (caliber_id) REFERENCES ${PRODUCT_CALIBERS_TABLE}(id)
         ON UPDATE CASCADE
         ON DELETE RESTRICT`,
      );
    } catch (error) {
      console.error("Failed adding caliber_id foreign key; continuing.", error);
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
    const schemaLockName = `${PRODUCTS_TABLE}_schema_bootstrap`;

    try {
      await withAdvisoryLock(connection, schemaLockName, async () => {
        if (schemaReady) {
          return;
        }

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
          CREATE TABLE IF NOT EXISTS ${PRODUCT_COLORS_TABLE} (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            color_name VARCHAR(120) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_${PRODUCT_COLORS_TABLE}_color_name (color_name)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
        `);

        await connection.query(`
          CREATE TABLE IF NOT EXISTS ${PRODUCT_CALIBERS_TABLE} (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
            caliber_name VARCHAR(120) NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            UNIQUE KEY uq_${PRODUCT_CALIBERS_TABLE}_caliber_name (caliber_name)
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
            color_id BIGINT UNSIGNED NULL,
            caliber VARCHAR(120) NOT NULL,
            caliber_id BIGINT UNSIGNED NULL,
            in_stock TINYINT(1) NOT NULL DEFAULT 1,
            has_dial TINYINT(1) NOT NULL DEFAULT 0,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (id),
            KEY idx_${PRODUCTS_TABLE}_model_no (model_no),
            KEY idx_${PRODUCTS_TABLE}_model_id (model_id),
            KEY idx_${PRODUCTS_TABLE}_color_id (color_id),
            KEY idx_${PRODUCTS_TABLE}_caliber_id (caliber_id),
            KEY idx_${PRODUCTS_TABLE}_has_dial (has_dial)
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

        const colorIdExists = await hasColumn(connection, PRODUCTS_TABLE, "color_id");
        if (!colorIdExists) {
          await connection.query(
            `ALTER TABLE ${PRODUCTS_TABLE}
             ADD COLUMN color_id BIGINT UNSIGNED NULL AFTER color`,
          );
        }

        const caliberIdExists = await hasColumn(connection, PRODUCTS_TABLE, "caliber_id");
        if (!caliberIdExists) {
          await connection.query(
            `ALTER TABLE ${PRODUCTS_TABLE}
             ADD COLUMN caliber_id BIGINT UNSIGNED NULL AFTER caliber`,
          );
        }

        const hasDialExists = await hasColumn(connection, PRODUCTS_TABLE, "has_dial");
        if (!hasDialExists) {
          await connection.query(
            `ALTER TABLE ${PRODUCTS_TABLE}
             ADD COLUMN has_dial TINYINT(1) NOT NULL DEFAULT 0 AFTER in_stock`,
          );
        }

        await withRetryOnLock(
          () =>
            connection.query(
              `INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no)
               SELECT normalized.model_no
               FROM (
                 SELECT DISTINCT TRIM(model_no) AS model_no
                 FROM ${PRODUCTS_TABLE}
                 WHERE model_no IS NOT NULL
                   AND TRIM(model_no) <> ''
               ) AS normalized
               ORDER BY normalized.model_no`,
            ),
          "Model backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              `INSERT IGNORE INTO ${PRODUCT_COLORS_TABLE} (color_name)
               SELECT normalized.color_name
               FROM (
                 SELECT DISTINCT TRIM(color) AS color_name
                 FROM ${PRODUCTS_TABLE}
                 WHERE color IS NOT NULL
                   AND TRIM(color) <> ''
               ) AS normalized
               ORDER BY normalized.color_name`,
            ),
          "Color backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              `INSERT IGNORE INTO ${PRODUCT_CALIBERS_TABLE} (caliber_name)
               SELECT normalized.caliber_name
               FROM (
                 SELECT DISTINCT TRIM(caliber) AS caliber_name
                 FROM ${PRODUCTS_TABLE}
                 WHERE caliber IS NOT NULL
                   AND TRIM(caliber) <> ''
               ) AS normalized
               ORDER BY normalized.caliber_name`,
            ),
          "Caliber backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              `UPDATE ${PRODUCTS_TABLE} p
               JOIN ${PRODUCT_MODELS_TABLE} m ON m.model_no = TRIM(p.model_no)
               SET p.model_id = m.id
               WHERE p.model_id IS NULL
                 AND p.model_no IS NOT NULL
                 AND TRIM(p.model_no) <> ''`,
            ),
          "Model id backfill update",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              `UPDATE ${PRODUCTS_TABLE} p
               JOIN ${PRODUCT_COLORS_TABLE} c ON c.color_name = TRIM(p.color)
               SET p.color_id = c.id
               WHERE p.color_id IS NULL
                 AND p.color IS NOT NULL
                 AND TRIM(p.color) <> ''`,
            ),
          "Color id backfill update",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              `UPDATE ${PRODUCTS_TABLE} p
               JOIN ${PRODUCT_CALIBERS_TABLE} cb ON cb.caliber_name = TRIM(p.caliber)
               SET p.caliber_id = cb.id
               WHERE p.caliber_id IS NULL
                 AND p.caliber IS NOT NULL
                 AND TRIM(p.caliber) <> ''`,
            ),
          "Caliber id backfill update",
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
        await ensureColorIdIndexAndForeignKey(connection);
        await ensureCaliberIdIndexAndForeignKey(connection);
        schemaReady = true;
      });
    } catch (error) {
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

type LookupConfig = {
  table: string;
  nameColumn: string;
  requiredLabel: string;
  retryLabel: string;
};

async function resolveLookupRecord(
  connection: PoolConnection,
  valueInput: string,
  idInput: number | null,
  config: LookupConfig,
): Promise<LookupResolvedRow> {
  const value = valueInput.trim();

  if (idInput) {
    const [rows] = await connection.query<LookupQueryRow[]>(
      `SELECT id, ${config.nameColumn} AS value
       FROM ${config.table}
       WHERE id = ?`,
      [idInput],
    );

    if (rows.length) {
      const existing = rows[0];
      if (value && value !== existing.value) {
        await connection.query(
          `UPDATE ${config.table}
           SET ${config.nameColumn} = ?
           WHERE id = ?`,
          [value, idInput],
        );
        return { id: idInput, value };
      }

      return existing;
    }
  }

  if (!value) {
    throw new Error(`${config.requiredLabel} is required`);
  }

  await withRetryOnLock(
    () => connection.query(`INSERT IGNORE INTO ${config.table} (${config.nameColumn}) VALUES (?)`, [value]),
    config.retryLabel,
  );

  const [rows] = await connection.query<LookupQueryRow[]>(
    `SELECT id, ${config.nameColumn} AS value
     FROM ${config.table}
     WHERE ${config.nameColumn} = ?`,
    [value],
  );

  if (!rows.length) {
    throw new Error(`Unable to resolve ${config.requiredLabel}`);
  }

  return {
    id: rows[0].id,
    value: rows[0].value,
  };
}

export async function resolveModelRecord(
  connection: PoolConnection,
  modelNoInput: string,
  modelIdInput: number | null,
): Promise<{ id: number; modelNo: string }> {
  const model = await resolveLookupRecord(connection, modelNoInput, modelIdInput, {
    table: PRODUCT_MODELS_TABLE,
    nameColumn: "model_no",
    requiredLabel: "modelNo",
    retryLabel: "Single model insert",
  });

  return { id: model.id, modelNo: model.value };
}

export async function resolveColorRecord(
  connection: PoolConnection,
  colorInput: string,
  colorIdInput: number | null,
): Promise<{ id: number; colorName: string }> {
  const color = await resolveLookupRecord(connection, colorInput, colorIdInput, {
    table: PRODUCT_COLORS_TABLE,
    nameColumn: "color_name",
    requiredLabel: "color",
    retryLabel: "Single color insert",
  });

  return { id: color.id, colorName: color.value };
}

export async function resolveCaliberRecord(
  connection: PoolConnection,
  caliberInput: string,
  caliberIdInput: number | null,
): Promise<{ id: number; caliberName: string }> {
  const caliber = await resolveLookupRecord(connection, caliberInput, caliberIdInput, {
    table: PRODUCT_CALIBERS_TABLE,
    nameColumn: "caliber_name",
    requiredLabel: "caliber",
    retryLabel: "Single caliber insert",
  });

  return { id: caliber.id, caliberName: caliber.value };
}


export function parseProductInput(payload: unknown): ParseResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const row = payload as Record<string, unknown>;
  const hasInStockValue = Object.prototype.hasOwnProperty.call(row, "inStock");
  const parsedInStock = hasInStockValue ? asBoolean(row.inStock) : true;
  const hasHasDialValue = Object.prototype.hasOwnProperty.call(row, "hasDial");
  const parsedHasDial = hasHasDialValue ? asBoolean(row.hasDial) : false;
  const parsedImages = asImages(row.images);

  const parsed: ProductInput = {
    modelId: asPositiveInt(row.modelId),
    modelNo: asText(row.modelNo),
    colorId: asPositiveInt(row.colorId),
    caliberId: asPositiveInt(row.caliberId),
    type: asText(row.type),
    quantity: asText(row.quantity),
    description: asText(row.description),
    color: asText(row.color),
    caliber: asText(row.caliber),
    inStock: parsedInStock,
    hasDial: parsedHasDial,
    images: parsedImages,
  };

  if (
    (!parsed.modelNo && !parsed.modelId) ||
    (!parsed.color && !parsed.colorId) ||
    (!parsed.caliber && !parsed.caliberId) ||
    !parsed.type ||
    !parsed.quantity
  ) {
    return {
      ok: false,
      error: "modelNo/modelId, color/colorId, caliber/caliberId, type, and quantity are required",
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

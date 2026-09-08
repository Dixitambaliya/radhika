import { DbConnection } from "./db-types";
import type { RowDataPacket } from "mysql2/promise";
import {
  buildAcquireLockSql,
  buildInsertIgnoreLookupValueSql,
  buildLookupRecordByIdSql,
  buildLookupRecordByValueSql,
  buildProductOrderBySql,
  buildProductSelectSql,
  buildRecentProductsSql,
  buildActivityLogsQuerySql,
  buildReleaseLockSql,
  buildUpdateLookupRecordByIdSql,
} from "@/db/queries/products";
import {
  buildAddForeignKeySql,
  buildAddHasDialColumnSql,
  buildAddIndexSql,
  buildAddNullableBigIntColumnSql,
  buildAddProductTypeColumnSql,
  buildAddSortOrderColumnSql,
  buildActivityLogsSql,
  buildBackfillLookupIdSql,
  buildBackfillLookupValuesSql,
  buildDropIndexSql,
  buildHasColumnSql,
  buildHasForeignKeySql,
  buildProductCalibersSql,
  buildProductColorsSql,
  buildProductImagesSql,
  buildProductModelsSql,
  buildProductsSql,
  buildResyncInStockSql,
  buildShowIndexesForColumnSql,
  buildShowUniqueIndexesForColumnSql,
} from "@/db/schema/products";
import { ensureAdminsTableExist } from "@/db/queries/admins";
import { db } from "@/lib/db";
import { OUT_OF_STOCK_QUANTITY_THRESHOLD } from "@/lib/stock-status";

export const PRODUCTS_TABLE = "stock_products";
export const PRODUCT_IMAGES_TABLE = "stock_product_images";
export const PRODUCT_MODELS_TABLE = "stock_models";
export const PRODUCT_COLORS_TABLE = "stock_colors";
export const PRODUCT_CALIBERS_TABLE = "stock_calibers";
export const ACTIVITY_LOGS_TABLE = "activity_logs";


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

export type ProductRow = RowDataPacket & {
  id: number;
  modelId: number | null;
  modelNo: string;
  colorId: number | null;
  caliberId: number | null;
  type: string;
  quantity: string;
  description: string | null;
  color: string;
  caliber: string;
  inStock: 0 | 1;
  hasDial: 0 | 1;
  sortOrder: number | null;
  createdAt: string;
  updatedAt: string;
};

export type ProductImageRow = RowDataPacket & {
  id: number;
  productId: number;
  imageUrl: string;
  fileId: string;
};

export type ProductResponse = Omit<ProductRow, "inStock" | "hasDial"> & {
  inStock: boolean;
  hasDial: boolean;
  images: Array<{
    id: number;
    imageUrl: string;
    fileId: string;
  }>;
};

export type ActivityLogRow = RowDataPacket & {
  id: number;
  productId: number;
  modelNo: string;
  type: string;
  action: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
};

export type ActivityLogResponse = {
  id: number;
  productId: number;
  modelNo: string;
  type: string;
  action: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
};

export function normalizeProducts(rows: ProductRow[], imageRows: ProductImageRow[]): ProductResponse[] {
  const imagesByProduct = new Map<
    number,
    Array<{
      id: number;
      imageUrl: string;
      fileId: string;
    }>
  >();

  for (const imageRow of imageRows) {
    const current = imagesByProduct.get(imageRow.productId) ?? [];
    current.push({
      id: imageRow.id,
      imageUrl: imageRow.imageUrl,
      fileId: imageRow.fileId,
    });
    imagesByProduct.set(imageRow.productId, current);
  }

  return rows.map((row) => {
    const images = imagesByProduct.get(row.id) ?? [];
    return {
      ...row,
      inStock: row.inStock === 1,
      hasDial: row.hasDial === 1,
      images,
    };
  });
}

export async function getRecentProducts(days: number = 7): Promise<ProductResponse[]> {
  await ensureProductSchema();
  const date = new Date();
  date.setDate(date.getDate() - days);
  const dateStr = date.toISOString().slice(0, 19).replace("T", " ");
  
  console.log(`Fetching products updated since: ${dateStr}`);

  const sql = buildRecentProductsSql(
    PRODUCTS_TABLE,
    PRODUCT_COLORS_TABLE,
    PRODUCT_CALIBERS_TABLE,
  );

  const [rows] = await db.query<ProductRow[]>(sql, [dateStr]);
  
  console.log(`Query returned ${rows.length} rows`);

  if (!rows.length) {
    return [];
  }

  const ids = rows.map((row) => row.id);
  const placeholders = ids.map(() => "?").join(", ");
  const [imageRows] = await db.query<ProductImageRow[]>(
    `SELECT
        id,
        product_id AS productId,
        image_url AS imageUrl,
        imagekit_file_id AS fileId
     FROM ${PRODUCT_IMAGES_TABLE}
     WHERE product_id IN (${placeholders})
     ORDER BY id DESC`, 
    ids,
  );

  return normalizeProducts(rows, imageRows);
}

export async function getActivityLogs(days: number = 7): Promise<ActivityLogResponse[]> {
  await ensureProductSchema();
  const date = new Date();
  date.setDate(date.getDate() - days);
  const dateStr = date.toISOString().slice(0, 19).replace("T", " ");

  const sql = buildActivityLogsQuerySql(ACTIVITY_LOGS_TABLE, PRODUCTS_TABLE);
  const [rows] = await db.query<ActivityLogRow[]>(sql, [dateStr]);

  return rows.map((row) => ({
    id: row.id,
    productId: row.productId,
    modelNo: row.modelNo,
    type: row.type,
    action: row.action,
    field: row.field,
    oldValue: row.oldValue,
    newValue: row.newValue,
    createdAt: row.createdAt,
  }));
}

type ParseResult =
  | { ok: true; data: ProductInput }
  | { ok: false; error: string };

let schemaReady = false;
let schemaPromise: Promise<void> | null = null;

export const PRODUCT_SELECT_SQL = buildProductSelectSql(
  PRODUCTS_TABLE,
  PRODUCT_COLORS_TABLE,
  PRODUCT_CALIBERS_TABLE,
);
export const PRODUCT_ORDER_BY_SQL = buildProductOrderBySql();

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
  connection: DbConnection,
  lockName: string,
  action: () => Promise<T>,
): Promise<T> {
  const [lockRows] = await connection.query<LockStatusRow[]>(
    buildAcquireLockSql(),
    [lockName, SCHEMA_LOCK_WAIT_SECONDS],
  );

  if (lockRows[0]?.lockStatus !== 1) {
    throw new Error(`Unable to acquire schema lock '${lockName}' within ${SCHEMA_LOCK_WAIT_SECONDS}s`);
  }

  try {
    return await action();
  } finally {
    try {
      await connection.query<ReleaseStatusRow[]>(buildReleaseLockSql(), [lockName]);
    } catch (releaseError) {
      console.error("Failed to release schema lock.", releaseError);
    }
  }
}

async function hasColumn(
  connection: DbConnection,
  table: string,
  column: string,
): Promise<boolean> {
  const [rows] = await connection.query<InformationSchemaCountRow[]>(
    buildHasColumnSql(),
    [table, column],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

async function hasForeignKey(
  connection: DbConnection,
  table: string,
  column: string,
  referencedTable: string,
): Promise<boolean> {
  const [rows] = await connection.query<InformationSchemaCountRow[]>(
    buildHasForeignKeySql(),
    [table, column, referencedTable],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

async function ensureModelIdIndexAndForeignKey(connection: DbConnection): Promise<void> {
  const [modelIdIndexes] = await connection.query<IndexRow[]>(
    buildShowIndexesForColumnSql(PRODUCTS_TABLE, "model_id"),
  );

  if (!modelIdIndexes.length) {
    await connection.query(
      buildAddIndexSql(PRODUCTS_TABLE, `idx_${PRODUCTS_TABLE}_model_id`, "model_id"),
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "model_id", PRODUCT_MODELS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        buildAddForeignKeySql(
          PRODUCTS_TABLE,
          `fk_${PRODUCTS_TABLE}_model_id`,
          "model_id",
          PRODUCT_MODELS_TABLE,
        ),
      );
    } catch (error) {
      console.error("Failed adding model_id foreign key; continuing.", error);
    }
  }
}

async function ensureColorIdIndexAndForeignKey(connection: DbConnection): Promise<void> {
  const [colorIdIndexes] = await connection.query<IndexRow[]>(
    buildShowIndexesForColumnSql(PRODUCTS_TABLE, "color_id"),
  );

  if (!colorIdIndexes.length) {
    await connection.query(
      buildAddIndexSql(PRODUCTS_TABLE, `idx_${PRODUCTS_TABLE}_color_id`, "color_id"),
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "color_id", PRODUCT_COLORS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        buildAddForeignKeySql(
          PRODUCTS_TABLE,
          `fk_${PRODUCTS_TABLE}_color_id`,
          "color_id",
          PRODUCT_COLORS_TABLE,
        ),
      );
    } catch (error) {
      console.error("Failed adding color_id foreign key; continuing.", error);
    }
  }
}

async function ensureCaliberIdIndexAndForeignKey(connection: DbConnection): Promise<void> {
  const [caliberIdIndexes] = await connection.query<IndexRow[]>(
    buildShowIndexesForColumnSql(PRODUCTS_TABLE, "caliber_id"),
  );

  if (!caliberIdIndexes.length) {
    await connection.query(
      buildAddIndexSql(PRODUCTS_TABLE, `idx_${PRODUCTS_TABLE}_caliber_id`, "caliber_id"),
    );
  }

  const fkExists = await hasForeignKey(connection, PRODUCTS_TABLE, "caliber_id", PRODUCT_CALIBERS_TABLE);
  if (!fkExists) {
    try {
      await connection.query(
        buildAddForeignKeySql(
          PRODUCTS_TABLE,
          `fk_${PRODUCTS_TABLE}_caliber_id`,
          "caliber_id",
          PRODUCT_CALIBERS_TABLE,
        ),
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

        await connection.query(buildProductModelsSql(PRODUCT_MODELS_TABLE));
        await connection.query(buildProductColorsSql(PRODUCT_COLORS_TABLE));
        await connection.query(buildProductCalibersSql(PRODUCT_CALIBERS_TABLE));
        await connection.query(buildProductsSql(PRODUCTS_TABLE));
        await connection.query(buildProductImagesSql(PRODUCT_IMAGES_TABLE, PRODUCTS_TABLE));
        await connection.query(buildActivityLogsSql(ACTIVITY_LOGS_TABLE, PRODUCTS_TABLE));
        await ensureAdminsTableExist();

        const modelIdExists = await hasColumn(connection, PRODUCTS_TABLE, "model_id");
        if (!modelIdExists) {
          await connection.query(
            buildAddNullableBigIntColumnSql(PRODUCTS_TABLE, "model_id", "model_no"),
          );
        }

        const productTypeExists = await hasColumn(connection, PRODUCTS_TABLE, "product_type");
        if (!productTypeExists) {
          await connection.query(buildAddProductTypeColumnSql(PRODUCTS_TABLE));
        }

        const colorIdExists = await hasColumn(connection, PRODUCTS_TABLE, "color_id");
        if (!colorIdExists) {
          await connection.query(
            buildAddNullableBigIntColumnSql(PRODUCTS_TABLE, "color_id", "color"),
          );
        }

        const caliberIdExists = await hasColumn(connection, PRODUCTS_TABLE, "caliber_id");
        if (!caliberIdExists) {
          await connection.query(
            buildAddNullableBigIntColumnSql(PRODUCTS_TABLE, "caliber_id", "caliber"),
          );
        }

        const hasDialExists = await hasColumn(connection, PRODUCTS_TABLE, "has_dial");
        if (!hasDialExists) {
          await connection.query(buildAddHasDialColumnSql(PRODUCTS_TABLE));
        }

        const sortOrderExists = await hasColumn(connection, PRODUCTS_TABLE, "sort_order");
        if (!sortOrderExists) {
          await connection.query(buildAddSortOrderColumnSql(PRODUCTS_TABLE));
        }

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupValuesSql(
                PRODUCTS_TABLE,
                "model_no",
                PRODUCT_MODELS_TABLE,
                "model_no",
              ),
            ),
          "Model backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupValuesSql(
                PRODUCTS_TABLE,
                "color",
                PRODUCT_COLORS_TABLE,
                "color_name",
              ),
            ),
          "Color backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupValuesSql(
                PRODUCTS_TABLE,
                "caliber",
                PRODUCT_CALIBERS_TABLE,
                "caliber_name",
              ),
            ),
          "Caliber backfill insert",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupIdSql(
                PRODUCTS_TABLE,
                "model_no",
                "model_id",
                PRODUCT_MODELS_TABLE,
                "model_no",
              ),
            ),
          "Model id backfill update",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupIdSql(
                PRODUCTS_TABLE,
                "color",
                "color_id",
                PRODUCT_COLORS_TABLE,
                "color_name",
              ),
            ),
          "Color id backfill update",
        );

        await withRetryOnLock(
          () =>
            connection.query(
              buildBackfillLookupIdSql(
                PRODUCTS_TABLE,
                "caliber",
                "caliber_id",
                PRODUCT_CALIBERS_TABLE,
                "caliber_name",
              ),
            ),
          "Caliber id backfill update",
        );

        const [uniqueIndexes] = await connection.query<IndexRow[]>(
          buildShowUniqueIndexesForColumnSql(PRODUCTS_TABLE, "model_no"),
        );

        for (const index of uniqueIndexes) {
          if (index.Key_name === "PRIMARY") {
            continue;
          }

          await connection.query(
            buildDropIndexSql(PRODUCTS_TABLE, asSqlIdentifier(index.Key_name)),
          );
        }

        const [modelNoIndexes] = await connection.query<IndexRow[]>(
          buildShowIndexesForColumnSql(PRODUCTS_TABLE, "model_no"),
        );
        if (!modelNoIndexes.length) {
          await connection.query(
            buildAddIndexSql(PRODUCTS_TABLE, `idx_${PRODUCTS_TABLE}_model_no`, "model_no"),
          );
        }

        await ensureModelIdIndexAndForeignKey(connection);
        await ensureColorIdIndexAndForeignKey(connection);
        await ensureCaliberIdIndexAndForeignKey(connection);

        const [sortOrderIndexes] = await connection.query<IndexRow[]>(
          buildShowIndexesForColumnSql(PRODUCTS_TABLE, "sort_order"),
        );
        if (!sortOrderIndexes.length) {
          await connection.query(
            buildAddIndexSql(PRODUCTS_TABLE, `idx_${PRODUCTS_TABLE}_sort_order`, "sort_order"),
          );
        }

        await withRetryOnLock(
          () => connection.query(buildResyncInStockSql(PRODUCTS_TABLE, OUT_OF_STOCK_QUANTITY_THRESHOLD)),
          "In-stock resync",
        );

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
  connection: DbConnection,
  valueInput: string,
  idInput: number | null,
  config: LookupConfig,
): Promise<LookupResolvedRow> {
  const value = valueInput.trim();

  if (idInput) {
    const [rows] = await connection.query<LookupQueryRow[]>(
      buildLookupRecordByIdSql(config.table, config.nameColumn),
      [idInput],
    );

    if (rows.length) {
      const existing = rows[0];
      if (value && value !== existing.value) {
        await connection.query(
          buildUpdateLookupRecordByIdSql(config.table, config.nameColumn),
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
    () => connection.query(buildInsertIgnoreLookupValueSql(config.table, config.nameColumn), [value]),
    config.retryLabel,
  );

  const [rows] = await connection.query<LookupQueryRow[]>(
    buildLookupRecordByValueSql(config.table, config.nameColumn),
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
  connection: DbConnection,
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
  connection: DbConnection,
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
  connection: DbConnection,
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

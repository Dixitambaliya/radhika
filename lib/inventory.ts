import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { db } from "@/lib/db";
import { getImagekitClient } from "@/lib/imagekit";
import {
  ensureProductSchema,
  PRODUCT_SELECT_SQL,
  PRODUCTS_TABLE,
  resolveCaliberRecord,
  resolveColorRecord,
  resolveModelRecord,
  toNullableText,
} from "@/lib/products";

export const INVENTORY_IMAGES_TABLE = "inventory_images";
const LEGACY_PRODUCT_IMAGES_TABLE = "stock_product_images";

const MAX_IMAGE_SIZE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const NUMERIC_QUANTITY_REGEX = "^[-]?[0-9]+([.][0-9]+)?$";
const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

type InventoryRow = RowDataPacket & {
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
  createdAt: string;
  updatedAt: string;
};

type InventoryImageRow = RowDataPacket & {
  id: number;
  productId: number;
  imageUrl: string;
};

type CountRow = RowDataPacket & {
  totalItems: number;
};

type ExistsRow = RowDataPacket & {
  count: number;
};

type ColumnExistsRow = RowDataPacket & {
  count: number;
};

type InventoryImageStorageRow = RowDataPacket & {
  id: number;
  imageUrl: string;
};

type FormParseResult =
  | { ok: true; data: InventoryMutationPayload }
  | { ok: false; error: string };

type JsonParseResult =
  | { ok: true; data: InventoryMutationPayload }
  | { ok: false; error: string };

type FormDataValueMap = Record<string, FormDataEntryValue | null>;

export interface InventoryImage {
  id: number;
  imageUrl: string;
}

export interface InventoryItem {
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
  inStock: boolean;
  hasDial: boolean;
  createdAt: string;
  updatedAt: string;
  images: InventoryImage[];
}

export interface InventoryListResponse {
  items: InventoryItem[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
}

export interface InventoryListFilters {
  q?: string;
  type?: string;
  color?: string;
  caliber?: string;
  inStock?: "all" | "true" | "false";
  hasDial?: "all" | "true" | "false";
  quantityCompare?: "lt" | "gt";
  quantityValue?: number;
  page?: number;
  pageSize?: number;
}

export interface InventoryMutationPayload {
  modelId: number | null;
  modelNo: string;
  colorId: number | null;
  color: string;
  caliberId: number | null;
  caliber: string;
  type: string;
  quantity: string;
  description: string;
  inStock: boolean;
  hasDial: boolean;
  imageUrls: string[];
}

export interface PreparedInventoryImageUpload {
  imageUrl: string;
  fileId: string;
  checksum: string;
}

interface ValidatedInventoryImageUpload {
  mimeType: string;
  originalFileName: string;
  checksum: string;
  bytes: Buffer;
}

let inventorySchemaReady = false;
let inventorySchemaPromise: Promise<void> | null = null;

function sanitizeText(value: unknown, maxLength = 5000): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

function parsePositiveInt(value: unknown): number | null {
  if (typeof value === "number" && Number.isInteger(value) && value > 0) {
    return value;
  }

  const text = sanitizeText(value, 32);
  if (!text) {
    return null;
  }

  const parsed = Number.parseInt(text, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }

  return parsed;
}

function parseBoolean(value: unknown, fallback = true): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  const token = sanitizeText(value, 32).toLowerCase();
  if (!token) {
    return fallback;
  }

  return token === "true" || token === "1" || token === "yes" || token === "in stock";
}

function dedupeStrings(values: string[]): string[] {
  const seen = new Set<string>();
  const deduped: string[] = [];

  for (const rawValue of values) {
    const value = sanitizeText(rawValue, 2048);
    if (!value || seen.has(value)) {
      continue;
    }
    seen.add(value);
    deduped.push(value);
  }

  return deduped;
}

function asPage(value: unknown, fallback: number): number {
  const parsed = parsePositiveInt(value);
  if (!parsed) {
    return fallback;
  }
  return parsed;
}

function mapInventory(rows: InventoryRow[], imageRows: InventoryImageRow[]): InventoryItem[] {
  const imageMap = new Map<number, InventoryImage[]>();

  for (const image of imageRows) {
    const current = imageMap.get(image.productId) ?? [];
    current.push({ id: image.id, imageUrl: image.imageUrl });
    imageMap.set(image.productId, current);
  }

  return rows.map((row) => ({
    ...row,
    inStock: row.inStock === 1,
    hasDial: row.hasDial === 1,
    images: imageMap.get(row.id) ?? [],
  }));
}

async function tableExists(connection: PoolConnection, tableName: string): Promise<boolean> {
  const [rows] = await connection.query<ExistsRow[]>(
    `SELECT COUNT(*) AS count
     FROM information_schema.TABLES
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?`,
    [tableName],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

async function columnExists(
  connection: PoolConnection,
  tableName: string,
  columnName: string,
): Promise<boolean> {
  const [rows] = await connection.query<ColumnExistsRow[]>(
    `SELECT COUNT(*) AS count
     FROM information_schema.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE()
       AND TABLE_NAME = ?
       AND COLUMN_NAME = ?`,
    [tableName, columnName],
  );

  return Number(rows[0]?.count ?? 0) > 0;
}

export async function ensureInventorySchema(): Promise<void> {
  if (inventorySchemaReady) {
    return;
  }

  if (inventorySchemaPromise) {
    await inventorySchemaPromise;
    return;
  }

  inventorySchemaPromise = (async () => {
    await ensureProductSchema();
    const connection = await db.getConnection();

    try {
      await connection.query(`
        CREATE TABLE IF NOT EXISTS ${INVENTORY_IMAGES_TABLE} (
          id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
          product_id BIGINT NOT NULL,
          model_no VARCHAR(120) NOT NULL,
          image_url TEXT NOT NULL,
          storage_type VARCHAR(16) NOT NULL DEFAULT 'url',
          mime_type VARCHAR(64) NULL,
          original_file_name VARCHAR(255) NULL,
          image_blob LONGBLOB NULL,
          checksum_sha256 CHAR(64) NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_${INVENTORY_IMAGES_TABLE}_product_id (product_id),
          KEY idx_${INVENTORY_IMAGES_TABLE}_checksum (checksum_sha256)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      if (!(await columnExists(connection, INVENTORY_IMAGES_TABLE, "storage_type"))) {
        await connection.query(
          `ALTER TABLE ${INVENTORY_IMAGES_TABLE}
           ADD COLUMN storage_type VARCHAR(16) NOT NULL DEFAULT 'url' AFTER image_url`,
        );
      }

      if (!(await columnExists(connection, INVENTORY_IMAGES_TABLE, "mime_type"))) {
        await connection.query(
          `ALTER TABLE ${INVENTORY_IMAGES_TABLE}
           ADD COLUMN mime_type VARCHAR(64) NULL AFTER storage_type`,
        );
      }

      if (!(await columnExists(connection, INVENTORY_IMAGES_TABLE, "original_file_name"))) {
        await connection.query(
          `ALTER TABLE ${INVENTORY_IMAGES_TABLE}
           ADD COLUMN original_file_name VARCHAR(255) NULL AFTER mime_type`,
        );
      }

      if (!(await columnExists(connection, INVENTORY_IMAGES_TABLE, "image_blob"))) {
        await connection.query(
          `ALTER TABLE ${INVENTORY_IMAGES_TABLE}
           ADD COLUMN image_blob LONGBLOB NULL AFTER original_file_name`,
        );
      }

      if (!(await columnExists(connection, INVENTORY_IMAGES_TABLE, "checksum_sha256"))) {
        await connection.query(
          `ALTER TABLE ${INVENTORY_IMAGES_TABLE}
           ADD COLUMN checksum_sha256 CHAR(64) NULL AFTER image_blob`,
        );
      }

      await connection.query(
        `UPDATE ${INVENTORY_IMAGES_TABLE}
         SET storage_type = 'url'
         WHERE storage_type IS NULL OR storage_type = ''`,
      );

      const hasLegacyImageTable = await tableExists(connection, LEGACY_PRODUCT_IMAGES_TABLE);
      if (hasLegacyImageTable) {
        await connection.query(
          `INSERT INTO ${INVENTORY_IMAGES_TABLE} (product_id, model_no, image_url)
           SELECT legacy.product_id, p.model_no, legacy.image_url
           FROM ${LEGACY_PRODUCT_IMAGES_TABLE} legacy
           JOIN ${PRODUCTS_TABLE} p ON p.id = legacy.product_id
           LEFT JOIN ${INVENTORY_IMAGES_TABLE} current
             ON current.product_id = legacy.product_id
            AND current.image_url = legacy.image_url
           WHERE current.id IS NULL`,
        );
      }

      inventorySchemaReady = true;
    } finally {
      connection.release();
    }
  })();

  try {
    await inventorySchemaPromise;
  } finally {
    inventorySchemaPromise = null;
  }
}

async function getImageRowsForProductIds(productIds: number[]): Promise<InventoryImageRow[]> {
  if (!productIds.length) {
    return [];
  }

  const placeholders = productIds.map(() => "?").join(", ");
  const [rows] = await db.query<InventoryImageRow[]>(
    `SELECT
        id,
        product_id AS productId,
        image_url AS imageUrl
     FROM ${INVENTORY_IMAGES_TABLE}
     WHERE product_id IN (${placeholders})
     ORDER BY id DESC`,
    productIds,
  );

  return rows;
}

export async function listInventory(filters: InventoryListFilters): Promise<InventoryListResponse> {
  await ensureInventorySchema();

  const q = sanitizeText(filters.q, 120);
  const type = sanitizeText(filters.type, 120);
  const color = sanitizeText(filters.color, 120);
  const caliber = sanitizeText(filters.caliber, 120);
  const inStock = filters.inStock ?? "all";
  const hasDial = filters.hasDial ?? "all";
  const quantityCompare = filters.quantityCompare;
  const quantityValue =
    typeof filters.quantityValue === "number" && Number.isFinite(filters.quantityValue)
      ? filters.quantityValue
      : null;

  const pageSize = Math.min(asPage(filters.pageSize, DEFAULT_PAGE_SIZE), MAX_PAGE_SIZE);
  const requestedPage = asPage(filters.page, DEFAULT_PAGE);

  let whereSql = " WHERE 1 = 1";
  const whereParams: Array<string | number> = [];

  if (q) {
    const token = `%${q}%`;
    whereSql +=
      " AND (p.quantity LIKE ? OR p.model_no LIKE ? OR p.product_type LIKE ? OR p.color LIKE ? OR p.caliber LIKE ?)";
    whereParams.push(token, token, token, token, token);
  }

  if (type) {
    whereSql += " AND p.product_type = ?";
    whereParams.push(type);
  }

  if (color) {
    whereSql += " AND p.color = ?";
    whereParams.push(color);
  }

  if (caliber) {
    whereSql += " AND p.caliber = ?";
    whereParams.push(caliber);
  }

  if (inStock === "true") {
    whereSql += " AND p.in_stock = 1";
  } else if (inStock === "false") {
    whereSql += " AND p.in_stock = 0";
  }

  if (hasDial === "true") {
    whereSql += " AND p.has_dial = 1";
  } else if (hasDial === "false") {
    whereSql += " AND p.has_dial = 0";
  }

  if (quantityCompare && quantityValue !== null) {
    whereSql +=
      quantityCompare === "lt"
        ? " AND p.quantity REGEXP ? AND CAST(p.quantity AS DECIMAL(20,4)) < ?"
        : " AND p.quantity REGEXP ? AND CAST(p.quantity AS DECIMAL(20,4)) > ?";
    whereParams.push(NUMERIC_QUANTITY_REGEX, quantityValue);
  }

  const [countRows] = await db.query<CountRow[]>(
    `SELECT COUNT(*) AS totalItems
     FROM ${PRODUCTS_TABLE} p${whereSql}`,
    whereParams,
  );

  const totalItems = Number(countRows[0]?.totalItems ?? 0);
  const totalPages = totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0;
  const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : DEFAULT_PAGE;
  const offset = (page - 1) * pageSize;

  const [rows] = await db.query<InventoryRow[]>(
    `${PRODUCT_SELECT_SQL}${whereSql}
     ORDER BY p.updated_at DESC, p.id DESC
     LIMIT ? OFFSET ?`,
    [...whereParams, pageSize, offset],
  );

  const productIds = rows.map((row) => row.id);
  const images = await getImageRowsForProductIds(productIds);

  return {
    items: mapInventory(rows, images),
    pagination: {
      page,
      pageSize,
      totalItems,
      totalPages,
      hasNextPage: totalPages > 0 && page < totalPages,
      hasPreviousPage: page > DEFAULT_PAGE,
    },
  };
}

export async function getInventoryById(id: number): Promise<InventoryItem | null> {
  await ensureInventorySchema();

  const [rows] = await db.query<InventoryRow[]>(
    `${PRODUCT_SELECT_SQL} WHERE p.id = ?`,
    [id],
  );

  if (!rows.length) {
    return null;
  }

  const images = await getImageRowsForProductIds([id]);
  return mapInventory(rows, images)[0] ?? null;
}

function buildPayloadCommon(data: {
  modelId: unknown;
  modelNo: unknown;
  colorId: unknown;
  color: unknown;
  caliberId: unknown;
  caliber: unknown;
  type: unknown;
  quantity: unknown;
  description: unknown;
  inStock: unknown;
  hasDial: unknown;
  imageUrls: string[];
}): InventoryMutationPayload {
  return {
    modelId: parsePositiveInt(data.modelId),
    modelNo: sanitizeText(data.modelNo, 120),
    colorId: parsePositiveInt(data.colorId),
    color: sanitizeText(data.color, 120),
    caliberId: parsePositiveInt(data.caliberId),
    caliber: sanitizeText(data.caliber, 120),
    type: sanitizeText(data.type, 120),
    quantity: sanitizeText(data.quantity, 255),
    description: sanitizeText(data.description, 5000),
    inStock: parseBoolean(data.inStock, true),
    hasDial: parseBoolean(data.hasDial, false),
    imageUrls: dedupeStrings(data.imageUrls),
  };
}

function validatePayload(payload: InventoryMutationPayload): string | null {
  if ((!payload.modelId && !payload.modelNo) || (!payload.colorId && !payload.color) || (!payload.caliberId && !payload.caliber)) {
    return "modelNo/modelId, color/colorId, and caliber/caliberId are required.";
  }

  if (!payload.type || !payload.quantity) {
    return "type and quantity are required.";
  }

  return null;
}

export function parseInventoryJsonPayload(payload: unknown): JsonParseResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const row = payload as Record<string, unknown>;
  const imageUrls = Array.isArray(row.imageUrls)
    ? row.imageUrls.map((value) => sanitizeText(value, 2048)).filter(Boolean)
    : [];

  const parsed = buildPayloadCommon({
    modelId: row.modelId,
    modelNo: row.modelNo,
    colorId: row.colorId,
    color: row.color,
    caliberId: row.caliberId,
    caliber: row.caliber,
    type: row.type,
    quantity: row.quantity,
    description: row.description,
    inStock: row.inStock,
    hasDial: row.hasDial,
    imageUrls,
  });

  const validationError = validatePayload(parsed);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return { ok: true, data: parsed };
}

function getFormDataValueMap(formData: FormData): FormDataValueMap {
  return {
    modelId: formData.get("modelId"),
    modelNo: formData.get("modelNo"),
    colorId: formData.get("colorId"),
    color: formData.get("color"),
    caliberId: formData.get("caliberId"),
    caliber: formData.get("caliber"),
    type: formData.get("type"),
    quantity: formData.get("quantity"),
    description: formData.get("description"),
    inStock: formData.get("inStock"),
    hasDial: formData.get("hasDial"),
    existingImageUrls: formData.get("existingImageUrls"),
  };
}

function parseExistingImageUrls(raw: FormDataEntryValue | null): string[] {
  if (!raw || typeof raw !== "string") {
    return [];
  }

  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }

    return parsed.map((value) => sanitizeText(value, 2048)).filter(Boolean);
  } catch {
    return [];
  }
}

export function parseInventoryMultipartPayload(formData: FormData): FormParseResult {
  const values = getFormDataValueMap(formData);
  const parsed = buildPayloadCommon({
    modelId: values.modelId,
    modelNo: values.modelNo,
    colorId: values.colorId,
    color: values.color,
    caliberId: values.caliberId,
    caliber: values.caliber,
    type: values.type,
    quantity: values.quantity,
    description: values.description,
    inStock: values.inStock,
    hasDial: values.hasDial,
    imageUrls: parseExistingImageUrls(values.existingImageUrls),
  });

  const validationError = validatePayload(parsed);
  if (validationError) {
    return { ok: false, error: validationError };
  }

  return { ok: true, data: parsed };
}

export function extractImageFiles(formData: FormData): File[] {
  return formData
    .getAll("images")
    .filter((entry): entry is File => entry instanceof File && entry.size > 0);
}

function normalizeUploadFilename(filename: string, fallbackIndex: number): string {
  const baseName = sanitizeText(filename, 80)
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  if (baseName) {
    return baseName;
  }

  return `inventory-${Date.now()}-${fallbackIndex}.jpg`;
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = await globalThis.crypto.subtle.digest("SHA-256", bytes.slice().buffer as ArrayBuffer);
  const hash = new Uint8Array(digest);
  return Array.from(hash)
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeMimeType(value: string): string {
  return value.split(";")[0]?.trim().toLowerCase() ?? "";
}

async function prepareUploadFromBytes(
  bytes: Uint8Array,
  mimeTypeInput: string,
  originalFileNameInput: string,
  fallbackIndex: number,
): Promise<ValidatedInventoryImageUpload> {
  const mimeType = normalizeMimeType(mimeTypeInput);
  if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
    throw new Error("Unsupported image type. Allowed: jpg, png, webp.");
  }

  if (bytes.byteLength > MAX_IMAGE_SIZE_BYTES) {
    throw new Error("Image exceeds 5MB limit.");
  }

  const checksum = await sha256Hex(bytes);
  return {
    mimeType,
    originalFileName: normalizeUploadFilename(originalFileNameInput, fallbackIndex),
    checksum,
    bytes: Buffer.from(bytes),
  };
}

export async function uploadInventoryImages(
  files: File[],
): Promise<{ ok: true; uploads: PreparedInventoryImageUpload[] } | { ok: false; error: string }> {
  if (!files.length) {
    return { ok: true, uploads: [] };
  }

  let imagekit;
  try {
    imagekit = getImagekitClient();
  } catch (error) {
    const message = error instanceof Error ? error.message : "ImageKit is not configured.";
    return { ok: false, error: message };
  }

  const uniqueFileHashes = new Set<string>();
  const uploads: PreparedInventoryImageUpload[] = [];

  for (let index = 0; index < files.length; index += 1) {
    const file = files[index];
    try {
      const upload = await prepareUploadFromBytes(
        new Uint8Array(await file.arrayBuffer()),
        file.type,
        file.name,
        index,
      );

      if (uniqueFileHashes.has(upload.checksum)) {
        continue;
      }

      const imagekitResponse = await imagekit.upload({
        file: upload.bytes,
        fileName: upload.originalFileName,
        folder: "/stock-products",
        useUniqueFileName: true,
      });

      const imageUrl = sanitizeText(imagekitResponse.url, 2048);
      const fileId = sanitizeText(imagekitResponse.fileId, 255);
      if (!imageUrl || !fileId) {
        throw new Error("ImageKit upload response missing url or fileId.");
      }

      uniqueFileHashes.add(upload.checksum);
      uploads.push({
        imageUrl,
        fileId,
        checksum: upload.checksum,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Image upload failed.";
      return { ok: false, error: `${file.name}: ${message}` };
    }
  }

  return { ok: true, uploads };
}

async function materializeDesiredImageUrls(
  connection: PoolConnection,
  productId: number,
  modelNo: string,
  desiredImageUrls: string[],
  preparedUploads: PreparedInventoryImageUpload[],
): Promise<Array<{ id: number; imageUrl: string }>> {
  const [currentImageRows] = await connection.query<InventoryImageStorageRow[]>(
    `SELECT
        id,
        image_url AS imageUrl
     FROM ${INVENTORY_IMAGES_TABLE}
     WHERE product_id = ?`,
    [productId],
  );

  const currentByUrl = new Map<string, { id: number; imageUrl: string }>();
  for (const row of currentImageRows) {
    currentByUrl.set(sanitizeText(row.imageUrl, 2048), row);
  }

  const keptIds = new Set<number>();
  const materializedRows: Array<{ id: number; imageUrl: string }> = [];
  const uniqueDesiredUrls = dedupeStrings(desiredImageUrls);

  for (let index = 0; index < uniqueDesiredUrls.length; index += 1) {
    const desiredUrl = uniqueDesiredUrls[index];
    const existing = currentByUrl.get(desiredUrl);

    if (existing) {
      keptIds.add(existing.id);
      materializedRows.push({ id: existing.id, imageUrl: desiredUrl });
      continue;
    }

    const [insertResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO ${INVENTORY_IMAGES_TABLE} (
        product_id,
        model_no,
        image_url,
        storage_type
      ) VALUES (?, ?, ?, 'url')`,
      [productId, modelNo, desiredUrl],
    );
    currentByUrl.set(desiredUrl, {
      id: insertResult.insertId,
      imageUrl: desiredUrl,
    });
    keptIds.add(insertResult.insertId);
    materializedRows.push({ id: insertResult.insertId, imageUrl: desiredUrl });
  }

  for (const upload of preparedUploads) {
    const desiredUrl = sanitizeText(upload.imageUrl, 2048);
    if (!desiredUrl) {
      continue;
    }

    const existing = currentByUrl.get(desiredUrl);
    if (existing) {
      keptIds.add(existing.id);
      if (!materializedRows.some((row) => row.id === existing.id)) {
        materializedRows.push({ id: existing.id, imageUrl: desiredUrl });
      }
      continue;
    }

    const [insertResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO ${INVENTORY_IMAGES_TABLE} (
        product_id,
        model_no,
        image_url,
        storage_type
      ) VALUES (?, ?, ?, 'url')`,
      [productId, modelNo, desiredUrl],
    );
    currentByUrl.set(desiredUrl, {
      id: insertResult.insertId,
      imageUrl: desiredUrl,
    });
    keptIds.add(insertResult.insertId);
    materializedRows.push({ id: insertResult.insertId, imageUrl: desiredUrl });
  }

  const idsToDelete = currentImageRows
    .map((row) => row.id)
    .filter((rowId) => !keptIds.has(rowId));
  if (idsToDelete.length) {
    const placeholders = idsToDelete.map(() => "?").join(", ");
    await connection.query(
      `DELETE FROM ${INVENTORY_IMAGES_TABLE}
       WHERE id IN (${placeholders})`,
      idsToDelete,
    );
  }

  return materializedRows;
}

export async function createInventoryItem(
  payload: InventoryMutationPayload,
  preparedUploads: PreparedInventoryImageUpload[] = [],
): Promise<InventoryItem> {
  await ensureInventorySchema();
  const connection = await db.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const model = await resolveModelRecord(connection, payload.modelNo, payload.modelId);
    const color = await resolveColorRecord(connection, payload.color, payload.colorId);
    const caliber = await resolveCaliberRecord(connection, payload.caliber, payload.caliberId);

    const [insertResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO ${PRODUCTS_TABLE} (
        model_id,
        model_no,
        color_id,
        color,
        caliber_id,
        caliber,
        product_type,
        quantity,
        description,
        in_stock,
        has_dial
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        model.id,
        model.modelNo,
        color.id,
        color.colorName,
        caliber.id,
        caliber.caliberName,
        payload.type,
        payload.quantity,
        toNullableText(payload.description),
        payload.inStock ? 1 : 0,
        payload.hasDial ? 1 : 0,
      ],
    );

    await materializeDesiredImageUrls(
      connection,
      insertResult.insertId,
      model.modelNo,
      payload.imageUrls,
      preparedUploads,
    );

    await connection.commit();
    transactionStarted = false;

    const created = await getInventoryById(insertResult.insertId);
    if (!created) {
      throw new Error("Failed to load created inventory item.");
    }
    return created;
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function updateInventoryItem(
  id: number,
  payload: InventoryMutationPayload,
  preparedUploads: PreparedInventoryImageUpload[] = [],
): Promise<InventoryItem | null> {
  await ensureInventorySchema();
  const connection = await db.getConnection();
  let transactionStarted = false;

  try {
    await connection.beginTransaction();
    transactionStarted = true;

    const model = await resolveModelRecord(connection, payload.modelNo, payload.modelId);
    const color = await resolveColorRecord(connection, payload.color, payload.colorId);
    const caliber = await resolveCaliberRecord(connection, payload.caliber, payload.caliberId);

    const [updateResult] = await connection.query<ResultSetHeader>(
      `UPDATE ${PRODUCTS_TABLE}
       SET
         model_id = ?,
         model_no = ?,
         color_id = ?,
         color = ?,
         caliber_id = ?,
         caliber = ?,
         product_type = ?,
         quantity = ?,
         description = ?,
         in_stock = ?,
         has_dial = ?
       WHERE id = ?`,
      [
        model.id,
        model.modelNo,
        color.id,
        color.colorName,
        caliber.id,
        caliber.caliberName,
        payload.type,
        payload.quantity,
        toNullableText(payload.description),
        payload.inStock ? 1 : 0,
        payload.hasDial ? 1 : 0,
        id,
      ],
    );

    if (updateResult.affectedRows === 0) {
      await connection.rollback();
      transactionStarted = false;
      return null;
    }

    await materializeDesiredImageUrls(connection, id, model.modelNo, payload.imageUrls, preparedUploads);
    await connection.query(
      `UPDATE ${INVENTORY_IMAGES_TABLE}
       SET model_no = ?
       WHERE product_id = ?`,
      [model.modelNo, id],
    );

    await connection.commit();
    transactionStarted = false;

    return await getInventoryById(id);
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    throw error;
  } finally {
    connection.release();
  }
}

export async function deleteInventoryItem(id: number): Promise<boolean> {
  await ensureInventorySchema();
  await db.query(
    `DELETE FROM ${INVENTORY_IMAGES_TABLE}
     WHERE product_id = ?`,
    [id],
  );

  const [result] = await db.query<ResultSetHeader>(
    `DELETE FROM ${PRODUCTS_TABLE} WHERE id = ?`,
    [id],
  );

  return result.affectedRows > 0;
}

export async function listInventoryModels(): Promise<Array<{ id: number; modelNo: string }>> {
  await ensureInventorySchema();

  const [rows] = await db.query<Array<RowDataPacket & { id: number; modelNo: string }>>(
    `SELECT DISTINCT
        p.model_id AS id,
        p.model_no AS modelNo
     FROM ${PRODUCTS_TABLE} p
     WHERE TRIM(p.model_no) <> ''
     ORDER BY p.model_no ASC`,
  );

  return rows
    .map((row) => ({
      id: Number(row.id ?? 0),
      modelNo: sanitizeText(row.modelNo, 120),
    }))
    .filter((row) => row.modelNo);
}

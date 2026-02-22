import { db } from "@/lib/db";

export const PRODUCTS_TABLE = "stock_products";
export const PRODUCT_IMAGES_TABLE = "stock_product_images";

export interface ProductImageInput {
  imageUrl: string;
  fileId: string;
}

export interface ProductInput {
  modelNo: string;
  name: string;
  description: string;
  color: string;
  type: string;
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
    model_no AS modelNo,
    name,
    description,
    color,
    product_type AS type,
    in_stock AS inStock,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM ${PRODUCTS_TABLE}
`;

export async function ensureProductSchema(): Promise<void> {
  if (schemaReady) {
    return;
  }

  if (!schemaPromise) {
    schemaPromise = (async () => {
      await db.query(`
        CREATE TABLE IF NOT EXISTS ${PRODUCTS_TABLE} (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          model_no VARCHAR(120) NOT NULL,
          name VARCHAR(180) NOT NULL,
          description TEXT NULL,
          color VARCHAR(120) NOT NULL,
          product_type VARCHAR(120) NOT NULL,
          in_stock TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          UNIQUE KEY uq_model_no (model_no),
          KEY idx_name (name),
          KEY idx_type (product_type),
          KEY idx_in_stock (in_stock),
          KEY idx_updated_at (updated_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      await db.query(`
        CREATE TABLE IF NOT EXISTS ${PRODUCT_IMAGES_TABLE} (
          id INT UNSIGNED NOT NULL AUTO_INCREMENT,
          product_id INT UNSIGNED NOT NULL,
          image_url TEXT NOT NULL,
          imagekit_file_id VARCHAR(255) NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          KEY idx_product_id (product_id),
          CONSTRAINT fk_product_images_product
            FOREIGN KEY (product_id)
            REFERENCES ${PRODUCTS_TABLE}(id)
            ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
      `);

      schemaReady = true;
    })();
  }

  await schemaPromise;
}

export function parseProductInput(payload: unknown): ParseResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const row = payload as Record<string, unknown>;

  const parsed: ProductInput = {
    modelNo: asText(row.modelNo),
    name: asText(row.name),
    description: asText(row.description),
    color: asText(row.color),
    type: asText(row.type),
    inStock: asBoolean(row.inStock),
    images: asImages(row.images),
  };

  if (!parsed.modelNo || !parsed.name || !parsed.color || !parsed.type) {
    return {
      ok: false,
      error: "modelNo, name, color, and type are required",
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
  return text === "true" || text === "1" || text === "yes" || text === "in";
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

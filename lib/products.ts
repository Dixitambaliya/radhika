import { db } from "@/lib/db";

export const PRODUCTS_TABLE = "stock_products";
export const PRODUCT_IMAGES_TABLE = "stock_product_images";
export const PRODUCT_MODELS_TABLE = "stock_models";

export interface ProductImageInput {
  imageUrl: string;
  fileId: string;
}

export interface ProductInput {
  modelNo: string;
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
    model_no AS modelNo,
    quantity,
    description,
    color,
    caliber,
    in_stock AS inStock,
    created_at AS createdAt,
    updated_at AS updatedAt
  FROM ${PRODUCTS_TABLE}
`;


export function parseProductInput(payload: unknown): ParseResult {
  if (!payload || typeof payload !== "object") {
    return { ok: false, error: "Invalid request body" };
  }

  const row = payload as Record<string, unknown>;
  const hasInStockValue = Object.prototype.hasOwnProperty.call(row, "inStock");
  const parsedInStock = hasInStockValue ? asBoolean(row.inStock) : true;
  const parsedImages = asImages(row.images);

  const parsed: ProductInput = {
    modelNo: asText(row.modelNo),
    quantity: asText(row.quantity),
    description: asText(row.description),
    color: asText(row.color),
    caliber: asText(row.caliber),
    inStock: parsedInStock,
    images: parsedImages,
  };

  if (
    !parsed.modelNo ||
    !parsed.quantity ||
    !parsed.color ||
    !parsed.caliber
  ) {
    return {
      ok: false,
      error: "modelNo, quantity, color, and caliber are required",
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

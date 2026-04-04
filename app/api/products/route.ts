import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  resolveCaliberRecord,
  resolveColorRecord,
  ensureProductSchema,
  PRODUCT_IMAGES_TABLE,
  PRODUCT_SELECT_SQL,
  PRODUCTS_TABLE,
  parseProductInput,
  resolveModelRecord,
  toNullableText,
} from "@/lib/products";
import { deriveInStockFromQuantity } from "@/lib/stock-status";

type ProductRow = RowDataPacket & {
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

type ProductImageRow = RowDataPacket & {
  id: number;
  productId: number;
  imageUrl: string;
  fileId: string;
};

type ProductCountRow = RowDataPacket & {
  totalItems: number;
};

type ProductResponse = Omit<ProductRow, "inStock" | "hasDial"> & {
  inStock: boolean;
  hasDial: boolean;
  images: Array<{
    id: number;
    imageUrl: string;
    fileId: string;
  }>;
};

type ProductListResponse = {
  items: ProductResponse[];
  pagination: {
    page: number;
    pageSize: number;
    totalItems: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
  };
};

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;
const NUMERIC_QUANTITY_REGEX = "^[-]?[0-9]+([.][0-9]+)?$";

function asPositiveInt(value: string | null, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

function normalizeProducts(rows: ProductRow[], imageRows: ProductImageRow[]): ProductResponse[] {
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

export async function GET(request: Request) {
  try {
    await ensureProductSchema();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const type = searchParams.get("type")?.trim() ?? "";
    const color = searchParams.get("color")?.trim() ?? "";
    const caliber = searchParams.get("caliber")?.trim() ?? "";
    const inStock = searchParams.get("inStock")?.trim() ?? "all";
    const hasDial = searchParams.get("hasDial")?.trim() ?? "all";
    const quantityCompareRaw = searchParams.get("quantityCompare")?.trim().toLowerCase() ?? "";
    const quantityValueRaw = searchParams.get("quantityValue")?.trim() ?? "";
    const hasQuantityCompare = Boolean(quantityCompareRaw);
    const hasQuantityValue = Boolean(quantityValueRaw);

    if (hasQuantityCompare !== hasQuantityValue) {
      return NextResponse.json(
        { error: "quantityCompare and quantityValue must be provided together" },
        { status: 400 },
      );
    }

    let quantityCompare: "lt" | "gt" | null = null;
    let quantityValue: number | null = null;

    if (hasQuantityCompare && hasQuantityValue) {
      if (quantityCompareRaw !== "lt" && quantityCompareRaw !== "gt") {
        return NextResponse.json(
          { error: "quantityCompare must be one of: lt, gt" },
          { status: 400 },
        );
      }

      const parsedQuantityValue = Number.parseFloat(quantityValueRaw);
      if (!Number.isFinite(parsedQuantityValue) || parsedQuantityValue < 0) {
        return NextResponse.json(
          { error: "quantityValue must be a valid non-negative number" },
          { status: 400 },
        );
      }

      quantityCompare = quantityCompareRaw;
      quantityValue = parsedQuantityValue;
    }

    const requestedPage = asPositiveInt(searchParams.get("page"), DEFAULT_PAGE);
    const requestedPageSize = asPositiveInt(searchParams.get("pageSize"), DEFAULT_PAGE_SIZE);
    const pageSize = Math.min(requestedPageSize, MAX_PAGE_SIZE);

    let whereSql = " WHERE 1 = 1";
    const filterParams: Array<string | number> = [];

    if (q) {
      const token = `%${q}%`;
      whereSql +=
        " AND (p.quantity LIKE ? OR p.model_no LIKE ? OR p.product_type LIKE ? OR p.color LIKE ? OR p.caliber LIKE ?)";
      filterParams.push(token, token, token, token, token);
    }

    if (type) {
      whereSql += " AND p.product_type = ?";
      filterParams.push(type);
    }

    if (color) {
      whereSql += " AND p.color = ?";
      filterParams.push(color);
    }

    if (caliber) {
      whereSql += " AND p.caliber = ?";
      filterParams.push(caliber);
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
      filterParams.push(NUMERIC_QUANTITY_REGEX, quantityValue);
    }

    const [countRows] = await db.query<ProductCountRow[]>(
      `SELECT COUNT(*) AS totalItems
       FROM ${PRODUCTS_TABLE} p${whereSql}`,
      filterParams,
    );

    const totalItems = Number(countRows[0]?.totalItems ?? 0);
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0;
    const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : DEFAULT_PAGE;
    const offset = (page - 1) * pageSize;

    const queryParams: Array<string | number> = [...filterParams, pageSize, offset];
    const [rows] = await db.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL}${whereSql}
       ORDER BY p.updated_at DESC, p.id DESC
       LIMIT ? OFFSET ?`,
      queryParams,
    );

    const responseBase: Omit<ProductListResponse, "items"> = {
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPreviousPage: page > DEFAULT_PAGE,
      },
    };

    if (!rows.length) {
      return NextResponse.json({
        ...responseBase,
        items: [],
      });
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

    return NextResponse.json({
      ...responseBase,
      items: normalizeProducts(rows, imageRows),
    });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  await ensureProductSchema();
  const connection = await db.getConnection();

  try {

    const body = await request.json();
    const parsed = parseProductInput(body);

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await connection.beginTransaction();

    const payload = parsed.data;
    const model = await resolveModelRecord(connection, payload.modelNo, payload.modelId);
    const color = await resolveColorRecord(connection, payload.color, payload.colorId);
    const caliber = await resolveCaliberRecord(connection, payload.caliber, payload.caliberId);
    const inStock = deriveInStockFromQuantity(payload.quantity, payload.inStock);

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
        inStock ? 1 : 0,
        payload.hasDial ? 1 : 0,
      ],
    );

    for (const image of payload.images) {
      await connection.query(
        `INSERT INTO ${PRODUCT_IMAGES_TABLE} (
          product_id,
          image_url,
          imagekit_file_id
        ) VALUES (?, ?, ?)`,
        [insertResult.insertId, image.imageUrl, image.fileId],
      );
    }

    await connection.commit();

    const [productRows] = await db.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE p.id = ?`,
      [insertResult.insertId],
    );

    const [imageRows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          product_id AS productId,
          image_url AS imageUrl,
          imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE product_id = ?
       ORDER BY id DESC`,
      [insertResult.insertId],
    );

    return NextResponse.json(normalizeProducts(productRows, imageRows)[0], { status: 201 });
  } catch (error) {
    await connection.rollback();
    console.error(error);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  } finally {
    connection.release();
  }
}

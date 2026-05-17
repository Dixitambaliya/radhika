import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getImagekitClient } from "@/lib/imagekit";
import {
  resolveCaliberRecord,
  resolveColorRecord,
  ensureProductSchema,
  PRODUCT_IMAGES_TABLE,
  PRODUCT_SELECT_SQL,
  PRODUCTS_TABLE,
  ACTIVITY_LOGS_TABLE,
  parseProductInput,
  resolveModelRecord,
  toNullableText,
} from "@/lib/products";
import { deriveInStockFromQuantity } from "@/lib/stock-status";

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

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

async function parseProductId(context: ProductRouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

function normalizeProduct(
  row: ProductRow,
  images: ProductImageRow[],
): {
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
  images: Array<{ id: number; imageUrl: string; fileId: string }>;
} {
  const normalizedImages = images.map((image) => ({
    id: image.id,
    imageUrl: image.imageUrl,
    fileId: image.fileId,
  }));

  return {
    ...row,
    inStock: row.inStock === 1,
    hasDial: row.hasDial === 1,
    images: normalizedImages,
  };
}

export async function GET(_request: Request, context: ProductRouteContext) {
  try {
    await ensureProductSchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [rows] = await db.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE p.id = ?`,
      [productId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const [imageRows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          product_id AS productId,
          image_url AS imageUrl,
          imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE product_id = ?
       ORDER BY id DESC`,
      [productId],
    );

    return NextResponse.json(normalizeProduct(rows[0], imageRows));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to load product" }, { status: 500 });
  }
}

export async function PUT(request: Request, context: ProductRouteContext) {
  await ensureProductSchema();
  const connection = await db.getConnection();
  let transactionStarted = false;

  try {
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = parseProductInput(body);

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    await connection.beginTransaction();
    transactionStarted = true;

    const [currentRows] = await connection.query<ProductRow[]>(
      `SELECT quantity FROM ${PRODUCTS_TABLE} WHERE id = ?`,
      [productId],
    );

    if (currentRows.length === 0) {
      await connection.rollback();
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const oldQuantity = currentRows[0].quantity;

    const payload = parsed.data;
    const model = await resolveModelRecord(connection, payload.modelNo, payload.modelId);
    const color = await resolveColorRecord(connection, payload.color, payload.colorId);
    const caliber = await resolveCaliberRecord(connection, payload.caliber, payload.caliberId);
    const inStock = deriveInStockFromQuantity(payload.quantity, payload.inStock);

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
         has_dial = ?,
         updated_at = CURRENT_TIMESTAMP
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
        inStock ? 1 : 0,
        payload.hasDial ? 1 : 0,
        productId,
      ],
    );

    if (updateResult.affectedRows === 0) {
      await connection.rollback();
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    if (oldQuantity !== payload.quantity) {
      await connection.query(
        `INSERT INTO ${ACTIVITY_LOGS_TABLE} (
          product_id,
          action,
          field,
          old_value,
          new_value
        ) VALUES (?, ?, ?, ?, ?)`,
        [productId, "updated", "quantity", oldQuantity, payload.quantity],
      );
    }

    await connection.commit();
    transactionStarted = false;

    const [rows] = await db.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE p.id = ?`,
      [productId],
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
      [productId],
    );

    return NextResponse.json(normalizeProduct(rows[0], imageRows));
  } catch (error) {
    if (transactionStarted) {
      await connection.rollback();
    }
    console.error(error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
  } finally {
    connection.release();
  }
}

export async function DELETE(_request: Request, context: ProductRouteContext) {
  try {
    await ensureProductSchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [imageRows] = await db.query<Array<RowDataPacket & { fileId: string }>>(
      `SELECT imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE product_id = ?`,
      [productId],
    );

    let imagekit = null;
    try {
      imagekit = getImagekitClient();
    } catch (configError) {
      console.error("ImageKit not configured, skipping remote image deletion.", configError);
    }

    for (const row of imageRows) {
      if (!imagekit) {
        break;
      }

      try {
        await imagekit.deleteFile(row.fileId);
      } catch (imageError) {
        console.error("Image delete failed for fileId:", row.fileId, imageError);
      }
    }

    const [deleteResult] = await db.query<ResultSetHeader>(
      `DELETE FROM ${PRODUCTS_TABLE} WHERE id = ?`,
      [productId],
    );

    if (deleteResult.affectedRows === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Product deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}

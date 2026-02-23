import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getImagekitClient } from "@/lib/imagekit";
import {
  PRODUCT_IMAGES_TABLE,
  PRODUCT_SELECT_SQL,
  PRODUCTS_TABLE,
  ensureProductSchema,
  parseProductInput,
  toNullableText,
} from "@/lib/products";

type ProductRouteContext = {
  params: Promise<{ id: string }>;
};

type ProductRow = RowDataPacket & {
  id: number;
  modelNo: string;
  name: string;
  description: string | null;
  color: string;
  type: string;
  inStock: 0 | 1;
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
  modelNo: string;
  name: string;
  description: string | null;
  color: string;
  type: string;
  inStock: boolean;
  createdAt: string;
  updatedAt: string;
  images: Array<{ id: number; imageUrl: string; fileId: string }>;
} {
  return {
    ...row,
    inStock: row.inStock === 1,
    images: images.map((image) => ({
      id: image.id,
      imageUrl: image.imageUrl,
      fileId: image.fileId,
    })),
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
      `${PRODUCT_SELECT_SQL} WHERE id = ?`,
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
  try {
    await ensureProductSchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = parseProductInput(body);

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const payload = parsed.data;

    const [updateResult] = await db.query<ResultSetHeader>(
      `UPDATE ${PRODUCTS_TABLE}
       SET
         model_no = ?,
         name = ?,
         description = ?,
         color = ?,
         product_type = ?,
         in_stock = ?
       WHERE id = ?`,
      [
        payload.modelNo,
        payload.name,
        toNullableText(payload.description),
        payload.color,
        payload.type,
        payload.inStock ? 1 : 0,
        productId,
      ],
    );

    if (updateResult.affectedRows === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const [rows] = await db.query<ProductRow[]>(
      `${PRODUCT_SELECT_SQL} WHERE id = ?`,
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
    console.error(error);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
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

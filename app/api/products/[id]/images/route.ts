import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_IMAGES_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type ProductImagesContext = {
  params: Promise<{ id: string }>;
};

type ProductImageRow = RowDataPacket & {
  id: number;
  imageUrl: string;
  fileId: string;
};

async function parseProductId(context: ProductImagesContext): Promise<number | null> {
  const { id } = await context.params;
  const productId = Number.parseInt(id, 10);
  if (Number.isNaN(productId) || productId <= 0) {
    return null;
  }
  return productId;
}

export async function GET(_request: Request, context: ProductImagesContext) {
  try {
    await ensureProductSchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [rows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          image_url AS imageUrl,
          imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE product_id = ?
       ORDER BY id DESC`,
      [productId],
    );

    return NextResponse.json(rows);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch product images" }, { status: 500 });
  }
}

export async function POST(request: Request, context: ProductImagesContext) {
  try {
    await ensureProductSchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [productRows] = await db.query<Array<RowDataPacket & { id: number }>>(
      `SELECT id FROM ${PRODUCTS_TABLE} WHERE id = ?`,
      [productId],
    );

    if (!productRows.length) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      imageUrl?: string;
      fileId?: string;
    };

    const imageUrl = String(body.imageUrl ?? "").trim();
    const fileId = String(body.fileId ?? "").trim();

    if (!imageUrl || !fileId) {
      return NextResponse.json({ error: "imageUrl and fileId are required" }, { status: 400 });
    }

    const [insertResult] = await db.query<ResultSetHeader>(
      `INSERT INTO ${PRODUCT_IMAGES_TABLE} (product_id, image_url, imagekit_file_id)
       VALUES (?, ?, ?)`,
      [productId, imageUrl, fileId],
    );

    const [rows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          image_url AS imageUrl,
          imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE id = ?`,
      [insertResult.insertId],
    );

    return NextResponse.json(rows[0], { status: 201 });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to add image" }, { status: 500 });
  }
}

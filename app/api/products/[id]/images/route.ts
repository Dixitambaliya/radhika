import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureInventorySchema, INVENTORY_IMAGES_TABLE } from "@/lib/inventory";
import { PRODUCTS_TABLE } from "@/lib/products";

type ProductImagesContext = {
  params: Promise<{ id: string }>;
};

type ProductImageRow = RowDataPacket & {
  id: number;
  imageUrl: string;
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
    await ensureInventorySchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [rows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          image_url AS imageUrl
       FROM ${INVENTORY_IMAGES_TABLE}
       WHERE product_id = ?
       ORDER BY id DESC`,
      [productId],
    );

    return NextResponse.json(
      rows.map((row) => ({
        ...row,
        fileId: String(row.id),
      })),
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch product images" }, { status: 500 });
  }
}

export async function POST(request: Request, context: ProductImagesContext) {
  try {
    await ensureInventorySchema();
    const productId = await parseProductId(context);

    if (!productId) {
      return NextResponse.json({ error: "Invalid product id" }, { status: 400 });
    }

    const [productRows] = await db.query<Array<RowDataPacket & { id: number; modelNo: string }>>(
      `SELECT id, model_no AS modelNo
       FROM ${PRODUCTS_TABLE}
       WHERE id = ?`,
      [productId],
    );

    if (!productRows.length) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    const body = (await request.json()) as {
      imageUrl?: string;
    };

    const imageUrl = String(body.imageUrl ?? "").trim();

    if (!imageUrl) {
      return NextResponse.json({ error: "imageUrl is required" }, { status: 400 });
    }

    const [insertResult] = await db.query<ResultSetHeader>(
      `INSERT INTO ${INVENTORY_IMAGES_TABLE} (product_id, model_no, image_url)
       VALUES (?, ?, ?)`,
      [productId, productRows[0].modelNo, imageUrl],
    );

    const [rows] = await db.query<ProductImageRow[]>(
      `SELECT
          id,
          image_url AS imageUrl
       FROM ${INVENTORY_IMAGES_TABLE}
       WHERE id = ?`,
      [insertResult.insertId],
    );

    return NextResponse.json(
      {
        ...rows[0],
        fileId: String(rows[0].id),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to add image" }, { status: 500 });
  }
}


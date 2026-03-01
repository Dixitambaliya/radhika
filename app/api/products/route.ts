import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  PRODUCT_IMAGES_TABLE,
  PRODUCT_MODELS_TABLE,
  PRODUCT_SELECT_SQL,
  PRODUCTS_TABLE,
  parseProductInput,
  toNullableText,
} from "@/lib/products";

type ProductRow = RowDataPacket & {
  id: number;
  modelNo: string;
  quantity: string;
  description: string | null;
  color: string;
  caliber: string;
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

type ProductResponse = Omit<ProductRow, "inStock"> & {
  inStock: boolean;
  images: Array<{
    id: number;
    imageUrl: string;
    fileId: string;
  }>;
};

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
      images,
    };
  });
}

export async function GET(request: Request) {
  try {

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const caliber = searchParams.get("caliber")?.trim() ?? searchParams.get("type")?.trim() ?? "";
    const inStock = searchParams.get("inStock")?.trim() ?? "all";

    let sql = `${PRODUCT_SELECT_SQL} WHERE 1 = 1`;
    const params: string[] = [];

    if (q) {
      const token = `%${q}%`;
      sql += " AND (quantity LIKE ? OR model_no LIKE ?)";
      params.push(token, token);
    }

    if (caliber) {
      sql += " AND caliber = ?";
      params.push(caliber);
    }

    if (inStock === "true") {
      sql += " AND in_stock = 1";
    } else if (inStock === "false") {
      sql += " AND in_stock = 0";
    }

    sql += " ORDER BY updated_at DESC, id DESC";

    const [rows] = await db.query<ProductRow[]>(sql, params);

    if (!rows.length) {
      return NextResponse.json([]);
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

    return NextResponse.json(normalizeProducts(rows, imageRows));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch products" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const connection = await db.getConnection();

  try {

    const body = await request.json();
    const parsed = parseProductInput(body);

    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const payload = parsed.data;
    const modelNo = payload.modelNo.trim();

    await connection.beginTransaction();

    await connection.query(
      `INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no) VALUES (?)`,
      [modelNo],
    );

    const [insertResult] = await connection.query<ResultSetHeader>(
      `INSERT INTO ${PRODUCTS_TABLE} (
        model_no,
        quantity,
        description,
        color,
        caliber,
        in_stock
      ) VALUES (?, ?, ?, ?, ?, ?)`,
      [
        modelNo,
        payload.quantity,
        toNullableText(payload.description),
        payload.color,
        payload.caliber,
        payload.inStock ? 1 : 0,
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
      `${PRODUCT_SELECT_SQL} WHERE id = ?`,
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

import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_MODELS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type ModelRow = RowDataPacket & {
  id: number;
  modelNo: string;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export async function GET(request: Request) {
  try {
    await ensureProductSchema();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const type = searchParams.get("type")?.trim() ?? "";
    const token = `%${q}%`;

    const [rows] = await db.query<ModelRow[]>(
      `SELECT
          m.id,
          m.model_no AS modelNo,
          m.created_at AS createdAt,
          m.updated_at AS updatedAt,
          (
            SELECT COUNT(*)
            FROM ${PRODUCTS_TABLE} p
            WHERE p.model_id = m.id
              AND (? = '' OR p.product_type = ?)
          ) AS productCount
       FROM ${PRODUCT_MODELS_TABLE} m
       WHERE (? = '' OR m.model_no LIKE ?)
         AND (
           ? = ''
           OR EXISTS (
             SELECT 1
             FROM ${PRODUCTS_TABLE} p2
             WHERE p2.model_id = m.id
               AND p2.product_type = ?
           )
         )
       ORDER BY m.model_no ASC`,
      [type, type, q, token, type, type],
    );

    return NextResponse.json(
      rows.map((row) => ({
        ...row,
        productCount: Number(row.productCount ?? 0),
      })),
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch models" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureProductSchema();

    const body = (await request.json()) as { modelNo?: unknown };
    const modelNo = String(body.modelNo ?? "").trim();

    if (!modelNo) {
      return NextResponse.json({ error: "modelNo is required" }, { status: 400 });
    }

    const [result] = await db.query<ResultSetHeader>(
      `INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no) VALUES (?)`,
      [modelNo],
    );
    const [rows] = await db.query<Array<RowDataPacket & { id: number; modelNo: string }>>(
      `SELECT id, model_no AS modelNo
       FROM ${PRODUCT_MODELS_TABLE}
       WHERE model_no = ?`,
      [modelNo],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Failed to resolve model" }, { status: 500 });
    }

    return NextResponse.json(
      {
        model: rows[0],
        created: result.affectedRows === 1,
      },
      { status: result.affectedRows === 1 ? 201 : 200 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create model" }, { status: 500 });
  }
}

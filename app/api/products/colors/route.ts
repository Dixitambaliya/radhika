import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_COLORS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type ColorRow = RowDataPacket & {
  id: number;
  colorName: string;
  productCount: number;
  createdAt: string;
  updatedAt: string;
};

export async function GET(request: Request) {
  try {
    await ensureProductSchema();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const token = `%${q}%`;

    const [rows] = await db.query<ColorRow[]>(
      `SELECT
          c.id,
          c.color_name AS colorName,
          c.created_at AS createdAt,
          c.updated_at AS updatedAt,
          (
            SELECT COUNT(*)
            FROM ${PRODUCTS_TABLE} p
            WHERE p.color_id = c.id
          ) AS productCount
       FROM ${PRODUCT_COLORS_TABLE} c
       WHERE (? = '' OR c.color_name LIKE ?)
       ORDER BY c.color_name ASC`,
      [q, token],
    );

    return NextResponse.json(
      rows.map((row) => ({
        ...row,
        productCount: Number(row.productCount ?? 0),
      })),
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch colors" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureProductSchema();

    const body = (await request.json()) as { colorName?: unknown };
    const colorName = String(body.colorName ?? "").trim();

    if (!colorName) {
      return NextResponse.json({ error: "colorName is required" }, { status: 400 });
    }

    const [result] = await db.query<ResultSetHeader>(
      `INSERT IGNORE INTO ${PRODUCT_COLORS_TABLE} (color_name) VALUES (?)`,
      [colorName],
    );
    const [rows] = await db.query<Array<RowDataPacket & { id: number; colorName: string }>>(
      `SELECT id, color_name AS colorName
       FROM ${PRODUCT_COLORS_TABLE}
       WHERE color_name = ?`,
      [colorName],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Failed to resolve color" }, { status: 500 });
    }

    return NextResponse.json(
      {
        color: rows[0],
        created: result.affectedRows === 1,
      },
      { status: result.affectedRows === 1 ? 201 : 200 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create color" }, { status: 500 });
  }
}

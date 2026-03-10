import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_CALIBERS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type CaliberRow = RowDataPacket & {
  id: number;
  caliberName: string;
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

    const [rows] = await db.query<CaliberRow[]>(
      `SELECT
          cb.id,
          cb.caliber_name AS caliberName,
          cb.created_at AS createdAt,
          cb.updated_at AS updatedAt,
          (
            SELECT COUNT(*)
            FROM ${PRODUCTS_TABLE} p
            WHERE p.caliber_id = cb.id
          ) AS productCount
       FROM ${PRODUCT_CALIBERS_TABLE} cb
       WHERE (? = '' OR cb.caliber_name LIKE ?)
       ORDER BY cb.caliber_name ASC`,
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
    return NextResponse.json({ error: "Failed to fetch calibers" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await ensureProductSchema();

    const body = (await request.json()) as { caliberName?: unknown };
    const caliberName = String(body.caliberName ?? "").trim();

    if (!caliberName) {
      return NextResponse.json({ error: "caliberName is required" }, { status: 400 });
    }

    const [result] = await db.query<ResultSetHeader>(
      `INSERT IGNORE INTO ${PRODUCT_CALIBERS_TABLE} (caliber_name) VALUES (?)`,
      [caliberName],
    );
    const [rows] = await db.query<Array<RowDataPacket & { id: number; caliberName: string }>>(
      `SELECT id, caliber_name AS caliberName
       FROM ${PRODUCT_CALIBERS_TABLE}
       WHERE caliber_name = ?`,
      [caliberName],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Failed to resolve caliber" }, { status: 500 });
    }

    return NextResponse.json(
      {
        caliber: rows[0],
        created: result.affectedRows === 1,
      },
      { status: result.affectedRows === 1 ? 201 : 200 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create caliber" }, { status: 500 });
  }
}

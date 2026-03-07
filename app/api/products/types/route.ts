import type { RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCTS_TABLE } from "@/lib/products";

type ProductTypeRow = RowDataPacket & {
  type: string;
  productCount: number;
};

export async function GET(request: Request) {
  try {
    await ensureProductSchema();

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const token = `%${q}%`;

    const [rows] = await db.query<ProductTypeRow[]>(
      `SELECT
          product_type AS type,
          COUNT(*) AS productCount
       FROM ${PRODUCTS_TABLE}
       WHERE TRIM(product_type) <> ''
         AND (? = '' OR product_type LIKE ?)
       GROUP BY product_type
       ORDER BY product_type ASC`,
      [q, token],
    );

    return NextResponse.json(
      rows.map((row) => ({
        type: String(row.type ?? "").trim(),
        productCount: Number(row.productCount ?? 0),
      })),
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch types" }, { status: 500 });
  }
}

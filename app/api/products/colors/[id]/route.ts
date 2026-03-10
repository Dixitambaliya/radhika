import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_COLORS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type ColorRouteContext = {
  params: Promise<{ id: string }>;
};

async function parseColorId(context: ColorRouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function PUT(request: Request, context: ColorRouteContext) {
  try {
    await ensureProductSchema();

    const colorId = await parseColorId(context);
    if (!colorId) {
      return NextResponse.json({ error: "Invalid color id" }, { status: 400 });
    }

    const body = (await request.json()) as { colorName?: unknown };
    const colorName = String(body.colorName ?? "").trim();

    if (!colorName) {
      return NextResponse.json({ error: "colorName is required" }, { status: 400 });
    }

    const connection = await db.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;

      const [updateResult] = await connection.query<ResultSetHeader>(
        `UPDATE ${PRODUCT_COLORS_TABLE}
         SET color_name = ?
         WHERE id = ?`,
        [colorName, colorId],
      );

      if (updateResult.affectedRows === 0) {
        await connection.rollback();
        return NextResponse.json({ error: "Color not found" }, { status: 404 });
      }

      await connection.query(
        `UPDATE ${PRODUCTS_TABLE}
         SET color = ?
         WHERE color_id = ?`,
        [colorName, colorId],
      );

      await connection.commit();
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) {
        await connection.rollback();
      }
      throw error;
    } finally {
      connection.release();
    }

    const [rows] = await db.query<Array<RowDataPacket & { id: number; colorName: string }>>(
      `SELECT id, color_name AS colorName
       FROM ${PRODUCT_COLORS_TABLE}
       WHERE id = ?`,
      [colorId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Color not found" }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update color" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: ColorRouteContext) {
  try {
    await ensureProductSchema();

    const colorId = await parseColorId(context);
    if (!colorId) {
      return NextResponse.json({ error: "Invalid color id" }, { status: 400 });
    }

    const [linkRows] = await db.query<Array<RowDataPacket & { count: number }>>(
      `SELECT COUNT(*) AS count
       FROM ${PRODUCTS_TABLE}
       WHERE color_id = ?`,
      [colorId],
    );

    const linkedCount = Number(linkRows[0]?.count ?? 0);
    if (linkedCount > 0) {
      return NextResponse.json(
        {
          error: "Cannot delete color while products use it. Delete or reassign products first.",
        },
        { status: 409 },
      );
    }

    const [deleteResult] = await db.query<ResultSetHeader>(
      `DELETE FROM ${PRODUCT_COLORS_TABLE} WHERE id = ?`,
      [colorId],
    );

    if (deleteResult.affectedRows === 0) {
      return NextResponse.json({ error: "Color not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Color deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete color" }, { status: 500 });
  }
}

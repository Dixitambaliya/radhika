import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_CALIBERS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type CaliberRouteContext = {
  params: Promise<{ id: string }>;
};

async function parseCaliberId(context: CaliberRouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function PUT(request: Request, context: CaliberRouteContext) {
  try {
    await ensureProductSchema();

    const caliberId = await parseCaliberId(context);
    if (!caliberId) {
      return NextResponse.json({ error: "Invalid caliber id" }, { status: 400 });
    }

    const body = (await request.json()) as { caliberName?: unknown };
    const caliberName = String(body.caliberName ?? "").trim();

    if (!caliberName) {
      return NextResponse.json({ error: "caliberName is required" }, { status: 400 });
    }

    const connection = await db.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;

      const [updateResult] = await connection.query<ResultSetHeader>(
        `UPDATE ${PRODUCT_CALIBERS_TABLE}
         SET caliber_name = ?
         WHERE id = ?`,
        [caliberName, caliberId],
      );

      if (updateResult.affectedRows === 0) {
        await connection.rollback();
        return NextResponse.json({ error: "Caliber not found" }, { status: 404 });
      }

      await connection.query(
        `UPDATE ${PRODUCTS_TABLE}
         SET caliber = ?
         WHERE caliber_id = ?`,
        [caliberName, caliberId],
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

    const [rows] = await db.query<Array<RowDataPacket & { id: number; caliberName: string }>>(
      `SELECT id, caliber_name AS caliberName
       FROM ${PRODUCT_CALIBERS_TABLE}
       WHERE id = ?`,
      [caliberId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Caliber not found" }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update caliber" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: CaliberRouteContext) {
  try {
    await ensureProductSchema();

    const caliberId = await parseCaliberId(context);
    if (!caliberId) {
      return NextResponse.json({ error: "Invalid caliber id" }, { status: 400 });
    }

    const [linkRows] = await db.query<Array<RowDataPacket & { count: number }>>(
      `SELECT COUNT(*) AS count
       FROM ${PRODUCTS_TABLE}
       WHERE caliber_id = ?`,
      [caliberId],
    );

    const linkedCount = Number(linkRows[0]?.count ?? 0);
    if (linkedCount > 0) {
      return NextResponse.json(
        {
          error: "Cannot delete caliber while products use it. Delete or reassign products first.",
        },
        { status: 409 },
      );
    }

    const [deleteResult] = await db.query<ResultSetHeader>(
      `DELETE FROM ${PRODUCT_CALIBERS_TABLE} WHERE id = ?`,
      [caliberId],
    );

    if (deleteResult.affectedRows === 0) {
      return NextResponse.json({ error: "Caliber not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Caliber deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete caliber" }, { status: 500 });
  }
}

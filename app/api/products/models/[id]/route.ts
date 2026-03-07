import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureProductSchema, PRODUCT_MODELS_TABLE, PRODUCTS_TABLE } from "@/lib/products";

type ModelRouteContext = {
  params: Promise<{ id: string }>;
};

async function parseModelId(context: ModelRouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function PUT(request: Request, context: ModelRouteContext) {
  try {
    await ensureProductSchema();

    const modelId = await parseModelId(context);
    if (!modelId) {
      return NextResponse.json({ error: "Invalid model id" }, { status: 400 });
    }

    const body = (await request.json()) as { modelNo?: unknown };
    const modelNo = String(body.modelNo ?? "").trim();

    if (!modelNo) {
      return NextResponse.json({ error: "modelNo is required" }, { status: 400 });
    }

    const connection = await db.getConnection();
    let transactionStarted = false;
    try {
      await connection.beginTransaction();
      transactionStarted = true;

      const [updateResult] = await connection.query<ResultSetHeader>(
        `UPDATE ${PRODUCT_MODELS_TABLE}
         SET model_no = ?
         WHERE id = ?`,
        [modelNo, modelId],
      );

      if (updateResult.affectedRows === 0) {
        await connection.rollback();
        return NextResponse.json({ error: "Model not found" }, { status: 404 });
      }

      // Keep denormalized model_no synced on stock_products.
      await connection.query(
        `UPDATE ${PRODUCTS_TABLE}
         SET model_no = ?
         WHERE model_id = ?`,
        [modelNo, modelId],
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

    const [rows] = await db.query<Array<RowDataPacket & { id: number; modelNo: string }>>(
      `SELECT id, model_no AS modelNo
       FROM ${PRODUCT_MODELS_TABLE}
       WHERE id = ?`,
      [modelId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Model not found" }, { status: 404 });
    }

    return NextResponse.json(rows[0]);
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to update model" }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: ModelRouteContext) {
  try {
    await ensureProductSchema();

    const modelId = await parseModelId(context);
    if (!modelId) {
      return NextResponse.json({ error: "Invalid model id" }, { status: 400 });
    }

    const [linkRows] = await db.query<Array<RowDataPacket & { count: number }>>(
      `SELECT COUNT(*) AS count
       FROM ${PRODUCTS_TABLE}
       WHERE model_id = ?`,
      [modelId],
    );

    const linkedCount = Number(linkRows[0]?.count ?? 0);
    if (linkedCount > 0) {
      return NextResponse.json(
        {
          error: "Cannot delete model while products use it. Delete or reassign products first.",
        },
        { status: 409 },
      );
    }

    const [deleteResult] = await db.query<ResultSetHeader>(
      `DELETE FROM ${PRODUCT_MODELS_TABLE} WHERE id = ?`,
      [modelId],
    );

    if (deleteResult.affectedRows === 0) {
      return NextResponse.json({ error: "Model not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Model deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete model" }, { status: 500 });
  }
}

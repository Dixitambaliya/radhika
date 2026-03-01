import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { PRODUCT_MODELS_TABLE } from "@/lib/products";

type ModelRow = RowDataPacket & {
  modelNo: string;
};

export async function GET() {
  try {

    const [rows] = await db.query<ModelRow[]>(
      `SELECT model_no AS modelNo
       FROM ${PRODUCT_MODELS_TABLE}
       ORDER BY model_no ASC`,
    );

    return NextResponse.json(rows.map((row) => row.modelNo));
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to fetch models" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { modelNo?: unknown };
    const modelNo = String(body.modelNo ?? "").trim();

    if (!modelNo) {
      return NextResponse.json({ error: "modelNo is required" }, { status: 400 });
    }

    const [result] = await db.query<ResultSetHeader>(
      `INSERT IGNORE INTO ${PRODUCT_MODELS_TABLE} (model_no) VALUES (?)`,
      [modelNo],
    );

    return NextResponse.json(
      {
        modelNo,
        created: result.affectedRows === 1,
      },
      { status: result.affectedRows === 1 ? 201 : 200 },
    );
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to create model" }, { status: 500 });
  }
}

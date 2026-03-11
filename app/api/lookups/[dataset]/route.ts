import type { RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import {
  ensureProductSchema,
  PRODUCT_CALIBERS_TABLE,
  PRODUCT_COLORS_TABLE,
  PRODUCT_MODELS_TABLE,
  PRODUCTS_TABLE,
} from "@/lib/products";

type Dataset = "models" | "colors" | "calibers";

type RouteContext = {
  params: Promise<{ dataset: string }>;
};

type LookupRow = RowDataPacket & {
  id: number;
  label: string;
  productCount: number;
};

const DATASET_SQL: Record<Dataset, string> = {
  models: `SELECT
      m.id,
      m.model_no AS label,
      (
        SELECT COUNT(*)
        FROM ${PRODUCTS_TABLE} p
        WHERE p.model_id = m.id
      ) AS productCount
    FROM ${PRODUCT_MODELS_TABLE} m
    ORDER BY m.model_no ASC`,
  colors: `SELECT
      c.id,
      c.color_name AS label,
      (
        SELECT COUNT(*)
        FROM ${PRODUCTS_TABLE} p
        WHERE p.color_id = c.id
      ) AS productCount
    FROM ${PRODUCT_COLORS_TABLE} c
    ORDER BY c.color_name ASC`,
  calibers: `SELECT
      cb.id,
      cb.caliber_name AS label,
      (
        SELECT COUNT(*)
        FROM ${PRODUCTS_TABLE} p
        WHERE p.caliber_id = cb.id
      ) AS productCount
    FROM ${PRODUCT_CALIBERS_TABLE} cb
    ORDER BY cb.caliber_name ASC`,
};

function asDataset(value: string): Dataset | null {
  if (value === "models" || value === "colors" || value === "calibers") {
    return value;
  }
  return null;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await ensureProductSchema();
    const { dataset: rawDataset } = await context.params;
    const dataset = asDataset(rawDataset);

    if (!dataset) {
      return NextResponse.json({ error: "Unsupported lookup dataset." }, { status: 404 });
    }

    const [rows] = await db.query<LookupRow[]>(DATASET_SQL[dataset]);
    return NextResponse.json(
      rows.map((row) => ({
        id: Number(row.id),
        label: String(row.label ?? "").trim(),
        productCount: Number(row.productCount ?? 0),
      })),
    );
  } catch (error) {
    console.error("Failed to fetch lookup dataset", error);
    return NextResponse.json({ error: "Failed to fetch lookup dataset." }, { status: 500 });
  }
}


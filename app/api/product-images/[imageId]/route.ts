import type { ResultSetHeader } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { ensureInventorySchema, INVENTORY_IMAGES_TABLE } from "@/lib/inventory";

type ProductImageContext = {
  params: Promise<{ imageId: string }>;
};

async function parseImageId(context: ProductImageContext): Promise<number | null> {
  const { imageId } = await context.params;
  const parsed = Number.parseInt(imageId, 10);
  if (Number.isNaN(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function DELETE(_request: Request, context: ProductImageContext) {
  try {
    await ensureInventorySchema();

    const imageId = await parseImageId(context);
    if (!imageId) {
      return NextResponse.json({ error: "Invalid image id" }, { status: 400 });
    }

    const [result] = await db.query<ResultSetHeader>(
      `DELETE FROM ${INVENTORY_IMAGES_TABLE} WHERE id = ?`,
      [imageId],
    );

    if (result.affectedRows === 0) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    return NextResponse.json({ message: "Image deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete image" }, { status: 500 });
  }
}


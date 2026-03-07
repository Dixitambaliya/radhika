import type { ResultSetHeader, RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getImagekitClient } from "@/lib/imagekit";
import { ensureProductSchema, PRODUCT_IMAGES_TABLE } from "@/lib/products";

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
    await ensureProductSchema();

    const imageId = await parseImageId(context);

    if (!imageId) {
      return NextResponse.json({ error: "Invalid image id" }, { status: 400 });
    }

    const [rows] = await db.query<Array<RowDataPacket & { fileId: string }>>(
      `SELECT imagekit_file_id AS fileId
       FROM ${PRODUCT_IMAGES_TABLE}
       WHERE id = ?`,
      [imageId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    let imagekit = null;
    try {
      imagekit = getImagekitClient();
    } catch (configError) {
      console.error("ImageKit not configured, skipping remote image deletion.", configError);
    }

    if (imagekit) {
      try {
        await imagekit.deleteFile(rows[0].fileId);
      } catch (imageError) {
        console.error("ImageKit delete failed", imageError);
      }
    }

    await db.query<ResultSetHeader>(`DELETE FROM ${PRODUCT_IMAGES_TABLE} WHERE id = ?`, [
      imageId,
    ]);

    return NextResponse.json({ message: "Image deleted" });
  } catch (error) {
    console.error(error);
    return NextResponse.json({ error: "Failed to delete image" }, { status: 500 });
  }
}

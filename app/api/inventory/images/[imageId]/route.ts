import { NextResponse } from "next/server";
import type { RowDataPacket } from "mysql2";
import { db } from "@/lib/db";
import { ensureInventorySchema, INVENTORY_IMAGES_TABLE } from "@/lib/inventory";

type RouteContext = {
  params: Promise<{ imageId: string }>;
};

async function parseImageId(context: RouteContext): Promise<number | null> {
  const { imageId } = await context.params;
  const parsed = Number.parseInt(imageId, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    await ensureInventorySchema();
    const imageId = await parseImageId(context);
    if (!imageId) {
      return NextResponse.json({ error: "Invalid image id." }, { status: 400 });
    }

    const [rows] = await db.query<InventoryImageContentRow[]>(
      `SELECT
          storage_type AS storageType,
          mime_type AS mimeType,
          image_blob AS imageBlob,
          image_url AS imageUrl
       FROM ${INVENTORY_IMAGES_TABLE}
       WHERE id = ?`,
      [imageId],
    );

    if (!rows.length) {
      return NextResponse.json({ error: "Image not found." }, { status: 404 });
    }

    const row = rows[0];
    if (row.storageType === "blob" && row.imageBlob) {
      return new Response(new Uint8Array(row.imageBlob), {
        status: 200,
        headers: {
          "Content-Type": row.mimeType || "application/octet-stream",
          "Cache-Control": "private, max-age=86400",
        },
      });
    }

    if (row.imageUrl?.startsWith("http://") || row.imageUrl?.startsWith("https://")) {
      return NextResponse.redirect(row.imageUrl);
    }

    return NextResponse.json({ error: "Image content unavailable." }, { status: 404 });
  } catch (error) {
    console.error("Failed to load image content", error);
    return NextResponse.json({ error: "Failed to load image." }, { status: 500 });
  }
}
type InventoryImageContentRow = RowDataPacket & {
  storageType: string | null;
  mimeType: string | null;
  imageBlob: Buffer | null;
  imageUrl: string;
};

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { imagekit } from "@/lib/imagekit";

/* ─────────────────────────────
   DELETE IMAGE
   DELETE /api/watch-images/:imageId
───────────────────────────── */
export async function DELETE(
    _req: Request,
    { params }: { params: { imageId: string } }
) {
    try {
        const [rows]: any = await db.query(
            `SELECT imagekit_file_id FROM watch_images WHERE id = ?`,
            [params.imageId]
        );

        if (!rows.length) {
            return NextResponse.json(
                { error: "Image not found" },
                { status: 404 }
            );
        }

        const fileId = rows[0].imagekit_file_id;

        // 1️⃣ Delete from ImageKit
        await imagekit.deleteFile(fileId);

        // 2️⃣ Delete from DB
        await db.query(
            `DELETE FROM watch_images WHERE id = ?`,
            [params.imageId]
        );

        return NextResponse.json({ message: "Image deleted" });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

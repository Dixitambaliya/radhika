import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/* ─────────────────────────────
   ADD IMAGE TO WATCH
   POST /api/watches/:id/images
───────────────────────────── */
export async function POST(
    req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const { imageUrl, fileId } = await req.json();

        if (!imageUrl || !fileId) {
            return NextResponse.json(
                { error: "imageUrl and fileId are required" },
                { status: 400 }
            );
        }

        await db.query(
            `INSERT INTO watch_images (watch_id, image_url, imagekit_file_id)
       VALUES (?, ?, ?)`,
            [params.id, imageUrl, fileId]
        );

        return NextResponse.json({ message: "Image added" });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

export async function GET(
    _req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const [rows] = await db.query(
            `SELECT id, image_url FROM watch_images WHERE watch_id = ?`,
            [params.id]
        );

        return NextResponse.json(rows);
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { imagekit } from "@/lib/imagekit";
/* ─────────────────────────────
   CREATE WATCH
   POST /api/watches
───────────────────────────── */
export async function POST(req: Request) {
    try {
        const body = await req.json();
        const { brand, model_name, reference_no, description, price, stock } = body;

        if (!brand || !model_name) {
            return NextResponse.json(
                { error: "Brand and model_name are required" },
                { status: 400 }
            );
        }

        if (stock < 0) {
            return NextResponse.json(
                { error: "Stock cannot be negative" },
                { status: 400 }
            );
        }

        const [result]: any = await db.query(
            `INSERT INTO watches
      (brand, model_name, reference_no, description, price, stock)
      VALUES (?, ?, ?, ?, ?, ?)`,
            [brand, model_name, reference_no, description, price, stock]
        );

        return NextResponse.json({
            message: "Watch created",
            watchId: result.insertId,
        });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

/* ─────────────────────────────
   GET ALL WATCHES
   GET /api/watches
───────────────────────────── */
export async function GET() {
    try {
        const [rows] = await db.query(`
      SELECT
        id, brand, model_name, reference_no,
        description, price, stock,
        in_stock, created_at
      FROM watches
      ORDER BY created_at DESC
    `);

        return NextResponse.json(rows);
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}


export async function DELETE(
    _req: Request,
    { params }: { params: { id: string } }
) {
    const conn = await db.getConnection();

    try {
        await conn.beginTransaction();

        const [images]: any = await conn.query(
            `SELECT imagekit_file_id FROM watch_images WHERE watch_id = ?`,
            [params.id]
        );

        // Delete images from ImageKit
        for (const img of images) {
            await imagekit.deleteFile(img.imagekit_file_id);
        }

        // Delete watch (CASCADE deletes images)
        const [result]: any = await conn.query(
            `DELETE FROM watches WHERE id = ?`,
            [params.id]
        );

        if (result.affectedRows === 0) {
            throw new Error("Watch not found");
        }

        await conn.commit();
        return NextResponse.json({ message: "Watch deleted safely" });
    } catch (err) {
        await conn.rollback();
        console.error(err);
        return NextResponse.json(
            { error: "Delete failed, rolled back" },
            { status: 500 }
        );
    } finally {
        conn.release();
    }
}


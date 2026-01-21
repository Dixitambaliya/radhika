import { NextResponse } from "next/server";
import { db } from "@/lib/db";

/* ─────────────────────────────
   GET SINGLE WATCH
   GET /api/watches/:id
───────────────────────────── */
export async function GET(
    _req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const [rows]: any = await db.query(
            "SELECT * FROM watches WHERE id = ?",
            [params.id]
        );

        if (!rows.length) {
            return NextResponse.json(
                { error: "Watch not found" },
                { status: 404 }
            );
        }

        return NextResponse.json(rows[0]);
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

/* ─────────────────────────────
   UPDATE WATCH
   PUT /api/watches/:id
───────────────────────────── */
export async function PUT(
    req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const body = await req.json();
        const { brand, model_name, reference_no, description, price, stock } = body;

        if (stock < 0) {
            return NextResponse.json(
                { error: "Stock cannot be negative" },
                { status: 400 }
            );
        }

        const [result]: any = await db.query(
            `UPDATE watches SET
        brand = ?,
        model_name = ?,
        reference_no = ?,
        description = ?,
        price = ?,
        stock = ?
      WHERE id = ?`,
            [
                brand,
                model_name,
                reference_no,
                description,
                price,
                stock,
                params.id,
            ]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { error: "Watch not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({ message: "Watch updated" });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

/* ─────────────────────────────
   DELETE WATCH
   DELETE /api/watches/:id
───────────────────────────── */
export async function DELETE(
    _req: Request,
    { params }: { params: { id: string } }
) {
    try {
        const [result]: any = await db.query(
            "DELETE FROM watches WHERE id = ?",
            [params.id]
        );

        if (result.affectedRows === 0) {
            return NextResponse.json(
                { error: "Watch not found" },
                { status: 404 }
            );
        }

        return NextResponse.json({ message: "Watch deleted" });
    } catch (err) {
        console.error(err);
        return NextResponse.json({ error: "Server error" }, { status: 500 });
    }
}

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

export async function GETIMAGE(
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


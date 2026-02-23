import { NextResponse } from "next/server";
import { getImagekitClient } from "@/lib/imagekit";

/* ─────────────────────────────
   IMAGEKIT AUTH SIGNATURE
   GET /api/imagekit/auth
───────────────────────────── */
export async function GET() {
  try {
    const imagekit = getImagekitClient();
    const authParams = imagekit.getAuthenticationParameters();
    return NextResponse.json(authParams);
  } catch (err) {
    console.error(err);
    return NextResponse.json(
      { error: "Failed to generate ImageKit auth" },
      { status: 500 }
    );
  }
}


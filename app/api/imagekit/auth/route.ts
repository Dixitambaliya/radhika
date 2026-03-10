import { NextResponse } from "next/server";
import { getImagekitClient } from "@/lib/imagekit";

export async function GET() {
  try {
    const imagekit = getImagekitClient();
    const authParams = imagekit.getAuthenticationParameters();
    return NextResponse.json(authParams);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to generate ImageKit auth";
    console.error(err);
    return NextResponse.json(
      { error: message },
      { status: 500 }
    );
  }
}


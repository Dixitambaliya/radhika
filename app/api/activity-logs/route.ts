import { NextResponse } from "next/server";
import { getActivityLogs } from "@/lib/products";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const days = Number.parseInt(searchParams.get("days") ?? "7", 10);
    
    const logs = await getActivityLogs(days);
    return NextResponse.json(logs);
  } catch (error) {
    console.error("Failed to fetch activity logs:", error);
    return NextResponse.json({ error: "Failed to fetch activity logs" }, { status: 500 });
  }
}

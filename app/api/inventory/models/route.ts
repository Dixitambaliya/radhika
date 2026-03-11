import { NextResponse } from "next/server";
import { listInventoryModels } from "@/lib/inventory";

export async function GET() {
  try {
    const models = await listInventoryModels();
    return NextResponse.json(models);
  } catch (error) {
    console.error("Failed to fetch inventory models", error);
    return NextResponse.json({ error: "Failed to fetch inventory models." }, { status: 500 });
  }
}


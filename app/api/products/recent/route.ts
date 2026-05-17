import { NextResponse } from "next/server";
import { getRecentProducts } from "@/lib/products";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const days = parseInt(searchParams.get("days") || "7", 10);
    
    const products = await getRecentProducts(days);
    
    return NextResponse.json(products);
  } catch (error) {
    console.error("Failed to fetch recent products:", error);
    return NextResponse.json({ error: "Failed to fetch recent products" }, { status: 500 });
  }
}

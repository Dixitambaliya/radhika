import { NextResponse } from "next/server";
import {
  createInventoryItem,
  extractImageFiles,
  listInventory,
  parseInventoryJsonPayload,
  parseInventoryMultipartPayload,
  uploadInventoryImages,
  type InventoryListFilters,
} from "@/lib/inventory";

function parseQueryNumber(value: string | null): number | undefined {
  if (!value) {
    return undefined;
  }

  const parsed = Number.parseFloat(value);
  if (!Number.isFinite(parsed)) {
    return undefined;
  }

  return parsed;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const filters: InventoryListFilters = {
      q: searchParams.get("q") ?? undefined,
      type: searchParams.get("type") ?? undefined,
      color: searchParams.get("color") ?? undefined,
      caliber: searchParams.get("caliber") ?? undefined,
      inStock: (searchParams.get("inStock") as InventoryListFilters["inStock"]) ?? "all",
      hasDial: (searchParams.get("hasDial") as InventoryListFilters["hasDial"]) ?? "all",
      noImage: (searchParams.get("noImage") as InventoryListFilters["noImage"]) ?? "false",
      quantityCompare:
        (searchParams.get("quantityCompare") as InventoryListFilters["quantityCompare"]) ?? undefined,
      quantityValue: parseQueryNumber(searchParams.get("quantityValue")),
      page: parseQueryNumber(searchParams.get("page")),
      pageSize: parseQueryNumber(searchParams.get("pageSize")),
    };

    const result = await listInventory(filters);
    return NextResponse.json(result);
  } catch (error) {
    console.error("Failed to list inventory", error);
    return NextResponse.json({ error: "Failed to fetch inventory." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const contentType = request.headers.get("content-type") ?? "";

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const parsed = parseInventoryMultipartPayload(formData);
      if (!parsed.ok) {
        return NextResponse.json({ error: parsed.error }, { status: 400 });
      }

      const files = extractImageFiles(formData);
      const uploaded = await uploadInventoryImages(files);
      if (!uploaded.ok) {
        return NextResponse.json({ error: uploaded.error }, { status: 400 });
      }

      const created = await createInventoryItem(parsed.data, uploaded.uploads);
      return NextResponse.json(created, { status: 201 });
    }

    const body = await request.json();
    const parsed = parseInventoryJsonPayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const created = await createInventoryItem(parsed.data);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    console.error("Failed to create inventory", error);
    return NextResponse.json({ error: "Failed to create inventory." }, { status: 500 });
  }
}

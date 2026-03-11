import { NextResponse } from "next/server";
import {
  deleteInventoryItem,
  extractImageFiles,
  getInventoryById,
  parseInventoryJsonPayload,
  parseInventoryMultipartPayload,
  updateInventoryItem,
  uploadInventoryImages,
} from "@/lib/inventory";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseInventoryId(context: RouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function GET(_request: Request, context: RouteContext) {
  try {
    const inventoryId = await parseInventoryId(context);
    if (!inventoryId) {
      return NextResponse.json({ error: "Invalid inventory id." }, { status: 400 });
    }

    const item = await getInventoryById(inventoryId);
    if (!item) {
      return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
    }

    return NextResponse.json(item);
  } catch (error) {
    console.error("Failed to load inventory item", error);
    return NextResponse.json({ error: "Failed to load inventory item." }, { status: 500 });
  }
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    const inventoryId = await parseInventoryId(context);
    if (!inventoryId) {
      return NextResponse.json({ error: "Invalid inventory id." }, { status: 400 });
    }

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

      const updated = await updateInventoryItem(inventoryId, parsed.data, uploaded.uploads);
      if (!updated) {
        return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
      }

      return NextResponse.json(updated);
    }

    const body = await request.json();
    const parsed = parseInventoryJsonPayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const updated = await updateInventoryItem(inventoryId, parsed.data);
    if (!updated) {
      return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    console.error("Failed to update inventory item", error);
    return NextResponse.json({ error: "Failed to update inventory item." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    const inventoryId = await parseInventoryId(context);
    if (!inventoryId) {
      return NextResponse.json({ error: "Invalid inventory id." }, { status: 400 });
    }

    const deleted = await deleteInventoryItem(inventoryId);
    if (!deleted) {
      return NextResponse.json({ error: "Inventory item not found." }, { status: 404 });
    }

    return NextResponse.json({ message: "Inventory item deleted." });
  } catch (error) {
    console.error("Failed to delete inventory item", error);
    return NextResponse.json({ error: "Failed to delete inventory item." }, { status: 500 });
  }
}

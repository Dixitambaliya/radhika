import { NextResponse } from "next/server";
import {
  deleteNote,
  ensureNotesSchema,
  updateNote,
  validateNotePayload,
} from "@/lib/notes";

type RouteContext = {
  params: Promise<{ id: string }>;
};

async function parseNoteId(context: RouteContext): Promise<number | null> {
  const { id } = await context.params;
  const parsed = Number.parseInt(id, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return null;
  }
  return parsed;
}

export async function PUT(request: Request, context: RouteContext) {
  try {
    await ensureNotesSchema();

    const noteId = await parseNoteId(context);
    if (!noteId) {
      return NextResponse.json({ error: "Invalid note id." }, { status: 400 });
    }

    const body = await request.json();
    const parsed = validateNotePayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const updated = await updateNote(
      noteId,
      parsed.data.modelNumber,
      parsed.data.description,
    );
    if (!updated) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    return NextResponse.json(updated);
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Model number does not exist.") {
      return NextResponse.json({ error: message }, { status: 400 });
    }

    console.error("Failed to update note", error);
    return NextResponse.json({ error: "Failed to update note." }, { status: 500 });
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await ensureNotesSchema();

    const noteId = await parseNoteId(context);
    if (!noteId) {
      return NextResponse.json({ error: "Invalid note id." }, { status: 400 });
    }

    const deleted = await deleteNote(noteId);
    if (!deleted) {
      return NextResponse.json({ error: "Note not found." }, { status: 404 });
    }

    return NextResponse.json({ message: "Note deleted." });
  } catch (error) {
    console.error("Failed to delete note", error);
    return NextResponse.json({ error: "Failed to delete note." }, { status: 500 });
  }
}

import type { RowDataPacket } from "mysql2";
import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { createNote, ensureNotesSchema, NOTES_TABLE, validateNotePayload } from "@/lib/notes";

type NoteRow = RowDataPacket & {
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
};

type NoteCountRow = RowDataPacket & {
  totalItems: number;
};

const DEFAULT_PAGE = 1;
const DEFAULT_PAGE_SIZE = 10;
const MAX_PAGE_SIZE = 100;

function asPositiveInt(value: string | null, fallback: number): number {
  if (!value) {
    return fallback;
  }

  const parsed = Number.parseInt(value, 10);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    return fallback;
  }

  return parsed;
}

export async function GET(request: Request) {
  try {
    await ensureNotesSchema();
    const { searchParams } = new URL(request.url);
    const requestedPage = asPositiveInt(searchParams.get("page"), DEFAULT_PAGE);
    const requestedPageSize = asPositiveInt(searchParams.get("pageSize"), DEFAULT_PAGE_SIZE);
    const pageSize = Math.min(requestedPageSize, MAX_PAGE_SIZE);

    const [countRows] = await db.query<NoteCountRow[]>(
      `SELECT COUNT(*) AS totalItems
       FROM ${NOTES_TABLE}`,
    );

    const totalItems = Number(countRows[0]?.totalItems ?? 0);
    const totalPages = totalItems > 0 ? Math.ceil(totalItems / pageSize) : 0;
    const page = totalPages > 0 ? Math.min(requestedPage, totalPages) : DEFAULT_PAGE;
    const offset = (page - 1) * pageSize;

    const [rows] = await db.query<NoteRow[]>(
      `SELECT
          id,
          model_number AS modelNumber,
          description,
          created_at AS createdAt
       FROM ${NOTES_TABLE}
       ORDER BY id DESC
       LIMIT ? OFFSET ?`,
      [pageSize, offset],
    );

    return NextResponse.json({
      items: rows,
      pagination: {
        page,
        pageSize,
        totalItems,
        totalPages,
        hasNextPage: totalPages > 0 && page < totalPages,
        hasPreviousPage: page > DEFAULT_PAGE,
      },
    });
  } catch (error) {
    console.error("Failed to fetch notes", error);
    return NextResponse.json({ error: "Failed to fetch notes." }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = validateNotePayload(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const created = await createNote(parsed.data.modelNumber, parsed.data.description);
    return NextResponse.json(created, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message === "Model number does not exist.") {
      return NextResponse.json({ error: message }, { status: 400 });
    }

    console.error("Failed to save note", error);
    return NextResponse.json({ error: "Failed to save note." }, { status: 500 });
  }
}

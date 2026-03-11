"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { Button, Card, CardBody, CardHeader, Pagination, Select, SelectItem, Textarea } from "@heroui/react";
import {
  createNote,
  deleteNote,
  getInventoryModels,
  getNotes,
  updateNote,
  type Note,
  type PaginationMeta,
} from "@/lib/api";
import { appToast } from "@/lib/toast";

type ModelOption = { id: number; modelNo: string };
const NOTES_PAGE_SIZE = 10;
const INITIAL_NOTES_PAGINATION: PaginationMeta = {
  page: 1,
  pageSize: NOTES_PAGE_SIZE,
  totalItems: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleString();
}

export default function NotesPage() {
  const [models, setModels] = useState<ModelOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(true);

  const [modelNumber, setModelNumber] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [loadingNotes, setLoadingNotes] = useState(true);
  const [notesError, setNotesError] = useState<string | null>(null);
  const [notesPage, setNotesPage] = useState(1);
  const [notesPagination, setNotesPagination] = useState<PaginationMeta>(INITIAL_NOTES_PAGINATION);
  const [editingNoteId, setEditingNoteId] = useState<number | null>(null);
  const [editingModelNumber, setEditingModelNumber] = useState("");
  const [editingDescription, setEditingDescription] = useState("");
  const [savingEditNote, setSavingEditNote] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<number | null>(null);

  useEffect(() => {
    let mounted = true;
    setLoadingModels(true);
    getInventoryModels()
      .then((rows) => {
        if (mounted) {
          setModels([...rows].sort((left, right) => left.modelNo.localeCompare(right.modelNo)));
        }
      })
      .catch((loadError) => {
        const message =
          loadError instanceof Error ? loadError.message : "Failed to load model numbers.";
        if (mounted) {
          setError(message);
        }
      })
      .finally(() => {
        if (mounted) {
          setLoadingModels(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, []);

  const descriptionLength = description.trim().length;
  const canSubmit = useMemo(
    () => Boolean(modelNumber && descriptionLength >= 5 && descriptionLength <= 5000 && !saving),
    [descriptionLength, modelNumber, saving],
  );

  const notesRangeLabel = useMemo(() => {
    if (!notesPagination.totalItems) {
      return "Showing 0 to 0 of 0 notes";
    }

    const start = (notesPagination.page - 1) * notesPagination.pageSize + 1;
    const end = Math.min(
      notesPagination.totalItems,
      notesPagination.page * notesPagination.pageSize,
    );
    return `Showing ${start} to ${end} of ${notesPagination.totalItems} notes`;
  }, [notesPagination]);

  const loadNotes = useCallback(async (page: number) => {
    setLoadingNotes(true);
    setNotesError(null);

    try {
      const response = await getNotes({
        page,
        pageSize: NOTES_PAGE_SIZE,
      });
      setNotes(response.items);
      setNotesPagination(response.pagination);

      if (response.pagination.page !== page) {
        setNotesPage(response.pagination.page);
      }
    } catch (loadError) {
      const message = loadError instanceof Error ? loadError.message : "Failed to load notes.";
      setNotesError(message);
    } finally {
      setLoadingNotes(false);
    }
  }, []);

  useEffect(() => {
    void loadNotes(notesPage);
  }, [loadNotes, notesPage]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const trimmedDescription = description.trim();
    if (!modelNumber) {
      setError("Model number is required.");
      return;
    }
    if (trimmedDescription.length < 5) {
      setError("Description must be at least 5 characters.");
      return;
    }
    if (trimmedDescription.length > 5000) {
      setError("Description must be at most 5000 characters.");
      return;
    }

    setSaving(true);
    try {
      await createNote({
        modelNumber,
        description: trimmedDescription,
      });

      appToast("success", {
        title: "Note saved",
        description: `Saved note for model ${modelNumber}.`,
      });

      setDescription("");
      setModelNumber("");
      if (notesPage === 1) {
        await loadNotes(1);
      } else {
        setNotesPage(1);
      }
    } catch (saveError) {
      const message = saveError instanceof Error ? saveError.message : "Failed to save note.";
      setError(message);
    } finally {
      setSaving(false);
    }
  }

  function startEdit(note: Note) {
    setEditingNoteId(note.id);
    setEditingModelNumber(note.modelNumber);
    setEditingDescription(note.description);
    setNotesError(null);
  }

  function cancelEdit() {
    setEditingNoteId(null);
    setEditingModelNumber("");
    setEditingDescription("");
  }

  async function saveNoteEdit(noteId: number) {
    const trimmedDescription = editingDescription.trim();
    if (!editingModelNumber) {
      setNotesError("Model number is required.");
      return;
    }
    if (trimmedDescription.length < 5) {
      setNotesError("Description must be at least 5 characters.");
      return;
    }
    if (trimmedDescription.length > 5000) {
      setNotesError("Description must be at most 5000 characters.");
      return;
    }

    setSavingEditNote(true);
    setNotesError(null);

    try {
      await updateNote(noteId, {
        modelNumber: editingModelNumber,
        description: trimmedDescription,
      });

      appToast("success", {
        title: "Note updated",
        description: `Updated note for model ${editingModelNumber}.`,
      });

      cancelEdit();
      await loadNotes(notesPage);
    } catch (editError) {
      const message = editError instanceof Error ? editError.message : "Failed to update note.";
      setNotesError(message);
    } finally {
      setSavingEditNote(false);
    }
  }

  async function removeNote(noteId: number) {
    const shouldDelete = window.confirm("Delete this note?");
    if (!shouldDelete) {
      return;
    }

    setDeletingNoteId(noteId);
    setNotesError(null);

    try {
      await deleteNote(noteId);
      appToast("success", {
        title: "Note deleted",
        description: "The note has been removed.",
      });

      if (editingNoteId === noteId) {
        cancelEdit();
      }
      await loadNotes(notesPage);
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : "Failed to delete note.";
      setNotesError(message);
    } finally {
      setDeletingNoteId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card className="border border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-slate-900">Notes</h1>
            <p className="text-sm text-slate-600">Create notes linked to a model number.</p>
          </div>
        </CardHeader>
        <CardBody>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <div className="grid gap-4 md:grid-cols-[320px_1fr]">
              <Select
                label="Model Number"
                placeholder={loadingModels ? "Loading models..." : "Select model number"}
                selectedKeys={modelNumber ? [modelNumber] : []}
                isDisabled={loadingModels || saving}
                onSelectionChange={(keys) => {
                  if (keys === "all") {
                    return;
                  }
                  const selectedKey = keys.values().next().value;
                  setModelNumber(selectedKey ? String(selectedKey) : "");
                }}
              >
                {models.map((model) => (
                  <SelectItem key={model.modelNo}>{model.modelNo}</SelectItem>
                ))}
              </Select>

              <Textarea
                label="Description"
                placeholder="Write note details..."
                minRows={8}
                value={description}
                isDisabled={saving}
                onChange={(event) => setDescription(event.target.value)}
                description={`${descriptionLength}/5000 characters`}
              />
            </div>

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}

            <div className="flex items-center gap-3">
              <Button color="primary" type="submit" isLoading={saving} isDisabled={!canSubmit}>
                Save Note
              </Button>
              <Button
                type="button"
                variant="flat"
                isDisabled={saving}
                onClick={() => {
                  setModelNumber("");
                  setDescription("");
                  setError(null);
                }}
              >
                Reset
              </Button>
            </div>
          </form>

          <div className="mt-8 space-y-4 border-t border-slate-200 pt-6">
            <div className="space-y-1">
              <h2 className="text-lg font-semibold text-slate-900">Saved Notes</h2>
              <p className="text-sm text-slate-600">{notesRangeLabel}</p>
            </div>

            {notesError && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {notesError}
              </p>
            )}

            {loadingNotes ? (
              <p className="text-sm text-slate-500">Loading notes...</p>
            ) : notes.length === 0 ? (
              <p className="text-sm text-slate-500">No notes found.</p>
            ) : (
              <div className="space-y-3">
                {notes.map((note) => (
                  <div key={note.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-semibold text-slate-900">{note.modelNumber}</p>
                      <p className="text-xs text-slate-500">{formatDate(note.createdAt)}</p>
                    </div>

                    {editingNoteId === note.id ? (
                      <div className="space-y-3">
                        <Select
                          label="Model Number"
                          placeholder={loadingModels ? "Loading models..." : "Select model number"}
                          selectedKeys={editingModelNumber ? [editingModelNumber] : []}
                          isDisabled={savingEditNote}
                          onSelectionChange={(keys) => {
                            if (keys === "all") {
                              return;
                            }
                            const selectedKey = keys.values().next().value;
                            setEditingModelNumber(selectedKey ? String(selectedKey) : "");
                          }}
                        >
                          {models.map((model) => (
                            <SelectItem key={model.modelNo}>{model.modelNo}</SelectItem>
                          ))}
                        </Select>

                        <Textarea
                          label="Description"
                          minRows={4}
                          value={editingDescription}
                          isDisabled={savingEditNote}
                          onChange={(event) => setEditingDescription(event.target.value)}
                          description={`${editingDescription.trim().length}/5000 characters`}
                        />

                        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
                          <Button
                            color="primary"
                            isLoading={savingEditNote}
                            className="min-w-24"
                            onClick={() => {
                              void saveNoteEdit(note.id);
                            }}
                          >
                            Save
                          </Button>
                          <Button
                            variant="flat"
                            isDisabled={savingEditNote}
                            className="min-w-24"
                            onClick={cancelEdit}
                          >
                            Cancel
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <p className="whitespace-pre-wrap text-sm text-slate-700">{note.description}</p>
                        <div className="mt-3 flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
                          <Button
                            size="sm"
                            variant="flat"
                            className="min-w-24"
                            onClick={() => startEdit(note)}
                          >
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            color="danger"
                            variant="flat"
                            className="min-w-24"
                            isLoading={deletingNoteId === note.id}
                            onClick={() => {
                              void removeNote(note.id);
                            }}
                          >
                            Delete
                          </Button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="flex justify-end">
              <Pagination
                showControls
                isCompact
                color="primary"
                variant="flat"
                page={notesPagination.page}
                total={Math.max(notesPagination.totalPages, 1)}
                isDisabled={loadingNotes || notesPagination.totalPages <= 1}
                onChange={setNotesPage}
              />
            </div>
          </div>
        </CardBody>
      </Card>
    </div>
  );
}

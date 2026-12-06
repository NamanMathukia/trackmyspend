import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical } from "lucide-react";
import { supabase } from "../supabase";
import { orderCategories, readViewPreferences, saveViewPreferences } from "../viewPreferences";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";
import UndoToast from "../components/ui/UndoToast";
import ConfirmModal from "../components/ui/ConfirmModal";

export default function Categories({ user }) {
  const [categories, setCategories] = useState([]);
  const [newCat, setNewCat] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editingValue, setEditingValue] = useState("");

  const [undoTarget, setUndoTarget] = useState(null);
  const [confirmTarget, setConfirmTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [reordering, setReordering] = useState(false);
  const [dropTarget, setDropTarget] = useState(null);
  const [orderMessage, setOrderMessage] = useState("");
  const drag = useRef(null);
  const userId = user.id;

  const loadCategories = useCallback(async () => {
    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", userId)
      .is("deleted_at", null) // ✅ hide deleted
      .order("created_at", { ascending: false });

    setCategories(orderCategories(data ?? [], readViewPreferences(userId)));
  }, [userId]);

  useEffect(() => {
    loadCategories();
  }, [loadCategories]);

  useEffect(() => {
    if (!undoTarget) return;
    const timeout = setTimeout(() => setUndoTarget(null), 5000);
    return () => clearTimeout(timeout);
  }, [undoTarget]);

  async function addCategory() {
    if (!newCat.trim()) return;

    await supabase.from("categories").insert({
      user_id: user.id,
      name: newCat.trim(),
    });

    setNewCat("");
    loadCategories();
  }

  // ✅ UNDO DELETE
  async function undoDelete() {
    if (!undoTarget) return;

    await supabase
      .from("categories")
      .update({ deleted_at: null })
      .eq("id", undoTarget.id);

    setCategories((prev) => orderCategories([undoTarget, ...prev], readViewPreferences(userId)));

    setUndoTarget(null);
  }

  async function saveEdit(id) {
    if (!editingValue.trim()) return;

    await supabase
      .from("categories")
      .update({ name: editingValue.trim() })
      .eq("id", id);

    setEditingId(null);
    setEditingValue("");
    loadCategories();
  }

  async function handleConfirmDelete() {
    if (!confirmTarget || deleting) return;

    const category = confirmTarget;
    const inUseMessage = `“${category.name}” can’t be deleted because at least one active expense uses it.`;
    setConfirmTarget(null);
    setDeleting(true);
    setDeleteError("");

    try {
      const { data: expenses, error: checkError } = await supabase
        .from("expenses")
        .select("id")
        .eq("user_id", user.id)
        .eq("category", category.name)
        .is("deleted_at", null)
        .limit(1);

      if (checkError) {
        setDeleteError("Couldn’t verify whether this category is in use. Please try again.");
        return;
      }
      if (expenses.length > 0) {
        setDeleteError(inUseMessage);
        return;
      }

      const { data: deleted, error } = await supabase
        .from("categories")
        .update({ deleted_at: new Date().toISOString() })
        .eq("user_id", user.id)
        .eq("id", category.id)
        .eq("name", category.name)
        .is("deleted_at", null)
        .select("id")
        .maybeSingle();

      if (error || !deleted) {
        setDeleteError(error?.message === "category_in_use"
          ? inUseMessage
          : "Couldn’t delete this category. Please refresh the list and try again.");
        return;
      }

      setCategories((prev) => prev.filter((c) => c.id !== category.id));
      setUndoTarget(category);
    } finally {
      setDeleting(false);
    }
  }

  function moveCategory(from, to) {
    if (from === to || from < 0 || to < 0 || to >= categories.length) return;
    const updated = [...categories];
    const [moved] = updated.splice(from, 1);
    updated.splice(to, 0, moved);

    try {
      saveViewPreferences(userId, {
        ...readViewPreferences(userId),
        categoryOrder: updated.map(({ id }) => String(id)),
        pinnedCategoryIds: [],
      });
      setCategories(updated);
      setOrderMessage(`${moved.name} moved to position ${to + 1}.`);
    } catch {
      setOrderMessage("Couldn’t save the category order in this browser.");
    }
  }

  function targetAt(event) {
    return document.elementFromPoint(event.clientX, event.clientY)
      ?.closest("[data-category-row]")?.dataset.categoryRow ?? null;
  }

  function clearDrag() {
    drag.current = null;
    setDropTarget(null);
  }

  return (
    <div className="max-w-2xl mx-auto px-4 pt-6 pb-20 space-y-6">

      <SectionTitle>Categories</SectionTitle>

      {deleteError && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800 dark:bg-red-950 dark:text-red-200">
          {deleteError}
        </p>
      )}

      {/* ==== Add Category ==== */}
      <FadeIn>
        <Card>
          <div className="flex items-center gap-3">
            <input
              className="flex-1 border border-slate-300 rounded-lg px-3 py-2 text-sm
                         focus:ring-2 focus:ring-teal-500 outline-none"
              placeholder="Add new category"
              value={newCat}
              onChange={(e) => setNewCat(e.target.value)}
            />
            <button
              onClick={addCategory}
              className="primary py-2 px-4"
            >
              Add
            </button>
          </div>
        </Card>
      </FadeIn>

      {/* ==== Categories List ==== */}
      <FadeIn delay={0.1}>
        <Card>
          {(reordering || categories.length > 1) && (
            <div className="mb-3 flex justify-end">
              <button type="button" aria-pressed={reordering}
                className="rounded-lg px-2 py-1 text-sm font-medium text-teal-600 hover:bg-teal-50 dark:hover:bg-teal-900/30"
                onClick={() => {
                  clearDrag();
                  setOrderMessage("");
                  setReordering(!reordering);
                }}>
                {reordering ? "Done" : "Reorder categories"}
              </button>
            </div>
          )}
          {reordering && (
            <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
              Drag with the handle or use the arrows. This order is saved in this browser for Add and Edit Expense.
            </p>
          )}
          <p role="status" className={orderMessage.startsWith("Couldn’t") ? "mb-3 text-sm text-red-600" : "sr-only"}>
            {orderMessage}
          </p>
          <div className="space-y-3">

            {categories.map((cat, index) => (
              <div
                key={cat.id}
                data-category-row={String(cat.id)}
                className={`flex min-w-0 items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-2 dark:bg-slate-800 ${
                  dropTarget === String(cat.id) ? "ring-2 ring-teal-500" : ""
                }`}
              >
                {reordering ? (
                  <>
                    <span aria-hidden="true" className="touch-none select-none cursor-grab rounded-lg p-2 text-slate-500 active:cursor-grabbing"
                      onPointerDown={(event) => {
                        if (!event.isPrimary || event.button !== 0) return;
                        event.currentTarget.setPointerCapture(event.pointerId);
                        drag.current = { id: String(cat.id), pointer: event.pointerId };
                        setDropTarget(String(cat.id));
                      }}
                      onPointerMove={(event) => {
                        if (drag.current?.pointer === event.pointerId) setDropTarget(targetAt(event));
                      }}
                      onPointerUp={(event) => {
                        if (drag.current?.pointer !== event.pointerId) return;
                        const source = drag.current.id;
                        const target = targetAt(event);
                        clearDrag();
                        moveCategory(categories.findIndex(({ id }) => String(id) === source),
                          categories.findIndex(({ id }) => String(id) === target));
                      }}
                      onPointerCancel={clearDrag}
                      onLostPointerCapture={clearDrag}>
                      <GripVertical size={19} />
                    </span>
                    <span className="min-w-0 flex-1 break-words text-sm font-medium">{cat.name}</span>
                    <div className="flex shrink-0 gap-1">
                      <button type="button" aria-label={`Move ${cat.name} up`} disabled={index === 0}
                        className="rounded-lg p-2 text-teal-600 hover:bg-teal-50 disabled:opacity-30 dark:hover:bg-teal-900/30"
                        onClick={() => moveCategory(index, index - 1)}><ArrowUp size={16} /></button>
                      <button type="button" aria-label={`Move ${cat.name} down`} disabled={index === categories.length - 1}
                        className="rounded-lg p-2 text-teal-600 hover:bg-teal-50 disabled:opacity-30 dark:hover:bg-teal-900/30"
                        onClick={() => moveCategory(index, index + 1)}><ArrowDown size={16} /></button>
                    </div>
                  </>
                ) : (
                  <>
                {/* Left */}
                {editingId === cat.id ? (
                  <input
                    className="border border-slate-300 rounded px-2 py-1 text-sm w-32
                               focus:ring-1 focus:ring-teal-500 outline-none"
                    value={editingValue}
                    onChange={(e) => setEditingValue(e.target.value)}
                  />
                ) : (
                  <span className="font-medium text-sm">{cat.name}</span>
                )}

                {/* Right */}
                <div className="flex gap-3 text-xs font-semibold">

                  {editingId === cat.id ? (
                    <button
                      onClick={() => saveEdit(cat.id)}
                      className="text-green-600 hover:underline"
                    >
                      Save
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setEditingId(cat.id);
                        setEditingValue(cat.name);
                      }}
                      className="text-blue-600 hover:underline"
                    >
                      Edit
                    </button>
                  )}

                  <button
                    onClick={() => {
                      setDeleteError("");
                      setConfirmTarget(cat);
                    }}
                    disabled={deleting}
                    className="text-red-600 hover:underline disabled:opacity-50"
                  >
                    Delete
                  </button>

                </div>
                  </>
                )}
              </div>
            ))}

            {categories.length === 0 && (
              <p className="text-slate-500 text-sm text-center py-4">
                No categories yet. Add one above.
              </p>
            )}

          </div>
        </Card>
      </FadeIn>

      {/* ==== Undo Toast ==== */}
      {undoTarget && (
        <UndoToast
          message="Category deleted"
          onUndo={undoDelete}
        />
      )}

      <ConfirmModal
        open={!!confirmTarget}
        title="Delete category?"
        description="This category will be removed. You can undo this action within 5 seconds."
        onCancel={() => setConfirmTarget(null)}
        onConfirm={handleConfirmDelete}
      />

    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { supabase } from "../supabase";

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

  const loadCategories = useCallback(async () => {
    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("user_id", user.id)
      .is("deleted_at", null) // ✅ hide deleted
      .order("created_at", { ascending: false });

    setCategories(data || []);
  }, [user.id]);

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

    setCategories((prev) => [undoTarget, ...prev]);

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
          <div className="space-y-3">

            {categories.map((cat) => (
              <div
                key={cat.id}
                className="flex items-center justify-between bg-slate-50 rounded-lg px-3 py-2"
              >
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

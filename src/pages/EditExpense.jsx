import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { useNavigate, useParams } from "react-router-dom";
import { orderCategories, readViewPreferences } from "../viewPreferences";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";

export default function EditExpense({ user }) {
  const { id } = useParams();
  const navigate = useNavigate();

  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [date, setDate] = useState("");
  const [categories, setCategories] = useState([]);
  const [note, setNote] = useState("");
  const [originalNote, setOriginalNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const userId = user.id;
  const selectedCategory = categories.some((c) => c.name === category)
    ? category
    : "";

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      supabase.from("expenses").select().eq("id", id).eq("user_id", userId)
        .is("deleted_at", null).abortSignal(signal).single(),
      supabase.from("categories").select("id,name").eq("user_id", userId)
        .is("deleted_at", null).order("created_at", { ascending: false }).abortSignal(signal),
    ]).then(([expense, activeCategories]) => {
      if (signal.aborted) return;
      if (expense.error || activeCategories.error) {
        setError("Couldn’t load the expense or its categories.");
        return;
      }
      setAmount(expense.data.amount);
      setCategory(expense.data.category);
      setDate(expense.data.date);
      setNote(expense.data.note ?? "");
      setOriginalNote(expense.data.note ?? "");
      setCategories(orderCategories(activeCategories.data, readViewPreferences(userId)));
    });
    return () => controller.abort();
  }, [id, userId]);

  async function updateExpense(e) {
    e.preventDefault();

    if (saving || !selectedCategory) return;
    setSaving(true);
    setError("");
    const { data, error } = await supabase
      .from("expenses")
      .update({
        amount: Number(amount),
        category,
        date,
        ...(note.trim() !== originalNote && { note: note.trim() || null }),
      })
      .eq("id", id)
      .eq("user_id", userId)
      .is("deleted_at", null)
      .select("id")
      .maybeSingle();

    setSaving(false);
    if (error || !data) {
      setError("Couldn’t save the expense. Please try again.");
      return;
    }
    navigate("/expenses");
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <SectionTitle>Edit Expense</SectionTitle>

      <FadeIn>
        <Card className="space-y-4">
          <form onSubmit={updateExpense} className="space-y-4">

            {/* Amount */}
            <input
              type="number"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="Amount ₹"
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              required
            />

            {/* Category */}
            <select
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              value={selectedCategory}
              onChange={(e) => setCategory(e.target.value)}
              required
            >
              <option value="" disabled>Select a category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>

            {/* Date */}
            <input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              required
            />

            <details open={originalNote ? true : undefined}>
              <summary className="cursor-pointer text-sm text-teal-600">Expense note</summary>
              <textarea aria-label="Expense note" maxLength={500} value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
            </details>
            {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

            {/* Submit */}
            <button
              className="btn primary"
              disabled={saving}
            >
              {saving ? "Saving…" : "Update Expense"}
            </button>

          </form>
        </Card>
      </FadeIn>
    </div>
  );
}

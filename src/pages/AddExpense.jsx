import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { useNavigate } from "react-router-dom";
import { readViewPreferences } from "../viewPreferences";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";

export default function AddExpense({ user }) {
  const navigate = useNavigate();

  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(
    new Date().toLocaleDateString("en-CA")
  );

  const [categories, setCategories] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [showAllCategories, setShowAllCategories] = useState(false);
  const pins = new Set(readViewPreferences(user.id).pinnedCategoryIds);
  const orderedCategories = [
    ...categories.filter(({ id }) => pins.has(String(id))),
    ...categories.filter(({ id }) => !pins.has(String(id))),
  ];
  const visibleCategories = showAllCategories
    ? orderedCategories
    : orderedCategories.slice(0, 6);

  // --- Load categories ---
  useEffect(() => {
    async function loadCategories() {
      const { data } = await supabase
        .from("categories")
        .select("id,name")
        .eq("user_id", user.id)
        .is("deleted_at", null)
        .order("created_at", { ascending: false });

      setCategories(data || []);
    }

    loadCategories();
  }, [user.id]);

  // --- Save expense ---
  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setError("");

    if (!amount || !category) {
      setError("Please enter amount and category");
      setLoading(false);
      return;
    }

    // Auto-create category if not exists
    const exists = categories.find((c) => c.name === category);

    if (!exists) {
      await supabase.from("categories").insert({
        user_id: user.id,
        name: category,
      });
    }

    // Insert expense
    const { error } = await supabase.from("expenses").insert({
      user_id: user.id,
      amount: Number(amount),
      category,
      date,
      ...(note.trim() && { note: note.trim() }),
    });

    if (error) {
      setError(error.message);
      setLoading(false);
      return;
    }

    navigate("/"); // Back to dashboard
  }

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <SectionTitle>Add Expense</SectionTitle>

      <FadeIn>
        <Card>
          <form onSubmit={handleSubmit} className="space-y-4">

            {/* Amount */}
            <input
              type="number"
              placeholder="Amount ₹"
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
            />

            {/* Quick category chips */}
            <div className="flex flex-wrap gap-2">
              {visibleCategories.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  onClick={() => setCategory(c.name)}
                  className={`px-3 py-1 rounded-full text-sm border transition ${
                    category === c.name
                      ? "bg-teal-500 text-white border-teal-500"
                      : "bg-slate-50 border-slate-200 hover:bg-slate-100"
                  }`}
                >
                  {c.name}
                </button>
              ))}

              {/* Show More / Less toggle */}
              {categories.length > 6 && (
                <button
                  type="button"
                  onClick={() => setShowAllCategories(!showAllCategories)}
                  className="px-3 py-1 rounded-full text-sm border bg-white border-dashed border-slate-300 hover:bg-slate-50 text-slate-600"
                >
                  {showAllCategories ? "Show Less" : `+ ${categories.length - 6} More`}
                </button>
              )}
            </div>

            {/* Manual category input */}
            <input
              placeholder="Or type new category"
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              required
            />

            {/* Date */}
            <input
              type="date"
              className="w-full border border-slate-300 rounded-lg px-3 py-2
                         focus:ring-2 focus:ring-teal-500 outline-none"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              required
            />

            <details>
              <summary className="cursor-pointer text-sm text-teal-600">Add a note</summary>
              <textarea aria-label="Expense note" maxLength={500} value={note}
                onChange={(event) => setNote(event.target.value)}
                className="mt-2 w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700" />
            </details>

            {/* Submit */}
            <button
              disabled={loading}
              className="btn primary"
            >
              {loading ? "Saving..." : "Save Expense"}
            </button>

            {error && (
              <p className="text-red-500 text-sm text-center">{error}</p>
            )}
          </form>
        </Card>
      </FadeIn>
    </div>
  );
}

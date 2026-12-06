import { useEffect, useState } from "react";
import { supabase } from "../supabase";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";
import ExpenseExport from "../components/ExpenseExport";
import RecurringExpenses from "../components/RecurringExpenses";
import { readViewPreferences, REPORT_CHARTS, saveViewPreferences } from "../viewPreferences";

export default function Settings({ user }) {
  const [currency, setCurrency] = useState("₹");
  const [darkMode, setDarkMode] = useState(false);
  const [prefId, setPrefId] = useState(null);
  const [loading, setLoading] = useState(false);
  const [viewPreferences, setViewPreferences] = useState(() => readViewPreferences(user.id));
  const [viewError, setViewError] = useState("");
  const [categories, setCategories] = useState(null);
  const [categoryError, setCategoryError] = useState(false);
  const [showRecurring, setShowRecurring] = useState(false);
  const userId = user.id;

  /* ================= LOAD ================= */
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function loadPreferences() {
      const { data, error } = await supabase
        .from("user_preferences")
        .select("*")
        .eq("user_id", userId)
        .abortSignal(signal)
        .maybeSingle();

      if (signal.aborted || error) return;
      setCurrency(data?.currency || "₹");
      setDarkMode(!!data?.dark_mode);
      setPrefId(data?.id ?? null);
      document.documentElement.classList.toggle("dark", !!data?.dark_mode);
    }

    async function loadCategories() {
      const { data, error } = await supabase
        .from("categories")
        .select("id,name")
        .eq("user_id", userId)
        .is("deleted_at", null)
        .order("name")
        .abortSignal(signal);

      if (signal.aborted) return;
      setCategoryError(!!error);
      setCategories(data ?? []);
    }

    loadPreferences();
    loadCategories();
    return () => controller.abort();
  }, [userId]);

  const activePins = categories?.filter(({ id }) =>
    viewPreferences.pinnedCategoryIds.includes(String(id))
  ).map(({ id }) => String(id)) ?? [];

  function updateViewPreferences(changes) {
    const next = { ...viewPreferences, ...changes };
    try {
      saveViewPreferences(userId, next);
      setViewPreferences(next);
      setViewError("");
    } catch {
      setViewError("Couldn’t save preferences in this browser.");
    }
  }

  /* ================= SAVE ================= */
  async function savePreferences(updated) {
    if (!user) return;
    setLoading(true);

    const payload = {
      currency: updated.currency ?? currency,
      dark_mode: updated.dark_mode ?? darkMode,
    };

    if (prefId) {
      await supabase
        .from("user_preferences")
        .update(payload)
        .eq("id", prefId);
    } else {
      const { data } = await supabase
        .from("user_preferences")
        .insert({
          user_id: user.id,
          ...payload,
        })
        .select()
        .single();

      if (data) setPrefId(data.id);
    }

    // local state updates
    if (updated.currency !== undefined) {
      setCurrency(updated.currency);
    }

    if (updated.dark_mode !== undefined) {
      setDarkMode(updated.dark_mode);
      document.documentElement.classList.toggle("dark", updated.dark_mode);
    }

    setLoading(false);
  }

  /* ================= UI ================= */
  return (
    <div className="max-w-4xl mx-auto px-4 py-8 space-y-6">
      <SectionTitle>Settings</SectionTitle>

      {/* === Profile === */}
      <FadeIn>
        <Card>
          <h2 className="font-semibold mb-2">Profile</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Name: {user?.user_metadata?.full_name || "User"}
          </p>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Email: {user?.email}
          </p>
        </Card>
      </FadeIn>

      {/* === Preferences === */}
      <FadeIn delay={0.1}>
        <Card>
          <h2 className="font-semibold mb-4">Preferences</h2>

          {/* Currency */}
          {/* <div className="flex justify-between items-center text-sm mb-5">
            <label className="text-slate-600 dark:text-slate-400">
              Default Currency
            </label>

            <select
              value={currency}
              onChange={(e) =>
                savePreferences({ currency: e.target.value })
              }
              className="rounded-lg px-2 py-1 bg-transparent border"
            >
              <option value="₹">₹ Rupee</option>
              <option value="$">$ Dollar</option>
              <option value="€">€ Euro</option>
            </select>
          </div> */}

          {/* Theme Toggle */}
          <div className="flex justify-between items-center text-sm">
            <span className="text-slate-600 dark:text-slate-400">
              Appearance
            </span>

            <button
              onClick={() =>
                savePreferences({ dark_mode: !darkMode })
              }
              className={`
                relative w-12 h-7 rounded-full transition
                border
                ${darkMode
                  ? "bg-slate-800 border-slate-600"
                  : "bg-slate-300 border-slate-400"}
              `}
            >
              <span
                className={`
                  absolute top-1 left-1 w-5 h-5 rounded-full transition-transform
                  ${darkMode
                    ? "bg-teal-400 translate-x-5"
                    : "bg-white"}
                `}
              />
            </button>
          </div>

          {loading && (
            <p className="text-xs text-slate-400 mt-3">
              Saving...
            </p>
          )}
        </Card>
      </FadeIn>

      <FadeIn delay={0.15}>
        <Card className="space-y-4">
          <div>
            <h2 className="font-semibold">Default views</h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">Saved in this browser for your account.</p>
          </div>
          <label className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
            Reports chart
            <select
              value={viewPreferences.reportChart}
              onChange={(event) => updateViewPreferences({ reportChart: event.target.value })}
              className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              {Object.entries(REPORT_CHARTS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm sm:flex-row sm:items-center sm:justify-between">
            KPI period
            <select
              value={viewPreferences.kpiPeriod}
              onChange={(event) => updateViewPreferences({ kpiPeriod: event.target.value })}
              className="rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
            >
              <option value="current">This month</option>
              <option value="previous">Last month</option>
            </select>
          </label>
        </Card>
      </FadeIn>

      <FadeIn delay={0.2}>
        <Card>
          <fieldset>
            <legend className="font-semibold">Pinned categories</legend>
            <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
              Pin up to six categories to show first on Add Expense. Pins are saved in this browser.
            </p>
            {categoryError ? (
              <p role="alert" className="text-sm text-red-600">Couldn’t load categories.</p>
            ) : !categories ? (
              <p role="status" className="text-sm">Loading categories…</p>
            ) : categories.length === 0 ? (
              <p className="text-sm">Add a category to start pinning.</p>
            ) : (
              <div className="grid gap-2 sm:grid-cols-2">
                {categories.map(({ id, name }) => {
                  const key = String(id);
                  const pinned = activePins.includes(key);
                  return (
                    <label key={id} className="flex min-w-0 items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={pinned}
                        disabled={!pinned && activePins.length >= 6}
                        onChange={() => updateViewPreferences({
                          pinnedCategoryIds: pinned
                            ? activePins.filter((id) => id !== key)
                            : [...activePins, key],
                        })}
                        className="accent-teal-600"
                      />
                      <span className="break-words">{name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </fieldset>
        </Card>
      </FadeIn>

      {viewError && <p role="alert" className="text-sm text-red-600">{viewError}</p>}

      <ExpenseExport userId={userId} />

      <Card>
        <details onToggle={(event) => setShowRecurring(event.currentTarget.open)}>
          <summary className="cursor-pointer font-semibold">Recurring expenses</summary>
          {showRecurring && <RecurringExpenses userId={userId} currency={currency} />}
        </details>
      </Card>

      {/* === About === */}
      <FadeIn delay={0.2}>
        <Card className="text-sm text-slate-600 dark:text-slate-400">
          NotemySpend v1.1 <br />
          Simple expense tracker built with React + Supabase.
        </Card>
      </FadeIn>
    </div>
  );
}

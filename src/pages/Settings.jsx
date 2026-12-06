import { useState } from "react";
import { Moon, Sun } from "lucide-react";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";
import ExpenseExport from "../components/ExpenseExport";
import RecurringExpenses from "../components/RecurringExpenses";
import { readViewPreferences, REPORT_CHARTS, saveViewPreferences } from "../viewPreferences";

export default function Settings({ user, preferences }) {
  const { currency, darkMode, changeDarkMode, saving, error: appearanceError } = preferences;
  const [viewPreferences, setViewPreferences] = useState(() => readViewPreferences(user.id));
  const [viewError, setViewError] = useState("");
  const [showRecurring, setShowRecurring] = useState(false);
  const userId = user.id;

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
          <fieldset>
            <legend className="mb-3 font-semibold">Appearance</legend>
            <div className="grid grid-cols-2 gap-3 sm:max-w-80">
              {[{ label: "Light", icon: <Sun size={17} aria-hidden="true" />, dark: false },
                { label: "Dark", icon: <Moon size={17} aria-hidden="true" />, dark: true }]
                .map(({ label, icon, dark }) => (
                  <button key={label} type="button" aria-pressed={darkMode === dark} disabled={saving}
                    onClick={() => { if (darkMode !== dark) changeDarkMode(dark); }}
                    className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm ${
                      darkMode === dark
                        ? "border-teal-500 bg-teal-50 text-teal-700 dark:border-teal-400 dark:bg-teal-400/10 dark:text-teal-200"
                        : "border-slate-200 bg-white/70 text-slate-600 hover:border-teal-400 dark:border-slate-700 dark:bg-slate-800/70"
                    }`}>
                    {icon}
                    {label}
                  </button>
                ))}
            </div>
          </fieldset>
          {saving && <p role="status" className="mt-3 text-xs text-slate-500">Saving appearance…</p>}
          {appearanceError && <p role="alert" className="mt-3 text-sm text-red-600">{appearanceError}</p>}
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

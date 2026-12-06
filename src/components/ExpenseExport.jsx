import { useState } from "react";
import { supabase } from "../supabase";
import Card from "./ui/Card";

function csvText(value) {
  const text = String(value ?? "");
  const safeText = /^[\t\r\n]|^\s*[=+\-@＝＋－＠]/u.test(text) ? `'${text}` : text;
  return `"${safeText.replaceAll('"', '""')}"`;
}

export default function ExpenseExport({ userId }) {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [exporting, setExporting] = useState(false);
  const [message, setMessage] = useState("");

  async function exportExpenses(event) {
    event.preventDefault();
    if (exporting) return;
    if (from && to && from > to) {
      setMessage("Choose an end date on or after the start date.");
      return;
    }

    setExporting(true);
    setMessage("");

    try {
      const rows = ["Date,Category,Amount"];
      const pageSize = 500;

      for (let offset = 0; ; offset += pageSize) {
        let query = supabase
          .from("expenses")
          .select("date,category,amount")
          .eq("user_id", userId)
          .is("deleted_at", null)
          .order("date")
          .order("id");

        if (from) query = query.gte("date", from);
        if (to) query = query.lte("date", to);

        const { data, error } = await query.range(offset, offset + pageSize - 1);
        if (error) throw error;

        for (const expense of data) {
          rows.push(`${csvText(expense.date)},${csvText(expense.category)},${Number(expense.amount)}`);
        }
        if (data.length < pageSize) break;
      }

      if (rows.length === 1) {
        setMessage("No expenses found for this date range.");
        return;
      }

      const file = new Blob(["\ufeff", rows.join("\r\n"), "\r\n"], {
        type: "text/csv;charset=utf-8",
      });
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = "notemyspend-expenses.csv";
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setMessage(`Exported ${rows.length - 1} expense${rows.length === 2 ? "" : "s"}.`);
    } catch {
      setMessage("Couldn’t export expenses. Please try again.");
    } finally {
      setExporting(false);
    }
  }

  const dateClass = "rounded-lg border border-slate-300 bg-transparent px-3 py-2 dark:border-slate-700 dark:bg-slate-800";

  return (
    <Card>
      <h2 className="font-semibold">Export expenses</h2>
      <p className="mb-3 text-sm text-slate-500 dark:text-slate-400">
        Download active expenses as a CSV. Leave the dates blank to export all expenses.
      </p>
      <form onSubmit={exportExpenses} className="flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          From
          <input type="date" className={dateClass} value={from} max={to || undefined}
            onChange={(event) => setFrom(event.target.value)} disabled={exporting} />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          To
          <input type="date" className={dateClass} value={to} min={from || undefined}
            onChange={(event) => setTo(event.target.value)} disabled={exporting} />
        </label>
        <button type="submit" className="btn primary" disabled={exporting}>
          {exporting ? "Exporting…" : "Download CSV"}
        </button>
      </form>
      {message && <p role="status" className="mt-3 text-sm">{message}</p>}
    </Card>
  );
}

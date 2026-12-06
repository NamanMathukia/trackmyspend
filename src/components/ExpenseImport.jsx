import { useState } from "react";
import { supabase } from "../supabase";
import { readActiveCategories, readExpenseRows } from "../expenseTools";
import Card from "./ui/Card";

function parseExpenseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  let closed = false;
  text = text.replace(/^\ufeff/, "");

  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quoted) {
      if (char !== '"') cell += char;
      else if (text[index + 1] === '"') {
        cell += '"';
        index++;
      } else {
        quoted = false;
        closed = true;
      }
      continue;
    }
    if (char === "," || char === "\n" || char === "\r") {
      row.push(cell);
      cell = "";
      closed = false;
      if (char !== ",") {
        if (row.some((value) => value.trim())) rows.push(row);
        row = [];
        if (char === "\r" && text[index + 1] === "\n") index++;
      }
    } else if (closed || (char === '"' && cell)) {
      throw new Error("A CSV field has invalid quoting.");
    } else if (char === '"') {
      quoted = true;
    } else {
      cell += char;
    }
  }
  if (quoted) throw new Error("A quoted CSV field was left open.");
  row.push(cell);
  if (row.some((value) => value.trim())) rows.push(row);
  return rows;
}

const expenseKey = ({ date, category, amount }) => JSON.stringify([date, category, Number(amount)]);

function parseRows(text, categories) {
  const [header, ...rows] = parseExpenseCsv(text);
  const columns = header?.map((value) => value.trim().toLowerCase()) ?? [];
  const [dateIndex, categoryIndex, amountIndex, noteIndex] =
    ["date", "category", "amount", "note"].map((name) => columns.indexOf(name));
  if ([dateIndex, categoryIndex, amountIndex].includes(-1)) {
    throw new Error("Include Date, Category, and Amount columns.");
  }
  if (!rows.length || rows.length > 1000) throw new Error("Choose a CSV with 1 to 1,000 expense rows.");

  return rows.map((row, index) => {
    const date = row[dateIndex]?.trim() ?? "";
    const rawCategory = row[categoryIndex] ?? "";
    const unescapedCategory = rawCategory.replace(/^'(?=\s*[=+\-@＝＋－＠]|[\t\r\n])/u, "");
    const category = [rawCategory, unescapedCategory, rawCategory.trim(), unescapedCategory.trim()]
      .find((value) => categories.has(value)) ?? rawCategory.trim();
    const rawAmount = row[amountIndex]?.trim() ?? "";
    const amount = Number(rawAmount);
    const note = row[noteIndex]?.trim() ?? "";
    let issue = "";
    const parsedDate = new Date(`${date}T00:00:00Z`);

    if (row.length !== columns.length) issue = "Wrong number of columns";
    else if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+parsedDate)
      || parsedDate.toISOString().slice(0, 10) !== date || date.startsWith("0000")) issue = "Use a valid YYYY-MM-DD date";
    else if (!categories.has(category)) issue = "Choose an existing active category";
    else if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(rawAmount)
      || !Number.isFinite(amount) || Math.abs(amount) >= 1e12) issue = "Enter a valid numeric amount";
    else if ([...note].length > 500) issue = "Notes can have up to 500 characters";

    return { line: index + 2, expense: { date, category, amount, ...(note && { note }) }, issue };
  });
}

export default function ExpenseImport({ userId, onImported }) {
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState(false);
  const [includeDuplicates, setIncludeDuplicates] = useState(false);
  const [message, setMessage] = useState("");

  async function preview(file) {
    setRows([]);
    setMessage("");
    setIncludeDuplicates(false);
    if (!file) return;
    setBusy(true);

    try {
      if (file.size > 1024 * 1024) throw new Error("Choose a CSV no larger than 1 MB.");
      const { data, error } = await readActiveCategories(userId);
      if (error) throw new Error("Couldn’t load categories for validation.");
      const previewRows = parseRows(await file.text(), new Set(data.map(({ name }) => name)));
      const dates = previewRows.filter(({ issue }) => !issue).map(({ expense }) => expense.date).sort();
      const existing = dates.length
        ? await readExpenseRows(userId, { from: dates[0], to: dates.at(-1) })
        : [];
      const seen = new Set(existing.map(expenseKey));
      setRows(previewRows.map((row) => {
        if (row.issue) return row;
        const key = expenseKey(row.expense);
        const duplicate = seen.has(key);
        seen.add(key);
        return { ...row, duplicate };
      }));
    } catch (error) {
      setMessage(error.message || "Couldn’t preview this CSV.");
    } finally {
      setBusy(false);
    }
  }

  const importable = rows.filter(({ issue, duplicate }) => !issue && (includeDuplicates || !duplicate));
  const invalid = rows.filter(({ issue }) => issue).length;
  const duplicates = rows.filter(({ duplicate }) => duplicate).length;

  async function importExpenses() {
    if (busy || !importable.length) return;
    setBusy(true);
    setMessage("");
    try {
      const hasNotes = importable.some(({ expense }) => expense.note);
      const payload = importable.map(({ expense: { note, ...expense } }) => ({
        ...expense,
        user_id: userId,
        ...(hasNotes && { note: note ?? null }),
      }));
      const { error } = await supabase.from("expenses").insert(payload);
      if (error) throw error;
      setMessage(`Imported ${importable.length} expense${importable.length === 1 ? "" : "s"}.`);
      setRows([]);
      onImported();
    } catch {
      setMessage("Couldn’t confirm the import. Check your expenses before trying again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="space-y-3">
      <h2 className="font-semibold">Import expenses</h2>
      <p className="text-sm text-slate-500">Use Date (YYYY-MM-DD), Category, and Amount columns. Note is optional.</p>
      <label className="block text-sm">
        <span className="sr-only">Choose a CSV file</span>
        <input type="file" accept=".csv,text/csv" disabled={busy} onChange={(event) => {
          const file = event.target.files[0];
          event.target.value = "";
          preview(file);
        }} />
      </label>
      {busy && <p role="status" className="text-sm">Working…</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
      {rows.length > 0 && (
        <>
          <p className="text-sm">{importable.length} ready · {invalid} invalid · {duplicates} possible duplicates</p>
          <div className="max-h-56 overflow-auto">
            <table className="w-full text-left text-sm">
              <thead><tr>{["Row", "Date", "Category", "Amount", "Status"].map((label) => <th key={label} scope="col" className="p-1">{label}</th>)}</tr></thead>
              <tbody>{rows.map(({ line, expense, issue, duplicate }) => (
                <tr key={line} className="border-t border-slate-200 dark:border-slate-700">
                  {[line, expense.date, expense.category, Number.isFinite(expense.amount) ? expense.amount : "—",
                    issue || (duplicate ? "Possible duplicate" : "Ready")].map((value, index) => (
                    <td key={index} className="p-1">{value}</td>
                  ))}
                </tr>
              ))}</tbody>
            </table>
          </div>
          {duplicates > 0 && <label className="flex gap-2 text-sm">
            <input type="checkbox" checked={includeDuplicates} disabled={busy}
              onChange={(event) => setIncludeDuplicates(event.target.checked)} />
            Include possible duplicates
          </label>}
          <button type="button" className="btn primary" disabled={busy || !importable.length} onClick={importExpenses}>
            Import {importable.length} expenses
          </button>
        </>
      )}
    </Card>
  );
}

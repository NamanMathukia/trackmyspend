import { supabase } from "./supabase";

export const fieldClass = "w-full rounded-lg border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800";

export function dateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function monthRange(month) {
  const [year, number] = month.split("-").map(Number);
  return { from: `${month}-01`, to: dateKey(new Date(year, number, 0)) };
}

export function expenseLink(filters) {
  return `/expenses?${new URLSearchParams(filters)}`;
}

export async function readExpenseRows(userId, { from, to, category, min, max } = {}, signal, limit = Infinity) {
  const rows = [];
  const size = 500;

  for (let offset = 0; offset < limit; offset += size) {
    let query = supabase.from("expenses").select("*")
      .eq("user_id", userId).is("deleted_at", null)
      .order("date", { ascending: false }).order("id");
    if (from) query = query.gte("date", from);
    if (to) query = query.lte("date", to);
    if (category) query = query.eq("category", category);
    if (min !== undefined && min !== "") query = query.gte("amount", min);
    if (max !== undefined && max !== "") query = query.lte("amount", max);
    if (signal) query = query.abortSignal(signal);

    const pageSize = Math.min(size, limit - offset);
    const { data, error } = await query.range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < pageSize) break;
  }
  return rows;
}

export function readActiveCategories(userId) {
  return supabase.from("categories").select("id,name")
    .eq("user_id", userId).is("deleted_at", null).order("name");
}

export function expensesMatch(expense, { q, weekday }) {
  const term = q?.trim().toLowerCase();
  if (term && ![expense.category, expense.note, expense.date, expense.amount]
    .some((value) => String(value ?? "").toLowerCase().includes(term))) return false;
  return !weekday || new Date(`${expense.date}T00:00:00Z`).getUTCDay() === Number(weekday);
}

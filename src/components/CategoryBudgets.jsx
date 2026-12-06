import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { dateKey, fieldClass, monthRange, readActiveCategories, readExpenseRows } from "../expenseTools";

export default function CategoryBudgets({ userId, currency }) {
  const [data, setData] = useState(null);
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const month = dateKey(new Date()).slice(0, 7);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      readActiveCategories(userId),
      supabase.from("category_budgets").select("category_id,amount").eq("user_id", userId),
      readExpenseRows(userId, monthRange(month)),
    ]).then(([categories, limits, expenses]) => {
      if (categories.error || limits.error) throw new Error();
      const spent = new Map();
      for (const expense of expenses) {
        spent.set(expense.category, (spent.get(expense.category) ?? 0) + Number(expense.amount));
      }
      if (!cancelled) setData({ categories: categories.data, limits: limits.data, spent });
    }).catch(() => {
      if (!cancelled) setData({ error: true });
    });
    return () => { cancelled = true; };
  }, [loadAttempt, month, userId]);

  async function saveLimit(event) {
    event.preventDefault();
    const value = Number(amount);
    if (busy || !categoryId || value <= 0 || value >= 1e12) return;
    setBusy(true);
    setMessage("");
    const limit = { user_id: userId, category_id: categoryId, amount: value };
    const { error } = await supabase.from("category_budgets").upsert(limit);
    if (error) {
      setMessage("Couldn’t save the category budget.");
    } else {
      setData((previous) => ({
        ...previous,
        limits: [...previous.limits.filter((item) => item.category_id !== categoryId), limit],
      }));
      setCategoryId("");
      setAmount("");
      setMessage("Category budget saved.");
    }
    setBusy(false);
  }

  async function removeLimit(id) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.from("category_budgets").delete().eq("user_id", userId).eq("category_id", id);
    if (error) setMessage("Couldn’t remove the category budget.");
    else {
      setData((previous) => ({ ...previous, limits: previous.limits.filter((item) => item.category_id !== id) }));
      if (categoryId === id) {
        setCategoryId("");
        setAmount("");
      }
      setMessage("Category budget removed.");
    }
    setBusy(false);
  }

  if (!data) return <p role="status" className="mt-3 text-sm">Loading category budgets…</p>;
  if (data.error) return (
    <div className="mt-3 space-y-2 text-sm">
      <p role="alert" className="text-red-600">Couldn’t load category budgets.</p>
      <button type="button" className="font-medium text-teal-600 underline" onClick={() => {
        setData(null);
        setLoadAttempt((attempt) => attempt + 1);
      }}>Retry</button>
    </div>
  );

  const categories = new Map(data.categories.map(({ id, name }) => [String(id), name]));
  const money = (value) => `${currency} ${Number(value).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;

  return (
    <div className="mt-3 space-y-3">
      <p className="text-sm text-slate-500">Set monthly limits for individual categories. These are tracked alongside your overall budget.</p>
      {data.limits.map(({ category_id: id, amount: limit }) => {
        const category = categories.get(id);
        const spent = data.spent.get(category) ?? 0;
        return (
          <div key={id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm">
            <div>
              <p className="font-medium">{category ?? "Deleted category"}</p>
              <p>{category ? `${money(spent)} spent of ${money(limit)}` : `Limit ${money(limit)}`}</p>
              {category && <p className={spent > limit ? "text-red-600" : "text-slate-500"}>
                {spent > limit ? `${money(spent - limit)} over` : `${money(limit - spent)} remaining`}
              </p>}
            </div>
            <div className="flex gap-3">
              {category && <button type="button" className="text-teal-600" disabled={busy}
                onClick={() => { setCategoryId(id); setAmount(String(limit)); }}>Edit</button>}
              <button type="button" className="text-red-600" disabled={busy}
                onClick={() => removeLimit(id)}>Remove</button>
            </div>
          </div>
        );
      })}
      {categories.size > 0 ? (
        <form onSubmit={saveLimit} className="space-y-3">
          <label className="block space-y-1 text-sm">
            <span>Category</span>
            <select value={categoryId} className={fieldClass} required disabled={busy}
              onChange={(event) => {
                const id = event.target.value;
                setCategoryId(id);
                setAmount(String(data.limits.find((item) => item.category_id === id)?.amount ?? ""));
              }}>
              <option value="">Choose a category</option>
              {[...categories].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm">
            <span>Monthly limit ({currency})</span>
            <input type="number" className={fieldClass} value={amount} min="0.01" max="999999999999.99" step="0.01"
              required disabled={busy} onChange={(event) => setAmount(event.target.value)} />
          </label>
          <button type="submit" className="btn primary" disabled={busy}>Save category budget</button>
        </form>
      ) : <p className="text-sm">Add a category before setting a limit.</p>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}

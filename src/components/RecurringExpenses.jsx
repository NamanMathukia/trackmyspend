import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { dateKey, fieldClass, readActiveCategories } from "../expenseTools";

function emptyForm() {
  return { id: "", label: "", category_id: "", amount: "", next_due: dateKey(new Date()) };
}

export default function RecurringExpenses({ userId, currency }) {
  const [data, setData] = useState(null);
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [loadAttempt, setLoadAttempt] = useState(0);
  const today = dateKey(new Date());

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      readActiveCategories(userId),
      supabase.from("recurring_expenses").select("id,label,category_id,amount,next_due,billing_day")
        .eq("user_id", userId).order("next_due"),
    ]).then(([categories, schedules]) => {
      if (!cancelled) setData(categories.error || schedules.error
        ? { error: true } : { categories: categories.data, schedules: schedules.data });
    }).catch(() => {
      if (!cancelled) setData({ error: true });
    });
    return () => { cancelled = true; };
  }, [loadAttempt, userId]);

  function reloadSchedules() {
    setData(null);
    setLoadAttempt((attempt) => attempt + 1);
  }

  function updateList(id, item) {
    setData((previous) => {
      const schedules = previous.schedules.filter((schedule) => schedule.id !== id);
      if (item) schedules.push(item);
      schedules.sort((first, second) => first.next_due.localeCompare(second.next_due));
      return { ...previous, schedules };
    });
  }

  async function saveSchedule(event) {
    event.preventDefault();
    const amount = Number(form.amount);
    const label = form.label.trim();
    if (busy || !label || !form.category_id || amount <= 0 || amount >= 1e12) return;
    setBusy(true);
    setMessage("");

    const payload = {
      user_id: userId,
      label,
      category_id: form.category_id,
      amount,
      next_due: form.next_due,
      billing_day: form.originalDue === form.next_due ? form.billing_day : Number(form.next_due.slice(-2)),
    };
    const table = supabase.from("recurring_expenses");
    const request = form.id
      ? table.update(payload).eq("id", form.id).eq("user_id", userId).eq("next_due", form.originalDue)
      : table.insert(payload);
    const { data: saved, error } = await request.select("id,label,category_id,amount,next_due,billing_day").maybeSingle();
    if (error) {
      setMessage("Couldn’t save this schedule. Please try again.");
    } else if (!saved) {
      setForm(null);
      setMessage("This schedule changed. Review the latest schedule before editing again.");
      reloadSchedules();
    } else {
      updateList(saved.id, saved);
      setForm(null);
      setMessage("Recurring expense saved.");
    }
    setBusy(false);
  }

  async function recordPayment(item) {
    if (busy || item.next_due > today) return;
    setBusy(true);
    setMessage("");
    const { data: nextDue, error } = await supabase.rpc("record_recurring_expense", {
      recurring_id: item.id, expected_due: item.next_due, paid_on: today,
    });
    if (error || !nextDue) {
      setMessage(error?.code === "P0001" ? error.message : "Couldn’t confirm the payment. Check Expenses before retrying.");
      reloadSchedules();
    } else {
      updateList(item.id, { ...item, next_due: nextDue });
      setMessage(`${item.label} recorded for today.`);
    }
    setBusy(false);
  }

  async function removeSchedule(item) {
    if (busy || !window.confirm(`Remove the schedule for “${item.label}”? Previously recorded payments will stay in Expenses.`)) return;
    setBusy(true);
    setMessage("");
    const { error } = await supabase.from("recurring_expenses").delete().eq("id", item.id).eq("user_id", userId);
    if (error) setMessage("Couldn’t remove this schedule.");
    else {
      updateList(item.id);
      if (form?.id === item.id) setForm(null);
    }
    setBusy(false);
  }

  if (!data) return <p role="status" className="mt-3 text-sm">Loading recurring expenses…</p>;
  if (data.error) return (
    <div className="mt-3 space-y-2 text-sm">
      <p role="alert" className="text-red-600">Couldn’t load recurring expenses.</p>
      <button type="button" className="font-medium text-teal-600 underline" onClick={reloadSchedules}>Retry</button>
    </div>
  );

  const categories = new Map(data.categories.map(({ id, name }) => [String(id), name]));

  return (
    <div className="mt-3 space-y-3">
      <p className="text-sm text-slate-500">Track monthly bills and record each payment when you make it.</p>
      {data.schedules.map((item) => (
        <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 border-b pb-2 text-sm">
          <div>
            <p className="font-medium">{item.label}</p>
            <p>{currency} {Number(item.amount).toLocaleString()} · {categories.get(item.category_id) ?? "Choose an active category"}</p>
            <p className={item.next_due < today ? "text-red-600" : "text-slate-500"}>Due {item.next_due}</p>
          </div>
          <div className="flex flex-wrap gap-3">
            {item.next_due <= today && <button type="button" className="font-medium text-teal-600" disabled={busy || !categories.has(item.category_id)}
              onClick={() => recordPayment(item)}>Record payment today</button>}
            <button type="button" className="text-teal-600" disabled={busy}
              onClick={() => setForm({
                ...item,
                originalDue: item.next_due,
                amount: String(item.amount),
                category_id: categories.has(item.category_id) ? item.category_id : "",
              })}>Edit</button>
            <button type="button" className="text-red-600" disabled={busy} onClick={() => removeSchedule(item)}>Remove</button>
          </div>
        </div>
      ))}
      {!form ? (
        categories.size ? <button type="button" className="btn primary" disabled={busy} onClick={() => setForm(emptyForm())}>
          Add recurring expense
        </button> : <p className="text-sm">Add a category before creating a schedule.</p>
      ) : (
        <form onSubmit={saveSchedule} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-sm"><span>Name</span>
              <input className={fieldClass} value={form.label} maxLength={100} required disabled={busy}
                onChange={(event) => setForm({ ...form, label: event.target.value })} />
            </label>
            <label className="space-y-1 text-sm"><span>Category</span>
              <select className={fieldClass} value={form.category_id} required disabled={busy}
                onChange={(event) => setForm({ ...form, category_id: event.target.value })}>
                <option value="">Choose a category</option>
                {[...categories].map(([id, name]) => <option key={id} value={id}>{name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm"><span>Amount ({currency})</span>
              <input className={fieldClass} type="number" min="0.01" max="999999999999.99" step="0.01"
                value={form.amount} required disabled={busy} onChange={(event) => setForm({ ...form, amount: event.target.value })} />
            </label>
            <label className="space-y-1 text-sm"><span>Next due date</span>
              <input className={fieldClass} type="date" value={form.next_due} required disabled={busy}
                onChange={(event) => setForm({ ...form, next_due: event.target.value })} />
            </label>
          </div>
          <div className="flex gap-3">
            <button type="submit" className="btn primary" disabled={busy}>Save schedule</button>
            <button type="button" className="text-sm text-teal-600" disabled={busy} onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}
      {message && <p role="status" className="text-sm">{message}</p>}
    </div>
  );
}

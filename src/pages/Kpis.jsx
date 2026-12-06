import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { supabase } from "../supabase";
import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import useCurrency from "../hooks/useCurrency";
import { readViewPreferences } from "../viewPreferences";
import { dateKey, expenseLink, monthRange } from "../expenseTools";

const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const percentFormat = new Intl.NumberFormat(undefined, {
  style: "percent",
  maximumFractionDigits: 1,
});
const dateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

function getPeriods(month, today) {
  const [year, monthNumber] = month.split("-").map(Number);
  const previousMonth = dateKey(new Date(year, monthNumber - 2, 1));
  const nextMonth = dateKey(new Date(year, monthNumber, 1));
  const daysInMonth = new Date(year, monthNumber, 0).getDate();
  const daysInPreviousMonth = new Date(year, monthNumber - 1, 0).getDate();
  const isCurrentMonth = month === today.slice(0, 7);
  const elapsedDays = isCurrentMonth ? Number(today.slice(-2)) : daysInMonth;
  const previousCutoff = isCurrentMonth
    ? Math.min(elapsedDays, daysInPreviousMonth)
    : daysInPreviousMonth;
  return {
    previousMonth,
    nextMonth,
    elapsedDays,
    isCurrentMonth,
    previousEnd: `${previousMonth.slice(0, 8)}${String(previousCutoff).padStart(2, "0")}`,
  };
}

async function loadExpenses(userId, start, end, signal) {
  const expenses = [];
  const pageSize = 500;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase
      .from("expenses")
      .select("amount,category,date")
      .eq("user_id", userId)
      .is("deleted_at", null)
      .gte("date", start)
      .lt("date", end)
      .order("date")
      .order("id")
      .range(offset, offset + pageSize - 1)
      .abortSignal(signal);

    if (error) return { error };
    expenses.push(...data);
    if (data.length < pageSize) return { data: expenses };
  }
}

function summarize(expenses, month, today, previousEnd) {
  const totalsByCategory = new Map();
  const totalsByDay = new Map();
  let total = 0;
  let previousTotal = 0;
  let count = 0;
  let largest = null;

  for (const expense of expenses) {
    const amount = Number(expense.amount);
    if (!expense.date.startsWith(month)) {
      if (expense.date <= previousEnd) previousTotal += amount;
      continue;
    }
    if (expense.date > today) continue;

    const category = expense.category || "Uncategorized";
    total += amount;
    count++;
    totalsByCategory.set(category, (totalsByCategory.get(category) ?? 0) + amount);
    totalsByDay.set(expense.date, (totalsByDay.get(expense.date) ?? 0) + amount);
    if (!largest || amount > largest.amount) largest = { amount, category };
  }

  const highest = (totals) => Array.from(totals).reduce(
    (best, entry) => !best || entry[1] > best[1] ? entry : best, null
  );

  return {
    total,
    previousTotal,
    count,
    largest,
    categoryCount: totalsByCategory.size,
    spendingDays: totalsByDay.size,
    topCategory: highest(totalsByCategory),
    highestDay: highest(totalsByDay),
  };
}

function MetricGroup({ title, metrics }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold">{title}</h2>
      <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {metrics.map(([label, value, detail, link]) => (
          <Card key={label} className="min-w-0">
            <dt className="text-sm text-slate-500 dark:text-slate-400">{label}</dt>
            <dd className="mt-1 break-words text-xl font-semibold tabular-nums">{value}</dd>
            {detail && <dd className="mt-1 break-words text-xs text-slate-500 dark:text-slate-400">{detail}</dd>}
            {link && <dd className="mt-2 text-xs">
              <Link to={link} aria-label={`View expenses for ${label.toLowerCase()}`}
                className="font-medium text-teal-600 underline">View expenses</Link>
            </dd>}
          </Card>
        ))}
      </dl>
    </section>
  );
}

export default function Kpis({ user }) {
  const today = dateKey(new Date());
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(() =>
    readViewPreferences(user.id).kpiPeriod === "previous"
      ? getPeriods(currentMonth, today).previousMonth.slice(0, 7)
      : currentMonth
  );
  const [result, setResult] = useState(null);
  const userId = user.id;
  const currency = useCurrency(user);
  const { previousMonth, nextMonth, elapsedDays, isCurrentMonth, previousEnd } =
    getPeriods(month, today);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    async function load() {
      const [expenses, budget] = await Promise.all([
        loadExpenses(userId, previousMonth, nextMonth, signal),
        isCurrentMonth
          ? supabase
            .from("budgets")
            .select("monthly_budget")
            .eq("user_id", userId)
            .order("created_at", { ascending: false })
            .limit(1)
            .abortSignal(signal)
            .maybeSingle()
          : { data: null },
      ]);

      if (!signal.aborted) setResult({ userId, month, expenses, budget });
    }

    load();
    return () => controller.abort();
  }, [isCurrentMonth, month, nextMonth, previousMonth, userId]);

  const active = result?.userId === userId && result.month === month ? result : null;
  const summary = active?.expenses.data
    ? summarize(active.expenses.data, month, today, previousEnd)
    : null;
  const money = (value) => `${currency} ${numberFormat.format(value)}`;
  const budget = Number(active?.budget.data?.monthly_budget ?? 0);
  const comparison = isCurrentMonth ? "Same period last month" : "Previous month";
  const period = monthRange(month);
  if (isCurrentMonth) period.to = today;

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <SectionTitle>Spending KPIs</SectionTitle>
        <label className="flex flex-col gap-1 text-sm font-medium">
          Month
          <input
            type="month"
            value={month}
            max={currentMonth}
            onChange={(event) => {
              const value = event.target.value;
              if (value && value <= currentMonth) setMonth(value);
            }}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800"
          />
        </label>
      </div>

      {!active && <p role="status" className="text-sm">Loading spending metrics…</p>}
      {active?.expenses.error && <p role="alert" className="text-sm text-red-600">Couldn’t load expenses.</p>}
      {summary && (
        <>
          <MetricGroup title="Spending" metrics={[
            ["Total spent", money(summary.total), null, expenseLink(period)],
            [comparison, money(summary.previousTotal), null, expenseLink({ from: previousMonth, to: previousEnd })],
            ["Change in spending", money(summary.total - summary.previousTotal),
              summary.previousTotal > 0
                ? `${percentFormat.format((summary.total - summary.previousTotal) / summary.previousTotal)} vs. prior period`
                : "No prior spending for a percentage comparison"],
            ["Average spend per day", money(summary.total / elapsedDays), `Across ${elapsedDays} calendar days`],
          ]} />

          {isCurrentMonth && (
            active.budget.error ? (
              <p role="alert" className="text-sm text-red-600">Couldn’t load the monthly budget.</p>
            ) : budget > 0 ? (
              <MetricGroup title="Monthly budget" metrics={[
                ["Budget", money(budget)],
                [summary.total > budget ? "Over budget by" : "Budget remaining", money(Math.abs(budget - summary.total))],
                ["Budget used", percentFormat.format(summary.total / budget)],
              ]} />
            ) : (
              <Card><Link to="/budget" className="font-medium text-teal-600 underline">Set a monthly budget</Link></Card>
            )
          )}

          <MetricGroup title="Expense activity" metrics={[
            ["Expenses recorded", numberFormat.format(summary.count)],
            ["Days with expenses", numberFormat.format(summary.spendingDays)],
            ["Average expense", summary.count ? money(summary.total / summary.count) : "—"],
            ["Largest expense", summary.largest ? money(summary.largest.amount) : "—", summary.largest?.category],
            ["Categories used", numberFormat.format(summary.categoryCount)],
            ["Top spending category", summary.topCategory?.[0] ?? "—",
              summary.topCategory ? money(summary.topCategory[1]) : null,
              summary.topCategory && summary.topCategory[0] !== "Uncategorized"
                ? expenseLink({ ...period, category: summary.topCategory[0] }) : null],
            ["Highest spending day", summary.highestDay ? money(summary.highestDay[1]) : "—",
              summary.highestDay ? dateFormat.format(new Date(summary.highestDay[0])) : null,
              summary.highestDay ? expenseLink({ from: summary.highestDay[0], to: summary.highestDay[0] }) : null],
          ]} />
        </>
      )}
    </div>
  );
}

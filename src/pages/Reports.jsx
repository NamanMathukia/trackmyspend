import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";
import useCurrency from "../hooks/useCurrency";
import { readViewPreferences, REPORT_CHARTS } from "../viewPreferences";
import { expenseLink, monthRange } from "../expenseTools";

import {
  PieChart,
  Pie,
  Cell,
  Tooltip,
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  BarChart,
  Bar,
} from "recharts";

const COLORS = [
  "#14b8a6",
  "#0ea5e9",
  "#f97316",
  "#8b5cf6",
  "#ec4899",
  "#22c55e",
];

const AXIS_TICK = { fontSize: 12, fill: "var(--chart-axis)" };
const TOOLTIP_SURFACE = {
  backgroundColor: "var(--chart-tooltip)",
  border: "1px solid var(--chart-grid)",
  borderRadius: 12,
  color: "var(--chart-text)",
};
const TOOLTIP_TEXT = { color: "var(--chart-text)" };

function sumExpenses(expenses, getKey, getValue = (expense) => Number(expense.amount)) {
  const totals = new Map();
  for (const expense of expenses) {
    const key = getKey(expense);
    totals.set(key, (totals.get(key) ?? 0) + getValue(expense));
  }
  return totals;
}

function categoryTotals(expenses) {
  return Array.from(sumExpenses(expenses, (expense) => expense.category),
    ([name, value]) => ({ name, value }));
}

const monthFormatter = new Intl.DateTimeFormat(undefined, {
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

const weekdayFormatter = new Intl.DateTimeFormat(undefined, {
  weekday: "short",
  timeZone: "UTC",
});
const weekdays = Array.from({ length: 7 }, (_, index) =>
  new Date(Date.UTC(2024, 0, index + 1))
);
const amountFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 2,
});
const expenseMonth = (expense) => expense.date.slice(0, 7);
const expenseDate = (expense) => expense.date;

export default function Reports({ user }) {
  const [report, setReport] = useState(null);
  const [chart, setChart] = useState(() => readViewPreferences(user?.id).reportChart);
  const [month, setMonth] = useState("");
  const userId = user?.id;
  const currency = useCurrency(user);
  const navigate = useNavigate();

  useEffect(() => {
    if (!userId) return;

    let latestRequest = 0;

    async function loadExpenses() {
      const request = ++latestRequest;
      const { data, error } = await supabase
        .from("expenses")
        .select("amount,category,date")
        .eq("user_id", userId)
        .is("deleted_at", null)
        .order("date", { ascending: true });

      if (request === latestRequest) {
        setReport({ userId, expenses: data ?? [], error });
      }
    }

    loadExpenses();

    const channel = supabase
      .channel("expenses-reports")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "expenses",
        filter: `user_id=eq.${userId}`,
      }, loadExpenses)
      .subscribe();

    return () => {
      latestRequest++;
      supabase.removeChannel(channel);
    };
  }, [userId]);

  const activeReport = report?.userId === userId ? report : null;
  const expenses = activeReport?.expenses;
  const allCategories = useMemo(() => categoryTotals(expenses ?? []), [expenses]);
  const totalSpent = allCategories.reduce((sum, category) => sum + category.value, 0);
  const topCategory =
    allCategories.length > 0
      ? allCategories.reduce((a, b) => (a.value > b.value ? a : b))
      : null;

  const selectedMonth = month || expenses?.at(-1)?.date?.slice(0, 7) || "";
  const isCategoryChart = chart === "category" || chart === "monthlyCategory";
  const usesMonthPicker = chart === "monthlyCategory" || chart === "cumulative";
  const isLineChart = chart === "daily" || chart === "cumulative";
  const isCountChart = chart === "monthlyCount";
  const formatValue = (value) => isCountChart
    ? amountFormatter.format(value)
    : `${currency} ${amountFormatter.format(value)}`;

  const chartData = useMemo(() => {
    if (chart === "category") return allCategories;
    const datedExpenses = expenses?.filter((expense) => expense.date) ?? [];
    if (!datedExpenses.length) return [];

    if (usesMonthPicker) {
      const monthExpenses = datedExpenses.filter((expense) =>
        expenseMonth(expense) === selectedMonth
      );
      if (chart === "monthlyCategory") return categoryTotals(monthExpenses);
      if (!monthExpenses.length) return [];

      const dailyTotals = sumExpenses(monthExpenses, expenseDate);
      const [year, monthNumber] = selectedMonth.split("-").map(Number);
      const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
      let runningTotal = 0;

      return Array.from({ length: daysInMonth }, (_, index) => {
        const day = String(index + 1).padStart(2, "0");
        const date = `${selectedMonth}-${day}`;
        runningTotal += dailyTotals.get(date) ?? 0;
        return { date, amount: runningTotal };
      });
    }

    if (chart === "weekday") {
      const totals = sumExpenses(datedExpenses, (expense) =>
        new Date(`${expense.date}T00:00:00Z`).getUTCDay()
      );

      return weekdays.map((day) => ({
        date: weekdayFormatter.format(day),
        weekday: day.getUTCDay(),
        amount: totals.get(day.getUTCDay()) ?? 0,
      }));
    }

    if (chart === "daily") {
      return Array.from(sumExpenses(datedExpenses, expenseDate),
        ([date, amount]) => ({ date, amount }));
    }

    const monthlyCounts = chart === "monthly" ? null :
      sumExpenses(datedExpenses, expenseMonth, () => 1);
    const monthlyValues = isCountChart
      ? monthlyCounts
      : sumExpenses(datedExpenses, expenseMonth);

    return Array.from(monthlyValues, ([date, value]) => ({
      date: monthFormatter.format(new Date(`${date}-01T00:00:00Z`)),
      month: date,
      amount: chart === "monthlyAverage" ? value / monthlyCounts.get(date) : value,
    }));
  }, [allCategories, chart, expenses, isCountChart, selectedMonth, usesMonthPicker]);

  function pointLink(point) {
    if (isCategoryChart) return expenseLink({
      category: point.name,
      ...(usesMonthPicker && monthRange(selectedMonth)),
    });
    if (chart === "weekday") return expenseLink({ weekday: point.weekday });
    if (chart === "cumulative") return expenseLink({ from: `${selectedMonth}-01`, to: point.date });
    if (chart === "daily") return expenseLink({ from: point.date, to: point.date });
    return expenseLink(monthRange(point.month));
  }

  function openPoint(index) {
    const point = chartData[index];
    if (point) navigate(pointLink(point));
  }

  return (
    <div className="max-w-5xl mx-auto px-4 py-6 space-y-5">

      <SectionTitle>Reports</SectionTitle>

      {/* === Quick Insights === */}
      <FadeIn>
        <div className="grid grid-cols-2 gap-3">
          <Card className="text-center">
            <p className="text-xs text-slate-500">Total Spent</p>
            <p className="text-lg font-bold">
              {activeReport && !activeReport.error ? `${currency} ${totalSpent}` : "—"}
            </p>
          </Card>

          <Card className="text-center">
            <p className="text-xs text-slate-500">Top Category</p>
            <p className="text-lg font-bold">
              {topCategory ? topCategory.name : "-"}
            </p>
          </Card>
        </div>
      </FadeIn>

      <FadeIn>
        <Card>
          <div className="mb-4 flex flex-wrap items-end gap-3">
            <label className="flex flex-col gap-1 text-sm font-semibold">
              Chart
              <select
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 font-normal"
                value={chart}
                onChange={(event) => setChart(event.target.value)}
              >
                {Object.entries(REPORT_CHARTS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>

            {usesMonthPicker && (
              <label className="flex flex-col gap-1 text-sm font-semibold">
                Month
                <input
                  type="month"
                  className="rounded-lg border border-slate-300 px-3 py-2 font-normal"
                  value={selectedMonth}
                  onChange={(event) => setMonth(event.target.value)}
                />
              </label>
            )}
          </div>

          {!activeReport ? (
            <p role="status" className="text-sm text-slate-500">Loading report…</p>
          ) : activeReport.error ? (
            <p role="alert" className="text-sm text-red-600">Couldn’t load expenses.</p>
          ) : chartData.length === 0 ? (
            <p className="text-slate-400 text-sm">No data yet</p>
          ) : isCategoryChart ? (
            <>
              <div className="h-56 flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={chartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={60}
                      outerRadius={95}
                      paddingAngle={2}
                      onClick={(_, index) => openPoint(index)}
                      className="cursor-pointer"
                    >
                      {chartData.map(({ name }, i) => (
                        <Cell
                          key={name}
                          fill={COLORS[i % COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip formatter={formatValue} contentStyle={TOOLTIP_SURFACE} itemStyle={TOOLTIP_TEXT} />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              {/* Legend */}
              <div className="mt-2 flex flex-wrap justify-center gap-3 text-xs text-slate-600">
                {chartData.map((c, i) => (
                  <Link key={c.name} to={pointLink(c)} className="flex items-center gap-1 underline-offset-2 hover:underline">
                    <span
                      className="w-2 h-2 rounded-full"
                      style={{ backgroundColor: COLORS[i % COLORS.length] }}
                    />
                    {c.name}
                  </Link>
                ))}
              </div>
            </>
          ) : !isLineChart ? (
            <div className="h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={AXIS_TICK} stroke="var(--chart-grid)" minTickGap={12} />
                  <YAxis tick={AXIS_TICK} stroke="var(--chart-grid)" allowDecimals={!isCountChart} />
                  <Tooltip formatter={formatValue} contentStyle={TOOLTIP_SURFACE} itemStyle={TOOLTIP_TEXT}
                    cursor={{ fill: "var(--chart-hover)" }} />
                  <Bar dataKey="amount" name={isCountChart ? "Expenses" : "Amount"} fill="#14b8a6"
                    className="cursor-pointer" onClick={(_, index) => openPoint(index)} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="h-48">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} onClick={(state) => openPoint(state?.activeTooltipIndex)}>
                  <CartesianGrid stroke="var(--chart-grid)" strokeDasharray="3 3" />
                  <XAxis dataKey="date" hide={chart === "daily"} tick={AXIS_TICK} stroke="var(--chart-grid)"
                    tickFormatter={(date) => date.slice(-2)} />
                  <YAxis tick={AXIS_TICK} stroke="var(--chart-grid)" />
                  <Tooltip formatter={formatValue} contentStyle={TOOLTIP_SURFACE} itemStyle={TOOLTIP_TEXT}
                    cursor={{ stroke: "var(--chart-axis)" }} />
                  <Line
                    type={chart === "cumulative" ? "stepAfter" : "monotone"}
                    dataKey="amount"
                    name={chart === "cumulative" ? "Running total" : "Amount"}
                    stroke="#14b8a6"
                    strokeWidth={3}
                    dot={chart === "daily" ? { r: 4 } : false}
                    activeDot={{ cursor: "pointer" }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
          {!isCategoryChart && chartData.length > 0 && (
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-teal-600">View underlying expenses</summary>
              <ul className="mt-2 flex max-h-32 flex-wrap gap-x-4 gap-y-2 overflow-auto">
                {chartData.map((point) => (
                  <li key={point.date}><Link to={pointLink(point)} className="underline">{point.date}</Link></li>
                ))}
              </ul>
            </details>
          )}
        </Card>
      </FadeIn>
    </div>
  );
}

export const REPORT_CHARTS = {
  category: "Spending by Category",
  daily: "Daily Spending",
  monthly: "Monthly Expenses",
  monthlyCategory: "Monthly Spending by Category",
  weekday: "Spending by Weekday",
  cumulative: "Cumulative Spending by Month",
  monthlyCount: "Monthly Expense Count",
  monthlyAverage: "Average Expense by Month",
};

const defaults = {
  reportChart: "category",
  kpiPeriod: "current",
  pinnedCategoryIds: [],
};

function storageKey(userId) {
  return `notemyspend:view-preferences:${userId}`;
}

export function readViewPreferences(userId) {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey(userId)));
    return {
      reportChart: Object.hasOwn(REPORT_CHARTS, saved?.reportChart)
        ? saved.reportChart
        : defaults.reportChart,
      kpiPeriod: saved?.kpiPeriod === "previous" ? "previous" : defaults.kpiPeriod,
      pinnedCategoryIds: Array.isArray(saved?.pinnedCategoryIds)
        ? saved.pinnedCategoryIds.map(String)
        : defaults.pinnedCategoryIds,
    };
  } catch {
    return defaults;
  }
}

export function saveViewPreferences(userId, preferences) {
  localStorage.setItem(storageKey(userId), JSON.stringify(preferences));
}

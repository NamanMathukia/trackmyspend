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
  categoryOrder: [],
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
      categoryOrder: Array.isArray(saved?.categoryOrder)
        ? saved.categoryOrder.map(String)
        : defaults.categoryOrder,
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

export function orderCategories(categories, preferences) {
  const { categoryOrder, pinnedCategoryIds } = preferences;
  const ids = categoryOrder.length ? categoryOrder : pinnedCategoryIds;
  const ranks = new Map(ids.map((id, index) => [id, categoryOrder.length ? index : 0]));
  const unlisted = ids.length;
  const rank = (id) => ranks.get(String(id)) ?? unlisted;
  return [...categories].sort((first, second) => rank(first.id) - rank(second.id));
}

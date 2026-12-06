import { fieldClass } from "../expenseTools";

const fields = [
  ["q", "Search", "search", "Description or category"],
  ["category", "Category", "text", "Any category"],
  ["from", "From", "date"],
  ["to", "To", "date"],
  ["min", "Minimum amount", "number"],
  ["max", "Maximum amount", "number"],
];

export default function ExpenseFilters({ filters, onApply, onClear }) {
  return (
    <form className="mt-3 space-y-3" onSubmit={(event) => {
      event.preventDefault();
      const values = new FormData(event.currentTarget);
      const params = new URLSearchParams();
      for (const [key, value] of values) {
        if (value.trim()) params.set(key, value.trim());
      }
      onApply(params);
    }}>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {fields.map(([name, label, type, placeholder]) => (
          <label key={name} className="space-y-1 text-sm">
            <span>{label}</span>
            <input className={fieldClass} name={name} type={type}
              defaultValue={filters[name] ?? ""} placeholder={placeholder}
              step={type === "number" ? "any" : undefined} />
          </label>
        ))}
        {filters.weekday && (
          <label className="space-y-1 text-sm">
            <span>Weekday</span>
            <select className={fieldClass} name="weekday" defaultValue={filters.weekday}>
              <option value="">Any weekday</option>
              {["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
                .map((day, index) => <option key={day} value={index}>{day}</option>)}
            </select>
          </label>
        )}
      </div>
      <div className="flex gap-3">
        <button type="submit" className="btn primary">Apply filters</button>
        <button type="button" onClick={(event) => {
          event.currentTarget.form.reset();
          onClear();
        }} className="text-sm text-teal-600 underline">Clear filters</button>
      </div>
    </form>
  );
}

import { useEffect, useState } from "react";
import { supabase } from "../supabase";
import { Link, useSearchParams } from "react-router-dom";

import Card from "../components/ui/Card";
import SectionTitle from "../components/ui/SectionTitle";
import FadeIn from "../components/ui/FadeIn";
import useCurrency from "../hooks/useCurrency";
import ConfirmModal from "../components/ui/ConfirmModal";
import UndoToast from "../components/ui/UndoToast";
import ExpenseFilters from "../components/ExpenseFilters";
import ExpenseImport from "../components/ExpenseImport";
import { expensesMatch, readExpenseRows } from "../expenseTools";

export default function Expenses({ user }) {
  // ================= STATE =================
  const [params, setParams] = useSearchParams();
  const search = params.toString();
  const filters = Object.fromEntries(params);
  const [result, setResult] = useState(null);
  const [revision, setRevision] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [showImport, setShowImport] = useState(false);
  const [mutationError, setMutationError] = useState("");
  const userId = user.id;
  const active = result?.search === search && result.revision === revision && result.userId === userId
    ? result : null;
  const expenses = active?.rows ?? [];
  const visible = expenses.filter((expense) => expensesMatch(expense, filters));
  const total = visible.reduce((sum, expense) => sum + Number(expense.amount), 0);

  // modal control (ONLY for confirmation)
  const [confirmTarget, setConfirmTarget] = useState(null);

  // undo control (ONLY for undo)
  const [undoTarget, setUndoTarget] = useState(null);

  const currency = useCurrency(user);

  // ================= FETCH =================
  useEffect(() => {
    const controller = new AbortController();
    const criteria = Object.fromEntries(new URLSearchParams(search));
    readExpenseRows(userId, criteria, controller.signal, search ? Infinity : pageSize + 1)
      .then((rows) => {
        if (!controller.signal.aborted) setResult({ search, revision, userId, rows });
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult({ search, revision, userId, error: true });
      });
    return () => controller.abort();
  }, [pageSize, revision, search, userId]);

  useEffect(() => {
    if (!undoTarget) return;
    const timeout = setTimeout(() => setUndoTarget(null), 5000);
    return () => clearTimeout(timeout);
  }, [undoTarget]);

  // ================= DELETE =================
  async function softDeleteExpense(expense) {
    if (!expense) return;

    // close modal immediately
    setConfirmTarget(null);

    setMutationError("");
    const { error } = await supabase
      .from("expenses")
      .update({ deleted_at: new Date().toISOString() })
      .eq("id", expense.id)
      .eq("user_id", user.id);

    if (error) {
      setMutationError("Couldn’t delete the expense.");
      return;
    }

    setResult((prev) => prev?.rows
      ? { ...prev, rows: prev.rows.filter((e) => e.id !== expense.id) }
      : prev);
    setUndoTarget(expense);
  }

  // ================= UNDO =================
  async function undoDelete() {
    if (!undoTarget) return;

    setMutationError("");
    const { error } = await supabase
      .from("expenses")
      .update({ deleted_at: null })
      .eq("id", undoTarget.id)
      .eq("user_id", user.id);

    if (error) {
      setMutationError("Couldn’t restore the expense.");
      return;
    }

    setRevision((value) => value + 1);
    setUndoTarget((previous) => previous?.id === undoTarget.id ? null : previous);
  }

  // ================= UI =================
  return (
    <div className="max-w-5xl mx-auto px-4 py-8 space-y-6">
      <SectionTitle>All Expenses</SectionTitle>
      {mutationError && <p role="alert" className="text-sm text-red-600">{mutationError}</p>}

      <div className="flex flex-wrap items-start gap-3">
        <details key={search} open={search ? true : undefined} className="min-w-0 flex-1">
          <summary className="cursor-pointer text-sm font-medium text-teal-600">Search and filters</summary>
          <ExpenseFilters filters={filters} onApply={setParams} onClear={() => setParams({})} />
        </details>
        <button type="button" className="text-sm font-medium text-teal-600" aria-expanded={showImport}
          onClick={() => setShowImport(!showImport)}>
          {showImport ? "Close CSV import" : "Import CSV"}
        </button>
      </div>
      {showImport && <ExpenseImport userId={userId} onImported={() => setRevision((value) => value + 1)} />}

      <FadeIn>
        <Card className="divide-y">
          {!active && <p role="status" className="py-4 text-sm">Loading expenses…</p>}
          {active?.error && <p role="alert" className="py-4 text-sm text-red-600">Couldn’t load expenses. Check the filters and try again.</p>}
          {!!search && active && !active.error && (
            <p className="pb-3 text-sm font-medium">{visible.length} matching expenses · {currency} {total.toLocaleString()}</p>
          )}
          {active && !active.error && visible.length === 0 && (
            <p className="py-4 text-slate-500 text-sm text-center">
              No expenses found.
            </p>
          )}

          {visible.slice(0, pageSize).map((e) => (
            <div
              key={e.id}
              className="flex justify-between items-center py-3 text-sm"
            >
              <div>
                <p className="font-medium">{e.category}</p>
                <p className="text-slate-500">{e.date}</p>
                {e.note && <p className="mt-1 break-words text-slate-600 dark:text-slate-400">{e.note}</p>}
              </div>

              <div className="text-right space-y-1">
                <p className="font-semibold">
                  {currency} {e.amount}
                </p>

                <div className="flex gap-3 justify-end text-xs">
                  <Link
                    to={`/edit/${e.id}`}
                    className="text-teal-600 hover:underline"
                  >
                    Edit
                  </Link>

                  <button
                    onClick={() => setConfirmTarget(e)}
                    className="text-red-600 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          ))}
          {visible.length > pageSize && <button type="button" className="w-full py-3 text-sm font-medium text-teal-600"
            onClick={() => setPageSize((value) => value + 50)}>Show more expenses</button>}
        </Card>
      </FadeIn>

      {/* ===== Delete Confirmation ===== */}
      <ConfirmModal
        open={!!confirmTarget}
        title="Delete expense?"
        description="This expense will be removed. You can undo this action within 5 seconds."
        onCancel={() => setConfirmTarget(null)}
        onConfirm={() => softDeleteExpense(confirmTarget)}
      />

      {/* ===== Undo Toast ===== */}
      {undoTarget && (
        <UndoToast
          message="Expense deleted"
          onUndo={undoDelete}
        />
      )}
    </div>
  );
}

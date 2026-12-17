"use client";

import React, { useEffect, useState } from "react";
import {
  Plus,
  Trash2,
  Wallet,
  Calendar,
  TrendingDown,
  Search,
  X,
  Loader2,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { useToast } from "@/components/ToastProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface ExpenseRow {
  id: number;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
  note: string | null;
  created_by_name: string | null;
}

const EXPENSE_CATEGORIES = [
  "Kitchen Supplies",
  "Meat & Poultry",
  "Vegetables & Groceries",
  "Gas & Fuel",
  "Electricity & Utilities",
  "Staff & Wages",
  "Maintenance",
  "Packaging",
  "Other",
];

export default function AdminExpensesPage() {
  const toast = useToast();
  const todayLocal = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const [type, setType] = useState<"daily" | "monthly">("daily");
  const [date, setDate] = useState(todayLocal);
  const [month, setMonth] = useState(todayLocal.slice(0, 7));
  const [q, setQ] = useState("");
  const [sym, setSym] = useState("Rs.");

  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [summary, setSummary] = useState({
    todayTotal: 0,
    monthTotal: 0,
    periodTotal: 0,
  });
  const [loading, setLoading] = useState(true);

  // Add modal
  const [addOpen, setAddOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Kitchen Supplies");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState(todayLocal);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);

  // Delete confirm
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("type", type);
      if (type === "daily") params.set("date", date);
      else params.set("month", month);
      if (q.trim()) params.set("q", q.trim());

      const [eRes, sRes] = await Promise.all([
        fetch(`/api/expenses?${params.toString()}`),
        fetch("/api/settings"),
      ]);
      const eData = await eRes.json();
      const sData = await sRes.json();
      setExpenses(eData.expenses || []);
      if (eData.summary) setSummary(eData.summary);
      if (sData.settings?.currency_symbol) setSym(sData.settings.currency_symbol);
    } catch {
      toast.error("Failed to load expenses");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, date, month]);

  async function handleAddExpense(e: React.FormEvent) {
    e.preventDefault();
    const numAmt = Number(amount);
    if (!title.trim() || !numAmt || numAmt <= 0) {
      toast.error("Enter a valid expense name and amount");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/expenses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          category: category.trim() || "General",
          amount: numAmt,
          expenseDate,
          note: note.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to log expense");
        return;
      }
      toast.success("Expense logged");
      setTitle("");
      setAmount("");
      setNote("");
      setAddOpen(false);
      await load();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/expenses/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        toast.error("Failed to delete expense");
        return;
      }
      toast.success("Expense deleted");
      setDeleteTarget(null);
      await load();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Expenses</h1>
          <p className="text-sm text-stone-500">
            Log day-to-day restaurant expenses and track daily &amp; monthly totals
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setExpenseDate(type === "daily" ? date : todayLocal);
            setAddOpen(true);
          }}
          className="flex items-center gap-2 rounded-xl bg-orange-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 shadow-sm"
        >
          <Plus className="h-4 w-4" />
          Log Expense
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-red-50 text-red-600">
            <TrendingDown className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              Today&apos;s Expenses
            </div>
            <div className="text-xl font-extrabold text-stone-900 mt-0.5">
              {formatMoney(summary.todayTotal, sym)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Calendar className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              This Month&apos;s Expenses
            </div>
            <div className="text-xl font-extrabold text-stone-900 mt-0.5">
              {formatMoney(summary.monthTotal, sym)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-stone-100 text-stone-700">
            <Wallet className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              Selected {type === "daily" ? "Day" : "Month"} Total
            </div>
            <div className="text-xl font-extrabold text-stone-900 mt-0.5">
              {formatMoney(summary.periodTotal, sym)}
            </div>
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 border border-stone-200 shadow-sm">
        <div className="inline-flex rounded-xl border border-stone-200 p-1 bg-stone-50">
          <button
            type="button"
            onClick={() => setType("daily")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              type === "daily" ? "bg-orange-600 text-white" : "text-stone-700"
            }`}
          >
            Daily
          </button>
          <button
            type="button"
            onClick={() => setType("monthly")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              type === "monthly" ? "bg-orange-600 text-white" : "text-stone-700"
            }`}
          >
            Monthly
          </button>
        </div>

        {type === "daily" ? (
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
          />
        ) : (
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
          />
        )}

        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && load()}
            placeholder="Search expense title or category..."
            className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <button
          type="button"
          onClick={load}
          className="rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
        >
          Search
        </button>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
          </div>
        ) : expenses.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">
            No expenses logged for this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-4 py-3">Expense</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Note</th>
                  <th className="px-4 py-3 text-right">Amount</th>
                  <th className="px-4 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {expenses.map((ex) => (
                  <tr key={ex.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                      {ex.expense_date}
                    </td>
                    <td className="px-4 py-3 font-semibold text-stone-900">
                      {ex.title}
                    </td>
                    <td className="px-4 py-3">
                      <span className="inline-block rounded-lg bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-700">
                        {ex.category}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-stone-500 text-xs">
                      {ex.note || "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-red-700 whitespace-nowrap">
                      {formatMoney(ex.amount, sym)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(ex)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Log Expense Modal */}
      {addOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">Log Expense</h3>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddExpense} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Expense Description *
                </label>
                <input
                  type="text"
                  required
                  autoFocus
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Chicken 10kg, Gas Cylinder, Electricity"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-1">
                    Amount ({sym}) *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    placeholder="0.00"
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm font-bold"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-stone-700 mb-1">
                    Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={expenseDate}
                    onChange={(e) => setExpenseDate(e.target.value)}
                    className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Category
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional details..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-orange-600 px-5 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
                >
                  {saving ? "Saving..." : "Save Expense"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title="Delete Expense?"
        message={`Remove "${deleteTarget?.title}" (${formatMoney(
          deleteTarget?.amount || 0,
          sym
        )}) from the expense log?`}
        confirmLabel="Delete"
        destructive
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

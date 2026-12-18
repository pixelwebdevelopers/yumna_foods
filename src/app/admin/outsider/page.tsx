"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bike,
  Percent,
  Banknote,
  Calendar,
  Printer,
  Settings,
  Trash2,
  Loader2,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { useToast } from "@/components/ToastProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface OutsiderOrder {
  id: number;
  order_number: string;
  cashier_name: string;
  customer_name: string | null;
  payment_type: string;
  total: number;
  outsider_commission_percent: number;
  outsider_commission_amount: number;
  status: "completed" | "cancelled";
  created_at: string;
}

export default function AdminOutsiderPage() {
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
  const [sym, setSym] = useState("Rs.");
  const [loading, setLoading] = useState(true);

  const [summary, setSummary] = useState({
    todaySales: 0,
    todayCommission: 0,
    todayOrders: 0,
    monthSales: 0,
    monthCommission: 0,
    monthOrders: 0,
    periodSales: 0,
    periodCommission: 0,
    periodOrders: 0,
    currentRatePercent: 20,
  });
  const [orders, setOrders] = useState<OutsiderOrder[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<OutsiderOrder | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const param = type === "daily" ? `date=${date}` : `month=${month}`;
      const [oRes, sRes] = await Promise.all([
        fetch(`/api/outsider?type=${type}&${param}`),
        fetch("/api/settings"),
      ]);
      const oData = await oRes.json();
      const sData = await sRes.json();
      if (oData.summary) setSummary(oData.summary);
      setOrders(oData.orders || []);
      if (sData.settings?.currency_symbol) setSym(sData.settings.currency_symbol);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [type, date, month]);

  async function handleDeleteOrder() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/orders/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to delete outsider order");
        return;
      }
      toast.success(`Order ${deleteTarget.order_number} deleted`);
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
          <h1 className="text-2xl font-bold text-stone-900">
            Outsider Orders &amp; Commission
          </h1>
          <p className="text-sm text-stone-500">
            Track outside delivery sales and calculate daily &amp; monthly commission
          </p>
        </div>
        <Link
          href="/admin/settings"
          className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
        >
          <Settings className="h-4 w-4" />
          Rate: {summary.currentRatePercent}% (Change)
        </Link>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-orange-50 text-orange-600">
            <Bike className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              Today&apos;s Outsider Sales ({summary.todayOrders})
            </div>
            <div className="text-xl font-extrabold text-stone-900 mt-0.5">
              {formatMoney(summary.todaySales, sym)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Banknote className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              Today&apos;s Commission Payable
            </div>
            <div className="text-xl font-extrabold text-emerald-700 mt-0.5">
              {formatMoney(summary.todayCommission, sym)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-indigo-50 text-indigo-600">
            <Calendar className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              This Month&apos;s Sales ({summary.monthOrders})
            </div>
            <div className="text-xl font-extrabold text-stone-900 mt-0.5">
              {formatMoney(summary.monthSales, sym)}
            </div>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <Percent className="h-6 w-6" />
          </div>
          <div>
            <div className="text-xs font-medium text-stone-500">
              This Month&apos;s Commission
            </div>
            <div className="text-xl font-extrabold text-amber-700 mt-0.5">
              {formatMoney(summary.monthCommission, sym)}
            </div>
          </div>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white p-4 border border-stone-200 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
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
        </div>

        <div className="text-sm text-stone-700">
          Selected Period:{" "}
          <strong className="text-stone-900">
            {formatMoney(summary.periodSales, sym)}
          </strong>{" "}
          sales → Commission:{" "}
          <strong className="text-emerald-700">
            {formatMoney(summary.periodCommission, sym)}
          </strong>
        </div>
      </div>

      {/* Orders Table */}
      <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
          </div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">
            No outsider orders recorded for this period.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3 text-right">Order Total</th>
                  <th className="px-4 py-3 text-right">Rate</th>
                  <th className="px-4 py-3 text-right">Commission</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Slip</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-bold text-stone-900">
                      {o.order_number}
                    </td>
                    <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                      {new Date(o.created_at).toLocaleString("en-PK", {
                        timeZone: "Asia/Karachi",
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold uppercase ${
                          o.payment_type === "cash"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {o.payment_type}
                      </span>
                      {o.customer_name && (
                        <span className="ml-1.5 text-xs text-stone-500">
                          ({o.customer_name})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-stone-900">
                      {formatMoney(o.total, sym)}
                    </td>
                    <td className="px-4 py-3 text-right text-stone-600">
                      {Number(o.outsider_commission_percent)}%
                    </td>
                    <td className="px-4 py-3 text-right font-bold text-emerald-700">
                      {o.status === "cancelled"
                        ? formatMoney(0, sym)
                        : formatMoney(o.outsider_commission_amount, sym)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold uppercase ${
                          o.status === "completed"
                            ? "bg-stone-100 text-stone-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <Link
                        href={`/receipt/${o.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Slip
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(o)}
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
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete Outsider Order ${deleteTarget?.order_number || ""}?`}
        message="This will permanently delete the outsider order, its items, and any associated credit ledger entries."
        confirmLabel="Delete Order"
        destructive
        loading={deleting}
        onConfirm={handleDeleteOrder}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

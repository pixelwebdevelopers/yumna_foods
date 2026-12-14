"use client";

import React, { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  Banknote,
  Printer,
  ChevronDown,
  ChevronUp,
  X,
  Loader2,
} from "lucide-react";
import { formatMoney } from "@/lib/money";
import { useToast } from "@/components/ToastProvider";

interface LedgerEntry {
  id: number;
  order_id: number | null;
  order_number: string | null;
  type: "credit_sale" | "payment" | "adjustment";
  amount: number;
  note: string | null;
  created_by_name: string | null;
  created_at: string;
  running_balance: number;
}

interface OrderItemSnap {
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export default function CustomerDetailPage() {
  const params = useParams<{ id: string }>();
  const toast = useToast();

  const [customer, setCustomer] = useState<{
    id: number;
    name: string;
    phone: string;
    notes: string | null;
  } | null>(null);
  const [balance, setBalance] = useState(0);
  const [ledger, setLedger] = useState<LedgerEntry[]>([]);
  const [orderItemsMap, setOrderItemsMap] = useState<
    Record<number, OrderItemSnap[]>
  >({});
  const [sym, setSym] = useState("Rs.");
  const [restaurantName, setRestaurantName] = useState("Yumna Foods");
  const [loading, setLoading] = useState(true);

  const [expandedOrderIds, setExpandedOrderIds] = useState<Set<number>>(new Set());

  // Receive Payment Modal
  const [payOpen, setPayOpen] = useState(false);
  const [payAmount, setPayAmount] = useState("");
  const [payNote, setPayNote] = useState("");
  const [payDate, setPayDate] = useState(() =>
    new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Karachi" }).format(
      new Date()
    )
  );
  const [submittingPay, setSubmittingPay] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const [cRes, sRes] = await Promise.all([
        fetch(`/api/customers/${params.id}`),
        fetch("/api/settings"),
      ]);
      const cData = await cRes.json();
      const sData = await sRes.json();
      if (cRes.ok) {
        setCustomer(cData.customer);
        setBalance(cData.balance || 0);
        setLedger(cData.ledger || []);
        setOrderItemsMap(cData.orderItemsMap || {});
      }
      if (sData.settings) {
        setSym(sData.settings.currency_symbol || "Rs.");
        setRestaurantName(sData.settings.restaurant_name || "Yumna Foods");
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  function toggleExpand(orderId: number) {
    setExpandedOrderIds((prev) => {
      const next = new Set(prev);
      if (next.has(orderId)) next.delete(orderId);
      else next.add(orderId);
      return next;
    });
  }

  async function handleReceivePayment(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(payAmount);
    if (!amt || amt <= 0) {
      toast.error("Enter a valid payment amount");
      return;
    }
    setSubmittingPay(true);
    try {
      const res = await fetch(`/api/customers/${params.id}/payment`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          amount: amt,
          note: payNote.trim() || null,
          date: payDate,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to record payment");
        return;
      }
      toast.success("Payment recorded");
      setPayOpen(false);
      setPayAmount("");
      setPayNote("");
      await load();
    } finally {
      setSubmittingPay(false);
    }
  }

  if (loading) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="p-8 text-center">
        <p className="text-stone-600 mb-4">Customer not found.</p>
        <Link href="/admin/customers" className="text-orange-600 font-semibold">
          Back to Customers
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            href="/admin/customers"
            className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-100"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-stone-900">{customer.name}</h1>
            <p className="text-sm text-stone-500">
              {customer.phone || "No phone"}
              {customer.notes ? ` • ${customer.notes}` : ""}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            <Printer className="h-4 w-4" />
            Print Statement
          </button>
          <button
            type="button"
            onClick={() => {
              setPayAmount(balance > 0 ? String(balance) : "");
              setPayOpen(true);
            }}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 shadow-sm"
          >
            <Banknote className="h-4 w-4" />
            Receive Payment
          </button>
        </div>
      </div>

      {/* Print Statement Header */}
      <div className="hidden print:block border-b-2 border-black pb-3 mb-4">
        <h2 className="text-xl font-bold">{restaurantName} — Statement of Account</h2>
        <div className="text-sm mt-1">
          Customer: <strong>{customer.name}</strong> ({customer.phone || "N/A"})
        </div>
        <div className="text-sm">
          Generated:{" "}
          {new Date().toLocaleString("en-PK", { timeZone: "Asia/Karachi" })}
        </div>
      </div>

      {/* Balance Banner */}
      <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold uppercase text-stone-500">
            Current Outstanding Balance
          </div>
          <div className="text-3xl font-extrabold text-orange-600 mt-1">
            {formatMoney(balance, sym)}
          </div>
        </div>
        <div className="text-right text-xs text-stone-500">
          Total Entries: {ledger.length}
        </div>
      </div>

      {/* Ledger Table */}
      <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
              <tr>
                <th className="px-4 py-3">Date</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3">Reference / Note</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-4 py-3 text-right">Running Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {ledger.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-stone-400">
                    No transactions recorded yet.
                  </td>
                </tr>
              ) : (
                ledger.map((entry) => {
                  const hasItems =
                    entry.order_id && orderItemsMap[entry.order_id]?.length;
                  const expanded =
                    entry.order_id && expandedOrderIds.has(entry.order_id);

                  return (
                    <React.Fragment key={entry.id}>
                      <tr className="hover:bg-stone-50/70">
                        <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                          {new Date(entry.created_at).toLocaleString("en-PK", {
                            timeZone: "Asia/Karachi",
                            dateStyle: "short",
                            timeStyle: "short",
                          })}
                        </td>
                        <td className="px-4 py-3">
                          <span
                            className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold uppercase ${
                              entry.type === "credit_sale"
                                ? "bg-orange-100 text-orange-800"
                                : entry.type === "payment"
                                ? "bg-emerald-100 text-emerald-800"
                                : "bg-stone-200 text-stone-700"
                            }`}
                          >
                            {entry.type.replace("_", " ")}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-stone-800">
                          <div className="flex items-center gap-2">
                            <span>{entry.note || "—"}</span>
                            {hasItems ? (
                              <button
                                type="button"
                                onClick={() => toggleExpand(entry.order_id!)}
                                className="no-print inline-flex items-center gap-0.5 text-xs font-semibold text-orange-600 hover:underline"
                              >
                                {expanded ? (
                                  <>
                                    Hide Items <ChevronUp className="h-3.5 w-3.5" />
                                  </>
                                ) : (
                                  <>
                                    Items <ChevronDown className="h-3.5 w-3.5" />
                                  </>
                                )}
                              </button>
                            ) : null}
                          </div>
                        </td>
                        <td
                          className={`px-4 py-3 text-right font-bold ${
                            entry.type === "payment"
                              ? "text-emerald-700"
                              : "text-stone-900"
                          }`}
                        >
                          {entry.type === "payment" ? "-" : "+"}
                          {formatMoney(Math.abs(entry.amount), sym)}
                        </td>
                        <td className="px-4 py-3 text-right font-extrabold text-stone-900">
                          {formatMoney(entry.running_balance, sym)}
                        </td>
                      </tr>
                      {expanded && entry.order_id && (
                        <tr className="bg-stone-50">
                          <td colSpan={5} className="px-6 py-3">
                            <div className="text-xs font-semibold text-stone-600 mb-1.5">
                              Order {entry.order_number} Items:
                            </div>
                            <div className="space-y-1 text-xs text-stone-700">
                              {orderItemsMap[entry.order_id].map((it, idx) => (
                                <div key={idx} className="flex justify-between max-w-md">
                                  <span>
                                    {it.quantity} × {it.product_name}
                                  </span>
                                  <span className="font-semibold">
                                    {formatMoney(it.line_total, sym)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Receive Payment Modal */}
      {payOpen && (
        <div className="no-print fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-stone-900">
                Receive Payment
              </h3>
              <button
                type="button"
                onClick={() => setPayOpen(false)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleReceivePayment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Amount ({sym}) *
                </label>
                <input
                  type="number"
                  required
                  min="0.01"
                  step="0.01"
                  autoFocus
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-lg font-bold"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Date
                </label>
                <input
                  type="date"
                  value={payDate}
                  onChange={(e) => setPayDate(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Note (optional)
                </label>
                <input
                  type="text"
                  value={payNote}
                  onChange={(e) => setPayNote(e.target.value)}
                  placeholder="e.g., Cash received at counter"
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setPayOpen(false)}
                  className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingPay}
                  className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  {submittingPay ? "Saving..." : "Record Payment"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

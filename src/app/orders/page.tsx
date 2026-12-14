"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Printer, Loader2, Search } from "lucide-react";
import { formatMoney } from "@/lib/money";

interface OrderRow {
  id: number;
  order_number: string;
  customer_name: string | null;
  order_type: string;
  table_no: string | null;
  total: number;
  payment_type: string;
  status: string;
  created_at: string;
}

export default function CashierOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [sym, setSym] = useState("Rs.");
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 25;

  async function load(targetPage = 1) {
    setLoading(true);
    try {
      const [oRes, sRes] = await Promise.all([
        fetch(`/api/orders?page=${targetPage}&pageSize=${pageSize}`),
        fetch("/api/settings"),
      ]);
      const oData = await oRes.json();
      const sData = await sRes.json();
      setOrders(oData.orders || []);
      if (oData.pagination) {
        setPage(oData.pagination.page);
        setTotal(oData.pagination.total);
        setTotalPages(oData.pagination.totalPages);
      }
      if (sData.settings?.currency_symbol) {
        setSym(sData.settings.currency_symbol);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(1);
  }, []);

  const filtered = orders.filter(
    (o) =>
      !q.trim() ||
      o.order_number.toLowerCase().includes(q.trim().toLowerCase()) ||
      (o.customer_name || "").toLowerCase().includes(q.trim().toLowerCase())
  );

  return (
    <div className="min-h-screen bg-stone-50 p-4 sm:p-6">
      <div className="max-w-5xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/pos"
              className="rounded-xl border border-stone-200 bg-white p-2.5 text-stone-700 hover:bg-stone-100"
            >
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <h1 className="text-xl font-bold text-stone-900">Today&apos;s Orders</h1>
              <p className="text-xs text-stone-500">
                Recent orders &amp; receipt reprints
              </p>
            </div>
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
            <input
              type="text"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search order #..."
              className="w-full rounded-xl border border-stone-300 bg-white pl-9 pr-3 py-2 text-sm focus:border-orange-500 focus:outline-none"
            />
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
          {loading ? (
            <div className="p-12 flex justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="p-12 text-center text-sm text-stone-500">
              No orders found for today.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                  <tr>
                    <th className="px-4 py-3">Order #</th>
                    <th className="px-4 py-3">Time</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Payment</th>
                    <th className="px-4 py-3">Total</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {filtered.map((o) => (
                    <tr key={o.id} className="hover:bg-stone-50/70">
                      <td className="px-4 py-3 font-bold text-stone-900">
                        {o.order_number}
                      </td>
                      <td className="px-4 py-3 text-stone-600">
                        {new Date(o.created_at).toLocaleTimeString("en-PK", {
                          timeZone: "Asia/Karachi",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </td>
                      <td className="px-4 py-3 text-stone-700">
                        {o.order_type === "dine_in"
                          ? `Dine-In${o.table_no ? ` (${o.table_no})` : ""}`
                          : "Takeaway"}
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
                      <td className="px-4 py-3 font-semibold text-stone-900">
                        {formatMoney(o.total, sym)}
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
                      <td className="px-4 py-3 text-right">
                        <Link
                          href={`/receipt/${o.id}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Reprint
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && total > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
              <div>
                Showing{" "}
                <strong className="text-stone-900">
                  {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}
                </strong>{" "}
                of <strong className="text-stone-900">{total}</strong> orders
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => load(page - 1)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="font-medium text-stone-700">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => load(page + 1)}
                  className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

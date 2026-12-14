"use client";

import React, { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { formatMoney } from "@/lib/money";

interface ReportData {
  summary: {
    period: string;
    type: "daily" | "monthly";
    orderCount: number;
    totalSales: number;
    cashTotal: number;
    creditTotal: number;
    totalDiscounts: number;
    avgOrderValue: number;
  };
  productBreakdown: Array<{
    product_name: string;
    total_quantity: number;
    total_revenue: number;
  }>;
  cashierBreakdown: Array<{
    cashier_name: string;
    order_count: number;
    total_sales: number;
    cash_total: number;
    credit_total: number;
  }>;
}

export default function AdminReportsPage() {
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
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const param = type === "daily" ? `date=${date}` : `month=${month}`;
        const [rRes, sRes] = await Promise.all([
          fetch(`/api/reports?type=${type}&${param}`),
          fetch("/api/settings"),
        ]);
        const rData = await rRes.json();
        const sData = await sRes.json();
        if (!active) return;
        setReport(rData);
        if (sData.settings?.currency_symbol) setSym(sData.settings.currency_symbol);
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [type, date, month]);

  const csvUrl = `/api/reports?type=${type}&${
    type === "daily" ? `date=${date}` : `month=${month}`
  }&format=csv`;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Sales Reports</h1>
          <p className="text-sm text-stone-500">
            Daily &amp; monthly summaries, product &amp; cashier breakdowns
          </p>
        </div>
        <a
          href={csvUrl}
          className="flex items-center gap-2 rounded-xl bg-stone-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-stone-800"
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-white p-4 border border-stone-200 shadow-sm">
        <div className="inline-flex rounded-xl border border-stone-200 p-1 bg-stone-50">
          <button
            type="button"
            onClick={() => setType("daily")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              type === "daily" ? "bg-orange-600 text-white" : "text-stone-700"
            }`}
          >
            Daily Report
          </button>
          <button
            type="button"
            onClick={() => setType("monthly")}
            className={`rounded-lg px-4 py-1.5 text-xs font-semibold ${
              type === "monthly" ? "bg-orange-600 text-white" : "text-stone-700"
            }`}
          >
            Monthly Report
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

      {loading || !report ? (
        <div className="py-20 flex justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: "Total Sales", value: formatMoney(report.summary.totalSales, sym) },
              { label: "Orders", value: String(report.summary.orderCount) },
              { label: "Cash Sales", value: formatMoney(report.summary.cashTotal, sym) },
              { label: "Credit Sales", value: formatMoney(report.summary.creditTotal, sym) },
              { label: "Discounts", value: formatMoney(report.summary.totalDiscounts, sym) },
              { label: "Avg Order", value: formatMoney(report.summary.avgOrderValue, sym) },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-2xl bg-white p-4 border border-stone-200 shadow-sm"
              >
                <div className="text-xs font-medium text-stone-500">{item.label}</div>
                <div className="text-lg font-extrabold text-stone-900 mt-1">
                  {item.value}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Per Product */}
            <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 font-bold text-stone-900">
                Product Breakdown
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-2.5">Product</th>
                      <th className="px-4 py-2.5 text-right">Qty</th>
                      <th className="px-4 py-2.5 text-right">Revenue</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.productBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={3} className="px-4 py-8 text-center text-stone-400">
                          No sales in this period
                        </td>
                      </tr>
                    ) : (
                      report.productBreakdown.map((p) => (
                        <tr key={p.product_name}>
                          <td className="px-4 py-2.5 font-medium text-stone-900">
                            {p.product_name}
                          </td>
                          <td className="px-4 py-2.5 text-right text-stone-700">
                            {p.total_quantity}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-stone-900">
                            {formatMoney(p.total_revenue, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Per Cashier */}
            <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
              <div className="px-4 py-3 border-b border-stone-200 font-bold text-stone-900">
                Cashier Breakdown
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="bg-stone-50 text-xs uppercase text-stone-500 border-b border-stone-200">
                    <tr>
                      <th className="px-4 py-2.5">Cashier</th>
                      <th className="px-4 py-2.5 text-right">Orders</th>
                      <th className="px-4 py-2.5 text-right">Cash</th>
                      <th className="px-4 py-2.5 text-right">Credit</th>
                      <th className="px-4 py-2.5 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {report.cashierBreakdown.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="px-4 py-8 text-center text-stone-400">
                          No sales in this period
                        </td>
                      </tr>
                    ) : (
                      report.cashierBreakdown.map((c) => (
                        <tr key={c.cashier_name}>
                          <td className="px-4 py-2.5 font-medium text-stone-900">
                            {c.cashier_name}
                          </td>
                          <td className="px-4 py-2.5 text-right text-stone-700">
                            {c.order_count}
                          </td>
                          <td className="px-4 py-2.5 text-right text-emerald-700">
                            {formatMoney(c.cash_total, sym)}
                          </td>
                          <td className="px-4 py-2.5 text-right text-orange-700">
                            {formatMoney(c.credit_total, sym)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-bold text-stone-900">
                            {formatMoney(c.total_sales, sym)}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

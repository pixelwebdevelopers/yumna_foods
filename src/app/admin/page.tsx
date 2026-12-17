"use client";

import React, { useEffect, useState } from "react";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  Legend,
} from "recharts";
import {
  TrendingUp,
  ShoppingBag,
  Banknote,
  CreditCard,
  Calendar,
  AlertCircle,
  Wallet,
  Loader2,
} from "lucide-react";
import { formatMoney } from "@/lib/money";

interface DashboardData {
  cards: {
    todaySales: number;
    todayOrders: number;
    cashCollectedToday: number;
    creditGivenToday: number;
    monthSales: number;
    totalOutstandingCredit: number;
    todayExpenses?: number;
    monthExpenses?: number;
  };
  charts: {
    dailySeries: Array<{
      date: string;
      label: string;
      sales: number;
      cash: number;
      credit: number;
      orders: number;
    }>;
    topProducts: Array<{
      name: string;
      quantity: number;
      revenue: number;
    }>;
    paymentSplit: Array<{ name: string; value: number }>;
  };
}

const PIE_COLORS = ["#059669", "#ea580c"];

export default function AdminDashboardPage() {
  const [days, setDays] = useState<7 | 30>(7);
  const [data, setData] = useState<DashboardData | null>(null);
  const [sym, setSym] = useState("Rs.");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      setLoading(true);
      try {
        const [dRes, sRes] = await Promise.all([
          fetch(`/api/dashboard?days=${days}`),
          fetch("/api/settings"),
        ]);
        const dJson = await dRes.json();
        const sJson = await sRes.json();
        if (!active) return;
        setData(dJson);
        if (sJson.settings?.currency_symbol) {
          setSym(sJson.settings.currency_symbol);
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [days]);

  if (loading || !data) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    );
  }

  const cards = [
    {
      label: "Today's Sales",
      value: formatMoney(data.cards.todaySales, sym),
      icon: TrendingUp,
      color: "bg-orange-50 text-orange-600",
    },
    {
      label: "Today's Orders",
      value: String(data.cards.todayOrders),
      icon: ShoppingBag,
      color: "bg-blue-50 text-blue-600",
    },
    {
      label: "Cash Collected Today",
      value: formatMoney(data.cards.cashCollectedToday, sym),
      icon: Banknote,
      color: "bg-emerald-50 text-emerald-600",
    },
    {
      label: "Credit Given Today",
      value: formatMoney(data.cards.creditGivenToday, sym),
      icon: CreditCard,
      color: "bg-amber-50 text-amber-600",
    },
    {
      label: "This Month's Sales",
      value: formatMoney(data.cards.monthSales, sym),
      icon: Calendar,
      color: "bg-indigo-50 text-indigo-600",
    },
    {
      label: "Outstanding Credit",
      value: formatMoney(data.cards.totalOutstandingCredit, sym),
      icon: AlertCircle,
      color: "bg-red-50 text-red-600",
    },
    {
      label: "Today's Expenses",
      value: formatMoney(data.cards.todayExpenses || 0, sym),
      icon: Wallet,
      color: "bg-rose-50 text-rose-600",
    },
    {
      label: "This Month's Expenses",
      value: formatMoney(data.cards.monthExpenses || 0, sym),
      icon: Wallet,
      color: "bg-stone-100 text-stone-700",
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">Dashboard</h1>
          <p className="text-sm text-stone-500">
            Sales overview &amp; performance metrics
          </p>
        </div>

        <div className="inline-flex rounded-xl border border-stone-200 bg-white p-1">
          <button
            type="button"
            onClick={() => setDays(7)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              days === 7
                ? "bg-orange-600 text-white"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            Last 7 Days
          </button>
          <button
            type="button"
            onClick={() => setDays(30)}
            className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
              days === 30
                ? "bg-orange-600 text-white"
                : "text-stone-600 hover:bg-stone-50"
            }`}
          >
            Last 30 Days
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {cards.map((c) => {
          const Icon = c.icon;
          return (
            <div
              key={c.label}
              className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm flex items-center gap-4"
            >
              <div
                className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl ${c.color}`}
              >
                <Icon className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs font-medium text-stone-500">{c.label}</div>
                <div className="text-xl font-extrabold text-stone-900 mt-0.5">
                  {c.value}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
          <h2 className="text-base font-bold text-stone-900 mb-4">
            Sales Trend (Last {days} Days)
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.charts.dailySeries}>
                <defs>
                  <linearGradient id="salesGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ea580c" stopOpacity={0.25} />
                    <stop offset="95%" stopColor="#ea580c" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis dataKey="label" tick={{ fontSize: 12 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip
                  formatter={(val: number) => formatMoney(val, sym)}
                />
                <Area
                  type="monotone"
                  dataKey="sales"
                  name="Total Sales"
                  stroke="#ea580c"
                  strokeWidth={2.5}
                  fill="url(#salesGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
          <h2 className="text-base font-bold text-stone-900 mb-4">
            Cash vs Credit ({days}d)
          </h2>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={data.charts.paymentSplit}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={55}
                  outerRadius={85}
                  paddingAngle={4}
                >
                  {data.charts.paymentSplit.map((_, idx) => (
                    <Cell
                      key={idx}
                      fill={PIE_COLORS[idx % PIE_COLORS.length]}
                    />
                  ))}
                </Pie>
                <Tooltip formatter={(val: number) => formatMoney(val, sym)} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Top Products */}
      <div className="rounded-2xl bg-white p-5 border border-stone-200 shadow-sm">
        <h2 className="text-base font-bold text-stone-900 mb-4">
          Top-Selling Products (Last {days} Days)
        </h2>
        {data.charts.topProducts.length === 0 ? (
          <p className="text-sm text-stone-500 py-8 text-center">
            No completed orders in this period yet.
          </p>
        ) : (
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.charts.topProducts} layout="vertical" margin={{ left: 30 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e7e5e4" />
                <XAxis type="number" tick={{ fontSize: 12 }} />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={150}
                  tick={{ fontSize: 12 }}
                />
                <Tooltip formatter={(val: number) => formatMoney(val, sym)} />
                <Bar dataKey="revenue" name="Revenue" fill="#ea580c" radius={[0, 6, 6, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>
    </div>
  );
}

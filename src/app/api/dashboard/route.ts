import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import {
  getCurrentMonthStr,
  getDayRangeUtc,
  getMonthRangeUtc,
  getTodayDateStr,
} from "@/lib/timezone";
import { getEnv } from "@/lib/env";

export async function GET(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const daysParam = request.nextUrl.searchParams.get("days");
    const days = daysParam === "30" ? 30 : 7;
    const tz = getEnv().APP_TIMEZONE;

    const todayStr = getTodayDateStr(tz);
    const monthStr = getCurrentMonthStr(tz);
    const [todayStart, todayEnd] = getDayRangeUtc(todayStr, tz);
    const [monthStart, monthEnd] = getMonthRangeUtc(monthStr, tz);

    // 1. Today's summary
    const [todayRow] = await query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS order_count,
         COALESCE(SUM(total), 0) AS total_sales,
         COALESCE(SUM(CASE WHEN payment_type = 'cash' THEN total ELSE amount_paid END), 0) AS cash_collected,
         COALESCE(SUM(CASE WHEN payment_type = 'credit' THEN (total - amount_paid) ELSE 0 END), 0) AS credit_given
       FROM orders
       WHERE status = 'completed' AND created_at >= ? AND created_at < ?`,
      [todayStart, todayEnd]
    );

    // 2. This month's sales
    const [monthRow] = await query<RowDataPacket[]>(
      `SELECT COALESCE(SUM(total), 0) AS month_sales
       FROM orders
       WHERE status = 'completed' AND created_at >= ? AND created_at < ?`,
      [monthStart, monthEnd]
    );

    // 3. Total outstanding credit across all customers
    const [creditRow] = await query<RowDataPacket[]>(
      `SELECT
         COALESCE(SUM(CASE WHEN type = 'credit_sale' THEN amount ELSE 0 END), 0)
         - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0)
         + COALESCE(SUM(CASE WHEN type = 'adjustment' THEN amount ELSE 0 END), 0) AS total_outstanding
       FROM customer_ledger`
    );

    // 3b. Today's & This Month's Expenses
    const [todayExpRow] = await query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date = ?",
      [todayStr]
    );
    const [my, mm] = monthStr.split("-").map(Number);
    const expMonthStart = `${my}-${String(mm).padStart(2, "0")}-01`;
    const expMonthEnd =
      mm === 12 ? `${my + 1}-01-01` : `${my}-${String(mm + 1).padStart(2, "0")}-01`;
    const [monthExpRow] = await query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date >= ? AND expense_date < ?",
      [expMonthStart, expMonthEnd]
    );

    // 4. Daily sales chart for last N days
    const [ty, tm, td] = todayStr.split("-").map(Number);
    const dateLabels: string[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const d = new Date(Date.UTC(ty, tm - 1, td - i));
      dateLabels.push(d.toISOString().slice(0, 10));
    }
    const [rangeStart] = getDayRangeUtc(dateLabels[0], tz);
    const [, rangeEnd] = getDayRangeUtc(dateLabels[dateLabels.length - 1], tz);

    const recentOrders = await query<RowDataPacket[]>(
      `SELECT total, payment_type, created_at
       FROM orders
       WHERE status = 'completed' AND created_at >= ? AND created_at < ?`,
      [rangeStart, rangeEnd]
    );

    const dayBuckets = new Map<
      string,
      { date: string; sales: number; cash: number; credit: number; orders: number }
    >();
    for (const lbl of dateLabels) {
      dayBuckets.set(lbl, { date: lbl, sales: 0, cash: 0, credit: 0, orders: 0 });
    }

    const fmt = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });

    let splitCash = 0;
    let splitCredit = 0;

    for (const o of recentOrders) {
      const localDate = fmt.format(new Date(o.created_at));
      const bucket = dayBuckets.get(localDate);
      const total = Number(o.total || 0);
      if (bucket) {
        bucket.sales += total;
        bucket.orders += 1;
        if (o.payment_type === "cash") bucket.cash += total;
        else bucket.credit += total;
      }
      if (o.payment_type === "cash") splitCash += total;
      else splitCredit += total;
    }

    const dailySeries = Array.from(dayBuckets.values()).map((b) => ({
      ...b,
      label: b.date.slice(5),
      sales: Math.round(b.sales * 100) / 100,
      cash: Math.round(b.cash * 100) / 100,
      credit: Math.round(b.credit * 100) / 100,
    }));

    // 5. Top-selling products in last N days
    const topProducts = await query<RowDataPacket[]>(
      `SELECT oi.product_name AS name,
              SUM(oi.quantity) AS quantity,
              SUM(oi.line_total) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status = 'completed' AND o.created_at >= ? AND o.created_at < ?
       GROUP BY oi.product_name
       ORDER BY revenue DESC
       LIMIT 8`,
      [rangeStart, rangeEnd]
    );

    return NextResponse.json({
      cards: {
        todaySales: Number(todayRow?.total_sales || 0),
        todayOrders: Number(todayRow?.order_count || 0),
        cashCollectedToday: Number(todayRow?.cash_collected || 0),
        creditGivenToday: Number(todayRow?.credit_given || 0),
        monthSales: Number(monthRow?.month_sales || 0),
        totalOutstandingCredit: Math.max(0, Number(creditRow?.total_outstanding || 0)),
        todayExpenses: Number(todayExpRow?.total || 0),
        monthExpenses: Number(monthExpRow?.total || 0),
      },
      charts: {
        dailySeries,
        topProducts: topProducts.map((p) => ({
          name: String(p.name),
          quantity: Number(p.quantity || 0),
          revenue: Number(p.revenue || 0),
        })),
        paymentSplit: [
          { name: "Cash", value: Math.round(splitCash * 100) / 100 },
          { name: "Credit", value: Math.round(splitCredit * 100) / 100 },
        ],
      },
    });
  } catch (err) {
    console.error("Dashboard error:", err);
    return NextResponse.json({ error: "Failed to load dashboard" }, { status: 500 });
  }
}

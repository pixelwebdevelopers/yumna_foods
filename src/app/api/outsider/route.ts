import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import { getSettings } from "@/lib/settings";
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
    const { searchParams } = request.nextUrl;
    const type = searchParams.get("type") === "monthly" ? "monthly" : "daily";
    const tz = getEnv().APP_TIMEZONE;
    const todayStr = getTodayDateStr(tz);
    const currentMonthStr = getCurrentMonthStr(tz);

    let periodStart = "";
    let periodEnd = "";
    if (type === "daily") {
      const dateStr = searchParams.get("date") || todayStr;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
      }
      [periodStart, periodEnd] = getDayRangeUtc(dateStr, tz);
    } else {
      const monthStr = searchParams.get("month") || currentMonthStr;
      if (!/^\d{4}-\d{2}$/.test(monthStr)) {
        return NextResponse.json({ error: "Invalid month format" }, { status: 400 });
      }
      [periodStart, periodEnd] = getMonthRangeUtc(monthStr, tz);
    }

    const [todayStart, todayEnd] = getDayRangeUtc(todayStr, tz);
    const [monthStart, monthEnd] = getMonthRangeUtc(currentMonthStr, tz);

    const [settings, todayRows, monthRows, orders] = await Promise.all([
      getSettings(),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt,
                COALESCE(SUM(total), 0) AS sales,
                COALESCE(SUM(outsider_commission_amount), 0) AS commission
         FROM orders
         WHERE is_outsider = 1 AND status = 'completed' AND created_at >= ? AND created_at < ?`,
        [todayStart, todayEnd]
      ),
      query<RowDataPacket[]>(
        `SELECT COUNT(*) AS cnt,
                COALESCE(SUM(total), 0) AS sales,
                COALESCE(SUM(outsider_commission_amount), 0) AS commission
         FROM orders
         WHERE is_outsider = 1 AND status = 'completed' AND created_at >= ? AND created_at < ?`,
        [monthStart, monthEnd]
      ),
      query<RowDataPacket[]>(
        `SELECT o.id, o.order_number, u.full_name AS cashier_name,
                COALESCE(
                  c.name,
                  (SELECT GROUP_CONCAT(c2.name SEPARATOR ', ')
                   FROM order_credit_splits s2
                   JOIN customers c2 ON c2.id = s2.customer_id
                   WHERE s2.order_id = o.id)
                ) AS customer_name,
                o.payment_type, o.total, o.outsider_commission_percent,
                o.outsider_commission_amount, o.status, o.created_at
         FROM orders o
         JOIN users u ON u.id = o.user_id
         LEFT JOIN customers c ON c.id = o.customer_id
         WHERE o.is_outsider = 1 AND o.created_at >= ? AND o.created_at < ?
         ORDER BY o.created_at DESC, o.id DESC`,
        [periodStart, periodEnd]
      ),
    ]);

    const completedPeriod = orders.filter((o) => o.status === "completed");
    const periodSales = completedPeriod.reduce((s, o) => s + Number(o.total || 0), 0);
    const periodCommission = completedPeriod.reduce(
      (s, o) => s + Number(o.outsider_commission_amount || 0),
      0
    );

    return NextResponse.json({
      summary: {
        todaySales: Number(todayRows[0]?.sales || 0),
        todayCommission: Number(todayRows[0]?.commission || 0),
        todayOrders: Number(todayRows[0]?.cnt || 0),
        monthSales: Number(monthRows[0]?.sales || 0),
        monthCommission: Number(monthRows[0]?.commission || 0),
        monthOrders: Number(monthRows[0]?.cnt || 0),
        periodSales: Math.round(periodSales * 100) / 100,
        periodCommission: Math.round(periodCommission * 100) / 100,
        periodOrders: completedPeriod.length,
        currentRatePercent: settings.outsider_commission_percent,
      },
      orders,
    });
  } catch (err) {
    console.error("Outsider report error:", err);
    return NextResponse.json(
      { error: "Failed to load outsider orders" },
      { status: 500 }
    );
  }
}

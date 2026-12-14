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

function csvEscape(val: string | number): string {
  const str = String(val ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export async function GET(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = request.nextUrl;
    const type = searchParams.get("type") === "monthly" ? "monthly" : "daily";
    const format = searchParams.get("format");
    const tz = getEnv().APP_TIMEZONE;

    let periodLabel = "";
    let startUtc = "";
    let endUtc = "";

    if (type === "daily") {
      const dateStr = searchParams.get("date") || getTodayDateStr(tz);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return NextResponse.json({ error: "Invalid date format (YYYY-MM-DD)" }, { status: 400 });
      }
      periodLabel = dateStr;
      [startUtc, endUtc] = getDayRangeUtc(dateStr, tz);
    } else {
      const monthStr = searchParams.get("month") || getCurrentMonthStr(tz);
      if (!/^\d{4}-\d{2}$/.test(monthStr)) {
        return NextResponse.json({ error: "Invalid month format (YYYY-MM)" }, { status: 400 });
      }
      periodLabel = monthStr;
      [startUtc, endUtc] = getMonthRangeUtc(monthStr, tz);
    }

    const [summaryRow] = await query<RowDataPacket[]>(
      `SELECT
         COUNT(*) AS order_count,
         COALESCE(SUM(total), 0) AS total_sales,
         COALESCE(SUM(CASE WHEN payment_type = 'cash' THEN total ELSE 0 END), 0) AS cash_total,
         COALESCE(SUM(CASE WHEN payment_type = 'credit' THEN total ELSE 0 END), 0) AS credit_total,
         COALESCE(SUM(discount), 0) AS total_discounts,
         COALESCE(AVG(total), 0) AS avg_order_value
       FROM orders
       WHERE status = 'completed' AND created_at >= ? AND created_at < ?`,
      [startUtc, endUtc]
    );

    const productBreakdown = await query<RowDataPacket[]>(
      `SELECT oi.product_name,
              SUM(oi.quantity) AS total_quantity,
              SUM(oi.line_total) AS total_revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.status = 'completed' AND o.created_at >= ? AND o.created_at < ?
       GROUP BY oi.product_name
       ORDER BY total_revenue DESC, oi.product_name ASC`,
      [startUtc, endUtc]
    );

    const cashierBreakdown = await query<RowDataPacket[]>(
      `SELECT u.full_name AS cashier_name,
              COUNT(*) AS order_count,
              COALESCE(SUM(o.total), 0) AS total_sales,
              COALESCE(SUM(CASE WHEN o.payment_type = 'cash' THEN o.total ELSE 0 END), 0) AS cash_total,
              COALESCE(SUM(CASE WHEN o.payment_type = 'credit' THEN o.total ELSE 0 END), 0) AS credit_total
       FROM orders o
       JOIN users u ON u.id = o.user_id
       WHERE o.status = 'completed' AND o.created_at >= ? AND o.created_at < ?
       GROUP BY o.user_id, u.full_name
       ORDER BY total_sales DESC`,
      [startUtc, endUtc]
    );

    const summary = {
      period: periodLabel,
      type,
      orderCount: Number(summaryRow?.order_count || 0),
      totalSales: Number(summaryRow?.total_sales || 0),
      cashTotal: Number(summaryRow?.cash_total || 0),
      creditTotal: Number(summaryRow?.credit_total || 0),
      totalDiscounts: Number(summaryRow?.total_discounts || 0),
      avgOrderValue: Number(summaryRow?.avg_order_value || 0),
    };

    if (format === "csv") {
      const lines: string[] = [];
      lines.push(`Yumna Foods Sales Report (${type.toUpperCase()} - ${periodLabel})`);
      lines.push("");
      lines.push("Metric,Value");
      lines.push(`Total Orders,${summary.orderCount}`);
      lines.push(`Total Sales,${summary.totalSales.toFixed(2)}`);
      lines.push(`Cash Sales,${summary.cashTotal.toFixed(2)}`);
      lines.push(`Credit Sales,${summary.creditTotal.toFixed(2)}`);
      lines.push(`Total Discounts,${summary.totalDiscounts.toFixed(2)}`);
      lines.push(`Average Order Value,${summary.avgOrderValue.toFixed(2)}`);
      lines.push("");
      lines.push("Product Breakdown");
      lines.push("Product,Quantity Sold,Revenue");
      for (const p of productBreakdown) {
        lines.push(
          `${csvEscape(p.product_name)},${Number(p.total_quantity)},${Number(p.total_revenue).toFixed(2)}`
        );
      }
      lines.push("");
      lines.push("Cashier Breakdown");
      lines.push("Cashier,Orders,Total Sales,Cash,Credit");
      for (const c of cashierBreakdown) {
        lines.push(
          `${csvEscape(c.cashier_name)},${Number(c.order_count)},${Number(c.total_sales).toFixed(2)},${Number(c.cash_total).toFixed(2)},${Number(c.credit_total).toFixed(2)}`
        );
      }

      return new NextResponse(lines.join("\r\n"), {
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="yumna-foods-${type}-report-${periodLabel}.csv"`,
        },
      });
    }

    return NextResponse.json({
      summary,
      productBreakdown,
      cashierBreakdown,
    });
  } catch (err) {
    console.error("Reports error:", err);
    return NextResponse.json({ error: "Failed to generate report" }, { status: 500 });
  }
}

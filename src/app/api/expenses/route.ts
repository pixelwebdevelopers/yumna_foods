import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import { getCurrentMonthStr, getTodayDateStr } from "@/lib/timezone";
import { getEnv } from "@/lib/env";
import { toCents, toDecimalString } from "@/lib/money";

const createExpenseSchema = z.object({
  title: z.string().trim().min(1, "Expense title is required").max(150),
  category: z.string().trim().min(1).max(80).default("General"),
  amount: z.number().positive("Amount must be greater than 0").max(10000000),
  expenseDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date (YYYY-MM-DD)"),
  note: z.string().trim().max(255).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = request.nextUrl;
    const type = searchParams.get("type") === "monthly" ? "monthly" : "daily";
    const tz = getEnv().APP_TIMEZONE;
    const todayStr = getTodayDateStr(tz);
    const currentMonthStr = getCurrentMonthStr(tz);

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (type === "daily") {
      const dateStr = searchParams.get("date") || todayStr;
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) {
        return NextResponse.json({ error: "Invalid date format" }, { status: 400 });
      }
      conditions.push("e.expense_date = ?");
      params.push(dateStr);
    } else {
      const monthStr = searchParams.get("month") || currentMonthStr;
      if (!/^\d{4}-\d{2}$/.test(monthStr)) {
        return NextResponse.json({ error: "Invalid month format" }, { status: 400 });
      }
      const [y, m] = monthStr.split("-").map(Number);
      const startDate = `${y}-${String(m).padStart(2, "0")}-01`;
      const nextMonth =
        m === 12 ? `${y + 1}-01-01` : `${y}-${String(m + 1).padStart(2, "0")}-01`;
      conditions.push("e.expense_date >= ? AND e.expense_date < ?");
      params.push(startDate, nextMonth);
    }

    const q = searchParams.get("q")?.trim();
    if (q) {
      conditions.push("(e.title LIKE ? OR e.category LIKE ? OR e.note LIKE ?)");
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const expenses = await query<RowDataPacket[]>(
      `SELECT e.id, e.title, e.category, e.amount,
              DATE_FORMAT(e.expense_date, '%Y-%m-%d') AS expense_date,
              e.note, e.created_at, u.full_name AS created_by_name
       FROM expenses e
       LEFT JOIN users u ON u.id = e.created_by
       ${whereClause}
       ORDER BY e.expense_date DESC, e.id DESC`,
      params
    );

    const periodTotal = expenses.reduce((sum, r) => sum + Number(r.amount || 0), 0);

    // Summary totals for Today and Current Month
    const [todayRow] = await query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date = ?",
      [todayStr]
    );

    const [cy, cm] = currentMonthStr.split("-").map(Number);
    const curMonthStart = `${cy}-${String(cm).padStart(2, "0")}-01`;
    const curMonthEnd =
      cm === 12 ? `${cy + 1}-01-01` : `${cy}-${String(cm + 1).padStart(2, "0")}-01`;
    const [monthRow] = await query<RowDataPacket[]>(
      "SELECT COALESCE(SUM(amount), 0) AS total FROM expenses WHERE expense_date >= ? AND expense_date < ?",
      [curMonthStart, curMonthEnd]
    );

    return NextResponse.json({
      expenses,
      summary: {
        todayTotal: Number(todayRow?.total || 0),
        monthTotal: Number(monthRow?.total || 0),
        periodTotal: Math.round(periodTotal * 100) / 100,
      },
    });
  } catch (err) {
    console.error("List expenses error:", err);
    return NextResponse.json({ error: "Failed to load expenses" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createExpenseSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid expense data" },
        { status: 400 }
      );
    }

    const amountStr = toDecimalString(toCents(parsed.data.amount));
    const res = await execute(
      `INSERT INTO expenses (title, category, amount, expense_date, note, created_by)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        parsed.data.title,
        parsed.data.category,
        amountStr,
        parsed.data.expenseDate,
        parsed.data.note || null,
        auth.user.userId,
      ]
    );

    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("Create expense error:", err);
    return NextResponse.json({ error: "Failed to log expense" }, { status: 500 });
  }
}

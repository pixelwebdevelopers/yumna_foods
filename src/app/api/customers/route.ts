import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";

const createCustomerSchema = z.object({
  name: z.string().trim().min(1, "Customer name is required").max(150),
  phone: z.string().trim().max(40).default(""),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const q = request.nextUrl.searchParams.get("q")?.trim() || "";
    const params: unknown[] = [];
    let whereClause = "";
    if (q) {
      whereClause = "WHERE c.name LIKE ? OR c.phone LIKE ?";
      params.push(`%${q}%`, `%${q}%`);
    }

    const rows = await query<RowDataPacket[]>(
      `SELECT c.id, c.name, c.phone, c.notes, c.created_at,
              COALESCE(SUM(CASE WHEN l.type = 'credit_sale' THEN l.amount ELSE 0 END), 0) AS total_credit,
              COALESCE(SUM(CASE WHEN l.type = 'payment' THEN l.amount ELSE 0 END), 0) AS total_paid,
              COALESCE(SUM(CASE WHEN l.type = 'adjustment' THEN l.amount ELSE 0 END), 0) AS total_adjustment,
              (
                COALESCE(SUM(CASE WHEN l.type = 'credit_sale' THEN l.amount ELSE 0 END), 0)
                - COALESCE(SUM(CASE WHEN l.type = 'payment' THEN l.amount ELSE 0 END), 0)
                + COALESCE(SUM(CASE WHEN l.type = 'adjustment' THEN l.amount ELSE 0 END), 0)
              ) AS balance
       FROM customers c
       LEFT JOIN customer_ledger l ON l.customer_id = c.id
       ${whereClause}
       GROUP BY c.id
       ORDER BY c.name ASC`,
      params
    );

    return NextResponse.json({ customers: rows });
  } catch (err) {
    console.error("List customers error:", err);
    return NextResponse.json({ error: "Failed to load customers" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid customer data" },
        { status: 400 }
      );
    }

    const res = await execute(
      "INSERT INTO customers (name, phone, notes) VALUES (?, ?, ?)",
      [parsed.data.name, parsed.data.phone, parsed.data.notes ?? null]
    );

    return NextResponse.json(
      {
        id: res.insertId,
        customer: {
          id: res.insertId,
          name: parsed.data.name,
          phone: parsed.data.phone,
          notes: parsed.data.notes ?? null,
          balance: 0,
        },
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create customer error:", err);
    return NextResponse.json({ error: "Failed to create customer" }, { status: 500 });
  }
}

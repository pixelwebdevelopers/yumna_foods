import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import { toCents, toDecimalString } from "@/lib/money";

const paymentSchema = z.object({
  amount: z.number().positive("Payment amount must be greater than 0").max(10000000),
  note: z.string().trim().max(255).optional().nullable(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const customerId = Number(id);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      return NextResponse.json({ error: "Invalid customer ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = paymentSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid payment data" },
        { status: 400 }
      );
    }

    const customers = await query<RowDataPacket[]>(
      "SELECT id FROM customers WHERE id = ? LIMIT 1",
      [customerId]
    );
    if (!customers[0]) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const amountStr = toDecimalString(toCents(parsed.data.amount));
    const noteText =
      parsed.data.note ||
      (parsed.data.date ? `Payment received (${parsed.data.date})` : "Payment received");

    await execute(
      `INSERT INTO customer_ledger (customer_id, order_id, type, amount, note, created_by)
       VALUES (?, NULL, 'payment', ?, ?, ?)`,
      [customerId, amountStr, noteText, auth.user.userId]
    );

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (err) {
    console.error("Receive payment error:", err);
    return NextResponse.json({ error: "Failed to record payment" }, { status: 500 });
  }
}

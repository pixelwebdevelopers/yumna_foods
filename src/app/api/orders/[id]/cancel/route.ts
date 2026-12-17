import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { withTransaction } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import { toCents, toDecimalString } from "@/lib/money";

const cancelSchema = z.object({
  reason: z.string().trim().min(2, "Cancellation reason is required").max(255),
});

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = cancelSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid reason" },
        { status: 400 }
      );
    }

    await withTransaction(async (conn) => {
      const [rows] = await conn.query<RowDataPacket[]>(
        "SELECT id, order_number, customer_id, total, amount_paid, payment_type, status FROM orders WHERE id = ? FOR UPDATE",
        [orderId]
      );
      const order = rows[0];
      if (!order) {
        throw new Error("NOT_FOUND");
      }
      if (order.status === "cancelled") {
        throw new Error("ALREADY_CANCELLED");
      }

      await conn.execute(
        `UPDATE orders
         SET status = 'cancelled', cancel_reason = ?, cancelled_by = ?, cancelled_at = NOW()
         WHERE id = ?`,
        [parsed.data.reason, auth.user.userId, orderId]
      );

      // Reverse credit ledger impact if this was a credit order (split or single)
      if (order.payment_type === "credit") {
        const [splitRows] = await conn.query<RowDataPacket[]>(
          "SELECT customer_id, amount FROM order_credit_splits WHERE order_id = ?",
          [orderId]
        );
        if (splitRows.length > 0) {
          for (const sp of splitRows) {
            const spCents = toCents(sp.amount);
            if (spCents !== 0) {
              await conn.execute(
                `INSERT INTO customer_ledger (
                  customer_id, order_id, type, amount, note, created_by
                ) VALUES (?, ?, 'adjustment', ?, ?, ?)`,
                [
                  sp.customer_id,
                  orderId,
                  toDecimalString(-spCents),
                  `Reversal for cancelled split order ${order.order_number}: ${parsed.data.reason}`,
                  auth.user.userId,
                ]
              );
            }
          }
        } else if (order.customer_id) {
          const netCreditAddedCents = toCents(order.total) - toCents(order.amount_paid);
          if (netCreditAddedCents !== 0) {
            await conn.execute(
              `INSERT INTO customer_ledger (
                customer_id, order_id, type, amount, note, created_by
              ) VALUES (?, ?, 'adjustment', ?, ?, ?)`,
              [
                order.customer_id,
                orderId,
                toDecimalString(-netCreditAddedCents),
                `Reversal for cancelled order ${order.order_number}: ${parsed.data.reason}`,
                auth.user.userId,
              ]
            );
          }
        }
      }
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    if (err instanceof Error && err.message === "NOT_FOUND") {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }
    if (err instanceof Error && err.message === "ALREADY_CANCELLED") {
      return NextResponse.json({ error: "Order is already cancelled" }, { status: 400 });
    }
    console.error("Cancel order error:", err);
    return NextResponse.json({ error: "Failed to cancel order" }, { status: 500 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { query, withTransaction } from "@/lib/db";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const orderId = Number(id);
    if (!Number.isInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Invalid order ID" }, { status: 400 });
    }

    const orders = await query<RowDataPacket[]>(
      `SELECT o.*, u.full_name AS cashier_name, c.name AS customer_name, c.phone AS customer_phone
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN customers c ON c.id = o.customer_id
       WHERE o.id = ? LIMIT 1`,
      [orderId]
    );

    const order = orders[0];
    if (!order) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    if (auth.user.role === "cashier" && Number(order.user_id) !== auth.user.userId) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const items = await query<RowDataPacket[]>(
      "SELECT id, product_id, product_name, unit_price, quantity, line_total FROM order_items WHERE order_id = ? ORDER BY id ASC",
      [orderId]
    );

    const splits = await query<RowDataPacket[]>(
      `SELECT s.customer_id, c.name AS customer_name, s.amount
       FROM order_credit_splits s
       JOIN customers c ON c.id = s.customer_id
       WHERE s.order_id = ?
       ORDER BY s.id ASC`,
      [orderId]
    );

    let customerBalance: number | null = null;
    if (order.customer_id) {
      const [balRow] = await query<RowDataPacket[]>(
        `SELECT
           COALESCE(SUM(CASE WHEN type = 'credit_sale' THEN amount ELSE 0 END), 0)
           - COALESCE(SUM(CASE WHEN type = 'payment' THEN amount ELSE 0 END), 0)
           + COALESCE(SUM(CASE WHEN type = 'adjustment' THEN amount ELSE 0 END), 0) AS balance
         FROM customer_ledger
         WHERE customer_id = ?`,
        [order.customer_id]
      );
      customerBalance = Number(balRow?.balance || 0);
    }

    return NextResponse.json({
      order,
      items,
      splits,
      customerBalance,
    });
  } catch (err) {
    console.error("Get order error:", err);
    return NextResponse.json({ error: "Failed to load order" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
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

    const deleted = await withTransaction(async (conn) => {
      // Remove any credit ledger entries linked to this order so balances stay accurate
      await conn.execute("DELETE FROM customer_ledger WHERE order_id = ?", [orderId]);
      const [res] = await conn.execute<import("mysql2/promise").ResultSetHeader>(
        "DELETE FROM orders WHERE id = ?",
        [orderId]
      );
      return res.affectedRows > 0;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Order not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete order error:", err);
    return NextResponse.json({ error: "Failed to delete order" }, { status: 500 });
  }
}

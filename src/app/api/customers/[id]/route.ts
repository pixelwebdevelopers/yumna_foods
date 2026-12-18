import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { execute, query, withTransaction } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";

const updateCustomerSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  phone: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500).nullable().optional(),
});

export async function GET(
  _request: NextRequest,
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

    const customers = await query<RowDataPacket[]>(
      "SELECT id, name, phone, notes, created_at FROM customers WHERE id = ? LIMIT 1",
      [customerId]
    );
    if (!customers[0]) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    const ledgerRows = await query<RowDataPacket[]>(
      `SELECT l.id, l.customer_id, l.order_id, l.type, l.amount, l.note, l.created_at,
              o.order_number, o.status AS order_status, u.full_name AS created_by_name
       FROM customer_ledger l
       LEFT JOIN orders o ON o.id = l.order_id
       LEFT JOIN users u ON u.id = l.created_by
       WHERE l.customer_id = ?
       ORDER BY l.created_at ASC, l.id ASC`,
      [customerId]
    );

    // Compute running balance chronologically
    let running = 0;
    const ledger = ledgerRows.map((row) => {
      const amt = Number(row.amount || 0);
      if (row.type === "credit_sale") running += amt;
      else if (row.type === "payment") running -= amt;
      else if (row.type === "adjustment") running += amt;
      return {
        ...row,
        running_balance: Math.round(running * 100) / 100,
      };
    });

    // Also load order items for any credit orders in this customer's ledger
    const orderIds = Array.from(
      new Set(ledgerRows.map((r) => r.order_id).filter((oid): oid is number => Boolean(oid)))
    );
    const orderItemsMap: Record<number, RowDataPacket[]> = {};
    if (orderIds.length > 0) {
      const placeholders = orderIds.map(() => "?").join(",");
      const items = await query<RowDataPacket[]>(
        `SELECT order_id, product_name, unit_price, quantity, line_total
         FROM order_items WHERE order_id IN (${placeholders}) ORDER BY id ASC`,
        orderIds
      );
      for (const item of items) {
        const oid = Number(item.order_id);
        if (!orderItemsMap[oid]) orderItemsMap[oid] = [];
        orderItemsMap[oid].push(item);
      }
    }

    return NextResponse.json({
      customer: customers[0],
      balance: Math.round(running * 100) / 100,
      ledger: ledger.reverse(), // newest first for display
      orderItemsMap,
    });
  } catch (err) {
    console.error("Get customer detail error:", err);
    return NextResponse.json({ error: "Failed to load customer ledger" }, { status: 500 });
  }
}

export async function PATCH(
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
    const parsed = updateCustomerSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const fields: string[] = [];
    const params: unknown[] = [];
    if (parsed.data.name !== undefined) {
      fields.push("name = ?");
      params.push(parsed.data.name);
    }
    if (parsed.data.phone !== undefined) {
      fields.push("phone = ?");
      params.push(parsed.data.phone);
    }
    if (parsed.data.notes !== undefined) {
      fields.push("notes = ?");
      params.push(parsed.data.notes);
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    params.push(customerId);
    const res = await execute(
      `UPDATE customers SET ${fields.join(", ")} WHERE id = ?`,
      params
    );
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update customer error:", err);
    return NextResponse.json({ error: "Failed to update customer" }, { status: 500 });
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
    const customerId = Number(id);
    if (!Number.isInteger(customerId) || customerId <= 0) {
      return NextResponse.json({ error: "Invalid customer ID" }, { status: 400 });
    }

    const deleted = await withTransaction(async (conn) => {
      // Remove split references first (FK is ON DELETE RESTRICT)
      await conn.execute("DELETE FROM order_credit_splits WHERE customer_id = ?", [
        customerId,
      ]);
      const [res] = await conn.execute<ResultSetHeader>(
        "DELETE FROM customers WHERE id = ?",
        [customerId]
      );
      return res.affectedRows > 0;
    });

    if (!deleted) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete customer error:", err);
    return NextResponse.json({ error: "Failed to delete customer" }, { status: 500 });
  }
}

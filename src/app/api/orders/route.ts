import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import crypto from "crypto";
import { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { query, withTransaction } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { getDayRangeUtc, getTodayDateStr } from "@/lib/timezone";
import { toCents, toDecimalString } from "@/lib/money";

const createOrderSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(999),
      })
    )
    .min(1, "Cart cannot be empty"),
  orderType: z.enum(["dine_in", "takeaway"]),
  isOutsider: z.boolean().default(false),
  tableNo: z.string().trim().max(32).optional().nullable(),
  discount: z.number().min(0).max(1000000).default(0),
  paymentType: z.enum(["cash", "credit"]),
  amountPaid: z.number().min(0).max(10000000),
  customerId: z.number().int().positive().optional().nullable(),
  creditSplits: z
    .array(
      z.object({
        customerId: z.number().int().positive(),
        amount: z.number().positive("Split amount must be greater than 0"),
      })
    )
    .optional()
    .nullable(),
  notes: z.string().trim().max(500).optional().nullable(),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { searchParams } = request.nextUrl;
    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");
    const paymentType = searchParams.get("paymentType");
    const status = searchParams.get("status");
    const customerId = searchParams.get("customerId");
    const userId = searchParams.get("userId");
    const outsider = searchParams.get("outsider");
    const q = searchParams.get("q")?.trim();
    const page = Math.max(1, Number(searchParams.get("page") || 1) || 1);
    const pageSize = Math.min(
      100,
      Math.max(1, Number(searchParams.get("pageSize") || searchParams.get("limit") || 25) || 25)
    );
    const offset = (page - 1) * pageSize;

    const conditions: string[] = [];
    const params: unknown[] = [];

    // Cashiers can only see their own orders for today
    if (auth.user.role === "cashier") {
      const today = getTodayDateStr();
      const [startUtc, endUtc] = getDayRangeUtc(today);
      conditions.push("o.user_id = ?");
      params.push(auth.user.userId);
      conditions.push("o.created_at >= ? AND o.created_at < ?");
      params.push(startUtc, endUtc);
    } else {
      if (fromDate && /^\d{4}-\d{2}-\d{2}$/.test(fromDate)) {
        const [startUtc] = getDayRangeUtc(fromDate);
        conditions.push("o.created_at >= ?");
        params.push(startUtc);
      }
      if (toDate && /^\d{4}-\d{2}-\d{2}$/.test(toDate)) {
        const [, endUtc] = getDayRangeUtc(toDate);
        conditions.push("o.created_at < ?");
        params.push(endUtc);
      }
      if (userId && /^\d+$/.test(userId)) {
        conditions.push("o.user_id = ?");
        params.push(Number(userId));
      }
    }

    if (paymentType === "cash" || paymentType === "credit") {
      conditions.push("o.payment_type = ?");
      params.push(paymentType);
    }
    if (status === "completed" || status === "cancelled") {
      conditions.push("o.status = ?");
      params.push(status);
    }
    if (customerId && /^\d+$/.test(customerId)) {
      conditions.push(
        "(o.customer_id = ? OR EXISTS (SELECT 1 FROM order_credit_splits s WHERE s.order_id = o.id AND s.customer_id = ?))"
      );
      params.push(Number(customerId), Number(customerId));
    }
    if (outsider === "1") {
      conditions.push("o.is_outsider = 1");
    }
    if (q) {
      conditions.push("(o.order_number LIKE ? OR c.name LIKE ?)");
      params.push(`%${q}%`, `%${q}%`);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countRow] = await query<RowDataPacket[]>(
      `SELECT COUNT(*) AS total
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN customers c ON c.id = o.customer_id
       ${whereClause}`,
      params
    );
    const total = Number(countRow?.total || 0);
    const totalPages = Math.max(1, Math.ceil(total / pageSize));

    const rows = await query<RowDataPacket[]>(
      `SELECT o.id, o.order_number, o.user_id, u.full_name AS cashier_name,
              o.customer_id,
              COALESCE(
                c.name,
                (SELECT GROUP_CONCAT(c2.name SEPARATOR ', ')
                 FROM order_credit_splits s2
                 JOIN customers c2 ON c2.id = s2.customer_id
                 WHERE s2.order_id = o.id)
              ) AS customer_name,
              o.order_type, o.is_outsider, o.outsider_commission_percent, o.outsider_commission_amount,
              o.table_no, o.subtotal, o.discount, o.tax_amount, o.total,
              o.payment_type, o.amount_paid, o.status, o.notes, o.cancel_reason, o.created_at
       FROM orders o
       JOIN users u ON u.id = o.user_id
       LEFT JOIN customers c ON c.id = o.customer_id
       ${whereClause}
       ORDER BY o.created_at DESC, o.id DESC
       LIMIT ? OFFSET ?`,
      [...params, pageSize, offset]
    );

    return NextResponse.json({
      orders: rows,
      pagination: {
        page,
        pageSize,
        total,
        totalPages,
      },
    });
  } catch (err) {
    console.error("List orders error:", err);
    return NextResponse.json({ error: "Failed to load orders" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createOrderSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid order data" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const hasSplits = Boolean(data.creditSplits && data.creditSplits.length > 0);
    if (data.paymentType === "credit" && !data.customerId && !hasSplits) {
      return NextResponse.json(
        { error: "Select at least one customer for credit orders" },
        { status: 400 }
      );
    }

    // Merge duplicate productIds in case client sent duplicates
    const qtyMap = new Map<number, number>();
    for (const item of data.items) {
      qtyMap.set(item.productId, (qtyMap.get(item.productId) || 0) + item.quantity);
    }
    const productIds = Array.from(qtyMap.keys());

    const result = await withTransaction(async (conn) => {
      // 1. Fetch authoritative product prices and names
      const placeholders = productIds.map(() => "?").join(",");
      const [prodRows] = await conn.query<RowDataPacket[]>(
        `SELECT id, name, price FROM products WHERE id IN (${placeholders}) AND is_active = 1`,
        productIds
      );

      if (prodRows.length !== productIds.length) {
        throw new HttpError(400, "One or more selected products are unavailable");
      }

      const prodMap = new Map<number, { name: string; priceCents: number }>();
      for (const row of prodRows) {
        prodMap.set(Number(row.id), {
          name: String(row.name),
          priceCents: toCents(row.price),
        });
      }

      // 2. Fetch tax_percent & outsider_commission_percent from settings
      const [settingRows] = await conn.query<RowDataPacket[]>(
        "SELECT setting_key, setting_value FROM settings WHERE setting_key IN ('tax_percent', 'outsider_commission_percent')"
      );
      const settingMap = new Map(
        settingRows.map((r) => [String(r.setting_key), String(r.setting_value)])
      );
      const taxPercent = Math.max(0, Number(settingMap.get("tax_percent") || 0) || 0);
      const rawCommPct = Number(settingMap.get("outsider_commission_percent") ?? 20);
      const outsiderCommPct =
        data.isOutsider && Number.isFinite(rawCommPct) && rawCommPct >= 0
          ? Math.min(100, rawCommPct)
          : 0;

      // 3. Calculate exact totals in integer cents
      let subtotalCents = 0;
      const lineItems: Array<{
        productId: number;
        name: string;
        unitPriceCents: number;
        quantity: number;
        lineTotalCents: number;
      }> = [];

      for (const [productId, quantity] of qtyMap.entries()) {
        const prod = prodMap.get(productId)!;
        const lineTotalCents = prod.priceCents * quantity;
        subtotalCents += lineTotalCents;
        lineItems.push({
          productId,
          name: prod.name,
          unitPriceCents: prod.priceCents,
          quantity,
          lineTotalCents,
        });
      }

      const discountCents = toCents(data.discount);
      if (discountCents > subtotalCents) {
        throw new HttpError(400, "Discount cannot exceed subtotal");
      }

      const taxableCents = subtotalCents - discountCents;
      const taxAmountCents = Math.round((taxableCents * taxPercent) / 100);
      const totalCents = taxableCents + taxAmountCents;
      const outsiderCommissionCents = data.isOutsider
        ? Math.round((totalCents * outsiderCommPct) / 100)
        : 0;
      const amountPaidCents = hasSplits ? 0 : toCents(data.amountPaid);

      if (data.paymentType === "cash" && amountPaidCents < totalCents) {
        throw new HttpError(400, "Amount received cannot be less than total for cash payment");
      }
      if (data.paymentType === "credit" && !hasSplits && amountPaidCents > totalCents) {
        throw new HttpError(400, "Amount paid now cannot exceed order total on credit");
      }

      // Normalize & verify split customers or single customer
      const mergedSplits = new Map<number, number>();
      if (data.paymentType === "credit" && hasSplits && data.creditSplits) {
        for (const s of data.creditSplits) {
          mergedSplits.set(
            s.customerId,
            (mergedSplits.get(s.customerId) || 0) + toCents(s.amount)
          );
        }
        const splitSum = Array.from(mergedSplits.values()).reduce((a, b) => a + b, 0);
        if (splitSum !== totalCents) {
          throw new HttpError(
            400,
            `Split amounts (${toDecimalString(splitSum)}) must equal order total (${toDecimalString(totalCents)})`
          );
        }
        const splitCustIds = Array.from(mergedSplits.keys());
        const splitPh = splitCustIds.map(() => "?").join(",");
        const [custRows] = await conn.query<RowDataPacket[]>(
          `SELECT id FROM customers WHERE id IN (${splitPh})`,
          splitCustIds
        );
        if (custRows.length !== splitCustIds.length) {
          throw new HttpError(404, "One or more split customers not found");
        }
      } else if (data.paymentType === "credit" && data.customerId) {
        const [custRows] = await conn.query<RowDataPacket[]>(
          "SELECT id FROM customers WHERE id = ? LIMIT 1",
          [data.customerId]
        );
        if (!custRows[0]) {
          throw new HttpError(404, "Selected customer not found");
        }
      }

      // 4. Insert order with temporary unique order_number (<= 32 chars), then set YF-000001
      const tempOrderNo = `TMP-${crypto.randomBytes(10).toString("hex")}`;
      const [orderRes] = await conn.execute<ResultSetHeader>(
        `INSERT INTO orders (
          order_number, user_id, customer_id, order_type, is_outsider,
          outsider_commission_percent, outsider_commission_amount, table_no,
          subtotal, discount, tax_amount, total, payment_type, amount_paid, status, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'completed', ?)`,
        [
          tempOrderNo,
          auth.user.userId,
          data.paymentType === "credit" && !hasSplits ? (data.customerId ?? null) : null,
          data.orderType,
          data.isOutsider ? 1 : 0,
          outsiderCommPct.toFixed(2),
          toDecimalString(outsiderCommissionCents),
          data.orderType === "dine_in" && !data.isOutsider ? data.tableNo || null : null,
          toDecimalString(subtotalCents),
          toDecimalString(discountCents),
          toDecimalString(taxAmountCents),
          toDecimalString(totalCents),
          data.paymentType,
          toDecimalString(amountPaidCents),
          data.notes || null,
        ]
      );

      const orderId = orderRes.insertId;
      const orderNumber = `YF-${String(orderId).padStart(6, "0")}`;

      await conn.execute("UPDATE orders SET order_number = ? WHERE id = ?", [
        orderNumber,
        orderId,
      ]);

      // 5. Insert order_items snapshots
      for (const item of lineItems) {
        await conn.execute(
          `INSERT INTO order_items (
            order_id, product_id, product_name, unit_price, quantity, line_total
          ) VALUES (?, ?, ?, ?, ?, ?)`,
          [
            orderId,
            item.productId,
            item.name,
            toDecimalString(item.unitPriceCents),
            item.quantity,
            toDecimalString(item.lineTotalCents),
          ]
        );
      }

      // 6. Record customer ledger entries for credit sales (split or single)
      if (data.paymentType === "credit" && hasSplits && mergedSplits.size > 0) {
        for (const [splitCustId, splitCents] of mergedSplits.entries()) {
          const splitAmtStr = toDecimalString(splitCents);
          await conn.execute(
            `INSERT INTO order_credit_splits (order_id, customer_id, amount)
             VALUES (?, ?, ?)`,
            [orderId, splitCustId, splitAmtStr]
          );
          await conn.execute(
            `INSERT INTO customer_ledger (
              customer_id, order_id, type, amount, note, created_by
            ) VALUES (?, ?, 'credit_sale', ?, ?, ?)`,
            [
              splitCustId,
              orderId,
              splitAmtStr,
              `Split credit order ${orderNumber}`,
              auth.user.userId,
            ]
          );
        }
      } else if (data.paymentType === "credit" && data.customerId) {
        await conn.execute(
          `INSERT INTO customer_ledger (
            customer_id, order_id, type, amount, note, created_by
          ) VALUES (?, ?, 'credit_sale', ?, ?, ?)`,
          [
            data.customerId,
            orderId,
            toDecimalString(totalCents),
            `Credit order ${orderNumber}`,
            auth.user.userId,
          ]
        );

        if (amountPaidCents > 0) {
          await conn.execute(
            `INSERT INTO customer_ledger (
              customer_id, order_id, type, amount, note, created_by
            ) VALUES (?, ?, 'payment', ?, ?, ?)`,
            [
              data.customerId,
              orderId,
              toDecimalString(amountPaidCents),
              `Initial payment for ${orderNumber}`,
              auth.user.userId,
            ]
          );
        }
      }

      return {
        orderId,
        orderNumber,
        total: toDecimalString(totalCents),
      };
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof HttpError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Create order error:", err);
    return NextResponse.json({ error: "Failed to create order" }, { status: 500 });
  }
}

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

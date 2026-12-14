import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";
import { toCents, toDecimalString } from "@/lib/money";

const createProductSchema = z.object({
  name: z.string().trim().min(1, "Product name is required").max(150),
  price: z.number().min(0, "Price must be non-negative").max(1000000),
  categoryId: z.number().int().positive().nullable().optional(),
  imagePath: z.string().trim().max(255).nullable().optional(),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const includeInactive =
      auth.user.role === "admin" && request.nextUrl.searchParams.get("all") === "1";

    const rows = await query<RowDataPacket[]>(
      `SELECT p.id, p.category_id, c.name AS category_name, p.name, p.price,
              p.image_path, p.is_active, p.sort_order, p.created_at, p.updated_at
       FROM products p
       LEFT JOIN categories c ON c.id = p.category_id
       ${includeInactive ? "" : "WHERE p.is_active = 1"}
       ORDER BY p.sort_order ASC, p.name ASC`
    );

    return NextResponse.json({ products: rows });
  } catch (err) {
    console.error("List products error:", err);
    return NextResponse.json({ error: "Failed to load products" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createProductSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid product data" },
        { status: 400 }
      );
    }

    const { name, price, categoryId, imagePath, sortOrder } = parsed.data;
    const priceStr = toDecimalString(toCents(price));

    const res: ResultSetHeader = await execute(
      `INSERT INTO products (category_id, name, price, image_path, is_active, sort_order)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [categoryId ?? null, name, priceStr, imagePath ?? null, sortOrder]
    );

    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("Create product error:", err);
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 });
  }
}

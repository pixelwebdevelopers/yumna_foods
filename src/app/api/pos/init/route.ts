import { NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { query } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const [categories, products, settings] = await Promise.all([
      query<RowDataPacket[]>(
        "SELECT id, name, sort_order FROM categories WHERE is_active = 1 ORDER BY sort_order ASC, name ASC"
      ),
      query<RowDataPacket[]>(
        `SELECT p.id, p.category_id, p.name, p.price, p.image_path, p.sort_order
         FROM products p
         LEFT JOIN categories c ON c.id = p.category_id
         WHERE p.is_active = 1 AND (p.category_id IS NULL OR c.is_active = 1)
         ORDER BY p.sort_order ASC, p.name ASC`
      ),
      getSettings(),
    ]);

    return NextResponse.json({
      user: auth.user,
      categories,
      products,
      settings,
    });
  } catch (err) {
    console.error("POS init error:", err);
    return NextResponse.json({ error: "Failed to load POS data" }, { status: 500 });
  }
}

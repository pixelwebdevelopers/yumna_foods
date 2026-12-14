import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";

const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(100),
  sortOrder: z.number().int().min(0).max(9999).default(0),
});

export async function GET(request: NextRequest) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const includeInactive =
      auth.user.role === "admin" && request.nextUrl.searchParams.get("all") === "1";
    const rows = await query<RowDataPacket[]>(
      `SELECT id, name, sort_order, is_active
       FROM categories
       ${includeInactive ? "" : "WHERE is_active = 1"}
       ORDER BY sort_order ASC, name ASC`
    );
    return NextResponse.json({ categories: rows });
  } catch (err) {
    console.error("List categories error:", err);
    return NextResponse.json({ error: "Failed to load categories" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createCategorySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid category data" },
        { status: 400 }
      );
    }

    const res = await execute(
      "INSERT INTO categories (name, sort_order, is_active) VALUES (?, ?, 1)",
      [parsed.data.name, parsed.data.sortOrder]
    );
    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("Create category error:", err);
    return NextResponse.json({ error: "Failed to create category" }, { status: 500 });
  }
}

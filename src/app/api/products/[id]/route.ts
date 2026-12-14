import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";
import { toCents, toDecimalString } from "@/lib/money";

const updateProductSchema = z.object({
  name: z.string().trim().min(1).max(150).optional(),
  price: z.number().min(0).max(1000000).optional(),
  categoryId: z.number().int().positive().nullable().optional(),
  imagePath: z.string().trim().max(255).nullable().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.number().int().min(0).max(9999).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateProductSchema.safeParse(body);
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
    if (parsed.data.price !== undefined) {
      fields.push("price = ?");
      params.push(toDecimalString(toCents(parsed.data.price)));
    }
    if (parsed.data.categoryId !== undefined) {
      fields.push("category_id = ?");
      params.push(parsed.data.categoryId);
    }
    if (parsed.data.imagePath !== undefined) {
      fields.push("image_path = ?");
      params.push(parsed.data.imagePath);
    }
    if (parsed.data.isActive !== undefined) {
      fields.push("is_active = ?");
      params.push(parsed.data.isActive ? 1 : 0);
    }
    if (parsed.data.sortOrder !== undefined) {
      fields.push("sort_order = ?");
      params.push(parsed.data.sortOrder);
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    let oldImagePath: string | null = null;
    if (parsed.data.imagePath !== undefined) {
      const existing = await query<RowDataPacket[]>(
        "SELECT image_path FROM products WHERE id = ? LIMIT 1",
        [productId]
      );
      oldImagePath = existing[0]?.image_path ? String(existing[0].image_path) : null;
    }

    params.push(productId);
    const res = await execute(
      `UPDATE products SET ${fields.join(", ")} WHERE id = ?`,
      params
    );

    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    // Clean up replaced DB image if no other product references it
    if (
      oldImagePath &&
      oldImagePath !== parsed.data.imagePath &&
      oldImagePath.startsWith("/api/images/")
    ) {
      const match = oldImagePath.match(/^\/api\/images\/(\d+)/);
      if (match) {
        const oldImageId = Number(match[1]);
        const refs = await query<RowDataPacket[]>(
          "SELECT COUNT(*) AS cnt FROM products WHERE image_path LIKE ?",
          [`/api/images/${oldImageId}%`]
        );
        if (Number(refs[0]?.cnt || 0) === 0) {
          await execute("DELETE FROM product_images WHERE id = ?", [oldImageId]);
        }
      }
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update product error:", err);
    return NextResponse.json({ error: "Failed to update product" }, { status: 500 });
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
    const productId = Number(id);
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID" }, { status: 400 });
    }

    // Soft delete to preserve order history snapshots
    const res = await execute("UPDATE products SET is_active = 0 WHERE id = ?", [productId]);
    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "Product not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete product error:", err);
    return NextResponse.json({ error: "Failed to delete product" }, { status: 500 });
  }
}

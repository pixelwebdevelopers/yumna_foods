import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { execute } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";

const updateUserSchema = z.object({
  fullName: z.string().trim().min(1).max(120).optional(),
  role: z.enum(["admin", "cashier"]).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(6).max(128).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const userId = Number(id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return NextResponse.json({ error: "Invalid user ID" }, { status: 400 });
    }

    const body = await request.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    if (userId === auth.user.userId && parsed.data.isActive === false) {
      return NextResponse.json(
        { error: "You cannot disable your own account" },
        { status: 400 }
      );
    }

    const fields: string[] = [];
    const params: unknown[] = [];

    if (parsed.data.fullName !== undefined) {
      fields.push("full_name = ?");
      params.push(parsed.data.fullName);
    }
    if (parsed.data.role !== undefined) {
      fields.push("role = ?");
      params.push(parsed.data.role);
    }
    if (parsed.data.isActive !== undefined) {
      fields.push("is_active = ?");
      params.push(parsed.data.isActive ? 1 : 0);
    }
    if (parsed.data.password !== undefined) {
      const hash = await bcrypt.hash(parsed.data.password, 10);
      fields.push("password_hash = ?");
      params.push(hash);
    }

    if (fields.length === 0) {
      return NextResponse.json({ error: "No fields to update" }, { status: 400 });
    }

    params.push(userId);
    const res = await execute(
      `UPDATE users SET ${fields.join(", ")} WHERE id = ?`,
      params
    );

    if (res.affectedRows === 0) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update user error:", err);
    return NextResponse.json({ error: "Failed to update user" }, { status: 500 });
  }
}

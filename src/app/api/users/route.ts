import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { execute, query } from "@/lib/db";
import { requireApiAdmin } from "@/lib/auth";

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters")
    .max(64)
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, _, ., -"),
  password: z.string().min(6, "Password must be at least 6 characters").max(128),
  fullName: z.string().trim().min(1, "Full name is required").max(120),
  role: z.enum(["admin", "cashier"]),
});

export async function GET() {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const rows = await query<RowDataPacket[]>(
      "SELECT id, username, full_name, role, is_active, created_at FROM users ORDER BY id ASC"
    );
    return NextResponse.json({ users: rows });
  } catch (err) {
    console.error("List users error:", err);
    return NextResponse.json({ error: "Failed to load users" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid user data" },
        { status: 400 }
      );
    }

    const existing = await query<RowDataPacket[]>(
      "SELECT id FROM users WHERE username = ? LIMIT 1",
      [parsed.data.username]
    );
    if (existing[0]) {
      return NextResponse.json({ error: "Username already exists" }, { status: 409 });
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const res = await execute(
      `INSERT INTO users (username, password_hash, full_name, role, is_active)
       VALUES (?, ?, ?, ?, 1)`,
      [parsed.data.username, passwordHash, parsed.data.fullName, parsed.data.role]
    );

    return NextResponse.json({ id: res.insertId }, { status: 201 });
  } catch (err) {
    console.error("Create user error:", err);
    return NextResponse.json({ error: "Failed to create user" }, { status: 500 });
  }
}

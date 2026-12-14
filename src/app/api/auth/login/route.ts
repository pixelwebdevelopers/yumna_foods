import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { RowDataPacket } from "mysql2/promise";
import { query } from "@/lib/db";
import {
  SESSION_COOKIE_NAME,
  SESSION_DURATION_SECONDS,
  signSessionToken,
} from "@/lib/auth";
import {
  checkLoginRateLimit,
  clearLoginRateLimit,
  recordFailedLogin,
} from "@/lib/rate-limit";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required").max(64),
  password: z.string().min(1, "Password is required").max(128),
});

interface UserRow extends RowDataPacket {
  id: number;
  username: string;
  password_hash: string;
  full_name: string;
  role: "admin" | "cashier";
  is_active: number;
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid input" },
        { status: 400 }
      );
    }

    const { username, password } = parsed.data;
    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
      request.headers.get("x-real-ip") ||
      "local";
    const rateKey = `${ip}:${username.toLowerCase()}`;

    const rate = checkLoginRateLimit(rateKey);
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${Math.ceil(
            (rate.retryAfterSec || 60) / 60
          )} minute(s).`,
        },
        { status: 429 }
      );
    }

    const rows = await query<UserRow[]>(
      "SELECT id, username, password_hash, full_name, role, is_active FROM users WHERE username = ? LIMIT 1",
      [username]
    );

    const user = rows[0];
    if (!user) {
      recordFailedLogin(rateKey);
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    if (!user.is_active) {
      return NextResponse.json(
        { error: "This account is disabled. Contact an administrator." },
        { status: 403 }
      );
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      recordFailedLogin(rateKey);
      return NextResponse.json({ error: "Invalid username or password" }, { status: 401 });
    }

    clearLoginRateLimit(rateKey);

    const token = await signSessionToken({
      userId: user.id,
      username: user.username,
      fullName: user.full_name,
      role: user.role,
    });

    const response = NextResponse.json({
      user: {
        userId: user.id,
        username: user.username,
        fullName: user.full_name,
        role: user.role,
      },
    });

    response.cookies.set(SESSION_COOKIE_NAME, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_DURATION_SECONDS,
    });

    return response;
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json({ error: "Authentication failed" }, { status: 500 });
  }
}

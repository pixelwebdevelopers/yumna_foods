import path from "path";

export function getEnv() {
  return {
    DB_HOST: process.env.DB_HOST || "127.0.0.1",
    DB_PORT: Number(process.env.DB_PORT || "3306"),
    DB_USER: process.env.DB_USER || "root",
    DB_PASSWORD: process.env.DB_PASSWORD ?? "",
    DB_NAME: process.env.DB_NAME || "yumna_foods_pos",
    AUTH_SECRET: process.env.AUTH_SECRET || "",
    ADMIN_USERNAME: process.env.ADMIN_USERNAME || "admin",
    ADMIN_PASSWORD: process.env.ADMIN_PASSWORD || "admin123",
    UPLOAD_DIR: path.resolve(process.cwd(), process.env.UPLOAD_DIR || "./uploads"),
    APP_TIMEZONE: process.env.APP_TIMEZONE || "Asia/Karachi",
    CURRENCY_SYMBOL: process.env.CURRENCY_SYMBOL || "Rs.",
  };
}

export function getAuthSecret(): Uint8Array {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 16) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("AUTH_SECRET environment variable must be set (min 16 chars) in production.");
    }
    // Development fallback only when AUTH_SECRET is not set
    return new TextEncoder().encode("dev-only-insecure-secret-change-in-env");
  }
  return new TextEncoder().encode(secret);
}

import { NextRequest, NextResponse } from "next/server";
import fs from "fs/promises";
import path from "path";
import { requireApiAuth } from "@/lib/auth";
import { getEnv } from "@/lib/env";

const MIME_MAP: Record<string, string> = {
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
};

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ filename: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { filename } = await context.params;
    // Prevent directory traversal
    if (!/^[a-zA-Z0-9_-]+\.(webp|jpg|jpeg|png)$/.test(filename)) {
      return NextResponse.json({ error: "Invalid filename" }, { status: 400 });
    }

    const env = getEnv();
    const filePath = path.join(env.UPLOAD_DIR, filename);
    const data = await fs.readFile(filePath);
    const ext = path.extname(filename).toLowerCase();

    return new NextResponse(data, {
      headers: {
        "Content-Type": MIME_MAP[ext] || "application/octet-stream",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }
}

import { NextRequest, NextResponse } from "next/server";
import { RowDataPacket } from "mysql2/promise";
import { query } from "@/lib/db";
import { requireApiAuth } from "@/lib/auth";

interface ImageMetaRow extends RowDataPacket {
  etag: string;
  mime_type: string;
}

interface ImageDataRow extends RowDataPacket {
  etag: string;
  mime_type: string;
  data: Buffer;
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const { id } = await context.params;
    const imageId = Number(id);
    if (!Number.isInteger(imageId) || imageId <= 0) {
      return NextResponse.json({ error: "Invalid image ID" }, { status: 400 });
    }

    const ifNoneMatch = request.headers.get("if-none-match");
    if (ifNoneMatch) {
      const metaRows = await query<ImageMetaRow[]>(
        "SELECT etag, mime_type FROM product_images WHERE id = ? LIMIT 1",
        [imageId]
      );
      if (!metaRows[0]) {
        return NextResponse.json({ error: "Image not found" }, { status: 404 });
      }
      const quotedEtag = `"${metaRows[0].etag}"`;
      if (ifNoneMatch === quotedEtag || ifNoneMatch === metaRows[0].etag) {
        return new NextResponse(null, {
          status: 304,
          headers: {
            ETag: quotedEtag,
            "Cache-Control": "public, max-age=31536000, immutable",
          },
        });
      }
    }

    const rows = await query<ImageDataRow[]>(
      "SELECT etag, mime_type, data FROM product_images WHERE id = ? LIMIT 1",
      [imageId]
    );
    const img = rows[0];
    if (!img) {
      return NextResponse.json({ error: "Image not found" }, { status: 404 });
    }

    return new NextResponse(new Uint8Array(img.data), {
      headers: {
        "Content-Type": img.mime_type || "image/webp",
        ETag: `"${img.etag}"`,
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    });
  } catch (err) {
    console.error("Serve DB image error:", err);
    return NextResponse.json({ error: "Failed to load image" }, { status: 500 });
  }
}

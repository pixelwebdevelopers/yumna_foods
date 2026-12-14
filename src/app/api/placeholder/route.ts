import { NextRequest, NextResponse } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = request.nextUrl;
  const label = (searchParams.get("label") || "Food").slice(0, 20);
  const rawBg = searchParams.get("bg") || "ea580c";
  const bg = /^[0-9a-fA-F]{6}$/.test(rawBg) ? `#${rawBg}` : "#ea580c";

  const escaped = label
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${bg}" stop-opacity="0.92"/>
      <stop offset="100%" stop-color="${bg}" stop-opacity="0.72"/>
    </linearGradient>
  </defs>
  <rect width="320" height="220" fill="url(#g)"/>
  <circle cx="270" cy="40" r="60" fill="#ffffff" fill-opacity="0.08"/>
  <circle cx="40" cy="190" r="50" fill="#ffffff" fill-opacity="0.08"/>
  <text x="160" y="116" text-anchor="middle" dominant-baseline="middle"
    font-family="system-ui, -apple-system, Segoe UI, sans-serif"
    font-size="24" font-weight="700" fill="#ffffff">${escaped}</text>
</svg>`;

  return new NextResponse(svg, {
    headers: {
      "Content-Type": "image/svg+xml",
      "Cache-Control": "public, max-age=86400",
    },
  });
}

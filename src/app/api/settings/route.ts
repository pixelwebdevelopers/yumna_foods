import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { execute } from "@/lib/db";
import { requireApiAdmin, requireApiAuth } from "@/lib/auth";
import { getSettings } from "@/lib/settings";

const updateSettingsSchema = z.object({
  restaurant_name: z.string().trim().min(1).max(120),
  restaurant_address: z.string().trim().max(255),
  restaurant_phone: z.string().trim().max(64),
  receipt_footer: z.string().trim().max(255),
  receipt_paper_width: z.enum(["58", "76", "80", "A5", "A4"]),
  receipt_print_mode: z.enum(["single", "per_item"]),
  currency_symbol: z.string().trim().min(1).max(16),
  tax_percent: z.number().min(0).max(100),
  auto_print: z.boolean(),
  outsider_commission_percent: z.number().min(0).max(100).default(20),
});

export async function GET() {
  const auth = await requireApiAuth();
  if (auth.error) return auth.error;

  try {
    const settings = await getSettings();
    return NextResponse.json({ settings });
  } catch (err) {
    console.error("Get settings error:", err);
    return NextResponse.json({ error: "Failed to load settings" }, { status: 500 });
  }
}

export async function PUT(request: NextRequest) {
  const auth = await requireApiAdmin();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.errors[0]?.message || "Invalid settings" },
        { status: 400 }
      );
    }

    const entries: Array<[string, string]> = [
      ["restaurant_name", parsed.data.restaurant_name],
      ["restaurant_address", parsed.data.restaurant_address],
      ["restaurant_phone", parsed.data.restaurant_phone],
      ["receipt_footer", parsed.data.receipt_footer],
      ["receipt_paper_width", parsed.data.receipt_paper_width],
      ["receipt_print_mode", parsed.data.receipt_print_mode],
      ["currency_symbol", parsed.data.currency_symbol],
      ["tax_percent", String(parsed.data.tax_percent)],
      ["auto_print", String(parsed.data.auto_print)],
      ["outsider_commission_percent", String(parsed.data.outsider_commission_percent)],
    ];

    for (const [key, value] of entries) {
      await execute(
        `INSERT INTO settings (setting_key, setting_value)
         VALUES (?, ?)
         ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
        [key, value]
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json({ error: "Failed to save settings" }, { status: 500 });
  }
}

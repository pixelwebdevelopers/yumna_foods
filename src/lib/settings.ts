import { RowDataPacket } from "mysql2/promise";
import { query } from "./db";
import { getEnv } from "./env";

export type PaperSize = "58" | "76" | "80" | "A5" | "A4";
export type ReceiptPrintMode = "single" | "per_item";

export interface AppSettings {
  restaurant_name: string;
  restaurant_address: string;
  restaurant_phone: string;
  receipt_footer: string;
  receipt_paper_width: PaperSize;
  receipt_print_mode: ReceiptPrintMode;
  currency_symbol: string;
  tax_percent: number;
  auto_print: boolean;
  outsider_commission_percent: number;
}

const VALID_PAPER_SIZES = new Set<PaperSize>(["58", "76", "80", "A5", "A4"]);

export async function getSettings(): Promise<AppSettings> {
  const env = getEnv();
  const rows = await query<RowDataPacket[]>(
    "SELECT setting_key, setting_value FROM settings"
  );
  const map = new Map<string, string>(
    rows.map((r) => [String(r.setting_key), String(r.setting_value)])
  );

  const rawWidth = map.get("receipt_paper_width") as PaperSize | undefined;
  const paperWidth: PaperSize =
    rawWidth && VALID_PAPER_SIZES.has(rawWidth) ? rawWidth : "80";
  const printMode: ReceiptPrintMode =
    map.get("receipt_print_mode") === "per_item" ? "per_item" : "single";
  const taxNum = Number(map.get("tax_percent") ?? "0");
  const outsiderComm = Number(map.get("outsider_commission_percent") ?? "20");

  return {
    restaurant_name: map.get("restaurant_name") || "Yumna Foods",
    restaurant_address: map.get("restaurant_address") || "",
    restaurant_phone: map.get("restaurant_phone") || "",
    receipt_footer: map.get("receipt_footer") || "Thank you for dining with us!",
    receipt_paper_width: paperWidth,
    receipt_print_mode: printMode,
    currency_symbol: map.get("currency_symbol") || env.CURRENCY_SYMBOL || "Rs.",
    tax_percent: Number.isFinite(taxNum) && taxNum >= 0 ? taxNum : 0,
    auto_print: (map.get("auto_print") ?? "true") === "true",
    outsider_commission_percent:
      Number.isFinite(outsiderComm) && outsiderComm >= 0 && outsiderComm <= 100
        ? outsiderComm
        : 20,
  };
}

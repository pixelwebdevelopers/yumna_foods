"use client";

import React from "react";
import { formatMoney } from "@/lib/money";
import type { AppSettings } from "@/lib/settings";

export interface ReceiptOrder {
  id: number;
  order_number: string;
  cashier_name: string;
  customer_name: string | null;
  order_type: "dine_in" | "takeaway";
  is_outsider?: number;
  table_no: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  payment_type: "cash" | "credit";
  amount_paid: number;
  status: "completed" | "cancelled";
  notes: string | null;
  created_at: string;
}

export interface ReceiptSplit {
  customer_id: number;
  customer_name: string;
  amount: number;
}

export interface ReceiptItem {
  id: number;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

interface ReceiptViewProps {
  order: ReceiptOrder;
  items: ReceiptItem[];
  splits?: ReceiptSplit[];
  customerBalance: number | null;
  settings: AppSettings;
  formattedDate: string;
}

function truncateTitle(name: string, maxChars: number): string {
  if (name.length <= maxChars) return name;
  return `${name.slice(0, Math.max(1, maxChars - 1)).trimEnd()}…`;
}

const PAPER_ITEM_LAYOUT: Record<
  AppSettings["receipt_paper_width"],
  { maxNameChars: number; textClass: string; qtyW: string; rateW: string; totalW: string }
> = {
  "58": { maxNameChars: 20, textClass: "text-[10px]", qtyW: "w-7", rateW: "w-12", totalW: "w-14" },
  "76": { maxNameChars: 30, textClass: "text-[11px]", qtyW: "w-8", rateW: "w-14", totalW: "w-16" },
  "80": { maxNameChars: 34, textClass: "text-[11px]", qtyW: "w-8", rateW: "w-16", totalW: "w-16" },
  A5: { maxNameChars: 48, textClass: "text-[12px]", qtyW: "w-10", rateW: "w-20", totalW: "w-24" },
  A4: { maxNameChars: 65, textClass: "text-[13px]", qtyW: "w-12", rateW: "w-24", totalW: "w-28" },
};

export function ReceiptView({
  order,
  items,
  splits = [],
  customerBalance,
  settings,
  formattedDate,
}: ReceiptViewProps) {
  const size = settings.receipt_paper_width;
  const itemLayout = PAPER_ITEM_LAYOUT[size] || PAPER_ITEM_LAYOUT["80"];
  const isSheet = size === "A4" || size === "A5";
  const pageSizeCss =
    size === "A4"
      ? "A4 portrait"
      : size === "A5"
      ? "A5 portrait"
      : `${size}mm auto`;
  const pageMarginCss = isSheet ? "10mm" : "0";
  const wrapperWidth =
    size === "A4" ? "190mm" : size === "A5" ? "128mm" : `${size}mm`;
  const sym = settings.currency_symbol;

  const total = Number(order.total || 0);
  const amountPaid = Number(order.amount_paid || 0);
  const changeDue = order.payment_type === "cash" ? Math.max(0, amountPaid - total) : 0;
  const orderBalanceDue =
    order.payment_type === "credit" ? Math.max(0, total - amountPaid) : 0;

  const slips: Array<{ items: ReceiptItem[]; slipIndex?: number; slipTotal?: number }> =
    settings.receipt_print_mode === "per_item" && items.length > 1
      ? items.map((item, idx) => ({
          items: [item],
          slipIndex: idx + 1,
          slipTotal: items.length,
        }))
      : [{ items }];

  return (
    <>
      <style jsx global>{`
        @page {
          size: ${pageSizeCss};
          margin: ${pageMarginCss};
        }
        @media print {
          .receipt-slip-break {
            page-break-after: always;
            break-after: page;
          }
          .receipt-slip-break:last-child {
            page-break-after: auto;
            break-after: auto;
          }
        }
      `}</style>
      <div className="space-y-6 print:space-y-0">
        {slips.map((slip, sIdx) => (
          <div
            key={sIdx}
            className={`receipt-print-wrapper receipt-slip-break mx-auto bg-white text-black font-mono leading-tight border border-stone-300 shadow-sm ${
              isSheet ? "text-[13px] p-6" : "text-[12px] p-3"
            }`}
            style={{ width: wrapperWidth, maxWidth: "100%" }}
          >
            {/* Header */}
            <div className="text-center border-b border-dashed border-black pb-2 mb-2">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/images/logo.png"
                alt={settings.restaurant_name}
                className="mx-auto h-12 w-auto object-contain grayscale contrast-200 mb-1"
              />
              <div className="text-base font-bold uppercase tracking-wide">
                {settings.restaurant_name}
              </div>
              {settings.restaurant_address && (
                <div className="text-[11px] mt-0.5">{settings.restaurant_address}</div>
              )}
              {settings.restaurant_phone && (
                <div className="text-[11px]">Tel: {settings.restaurant_phone}</div>
              )}
              {slip.slipTotal && (
                <div className="mt-1 font-bold text-[11px] uppercase">
                  Counter Slip {slip.slipIndex} of {slip.slipTotal}
                </div>
              )}
              {order.status === "cancelled" && (
                <div className="mt-1 border border-black py-0.5 font-bold uppercase text-xs">
                  *** CANCELLED ***
                </div>
              )}
            </div>

            {/* Meta */}
            <div className="space-y-0.5 text-[11px] border-b border-dashed border-black pb-2 mb-2">
              <div className="flex justify-between">
                <span>Order #:</span>
                <span className="font-bold">{order.order_number}</span>
              </div>
              <div className="flex justify-between">
                <span>Date:</span>
                <span>{formattedDate}</span>
              </div>
              <div className="flex justify-between">
                <span>Cashier:</span>
                <span>{order.cashier_name}</span>
              </div>
              <div className="flex justify-between">
                <span>Type:</span>
                <span>
                  {order.is_outsider
                    ? "Outsider"
                    : order.order_type === "dine_in"
                    ? `Dine-In${order.table_no ? ` (Table ${order.table_no})` : ""}`
                    : "Takeaway"}
                </span>
              </div>
              {order.customer_name && (
                <div className="flex justify-between">
                  <span>Customer:</span>
                  <span className="font-bold">{order.customer_name}</span>
                </div>
              )}
            </div>

            {/* Items */}
            <div className="border-b border-dashed border-black pb-2 mb-2">
              <div className={`flex items-center justify-between font-bold border-b border-black pb-1 mb-1 ${itemLayout.textClass}`}>
                <span className="flex-1 min-w-0 pr-1">Item</span>
                <span className={`${itemLayout.qtyW} shrink-0 text-right`}>Qty</span>
                <span className={`${itemLayout.rateW} shrink-0 text-right`}>Rate</span>
                <span className={`${itemLayout.totalW} shrink-0 text-right`}>Total</span>
              </div>
              <div className="space-y-1">
                {slip.items.map((item) => (
                  <div key={item.id} className={itemLayout.textClass}>
                    <div className="font-medium truncate">
                      {truncateTitle(item.product_name, itemLayout.maxNameChars)}
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="flex-1 min-w-0" />
                      <span className={`${itemLayout.qtyW} shrink-0 text-right`}>
                        {item.quantity}
                      </span>
                      <span className={`${itemLayout.rateW} shrink-0 text-right`}>
                        {Number(item.unit_price).toFixed(2)}
                      </span>
                      <span className={`${itemLayout.totalW} shrink-0 text-right font-semibold`}>
                        {Number(item.line_total).toFixed(2)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals (full summary on single slip; item total + order ref on split slips) */}
            {!slip.slipTotal ? (
              <>
                <div className="space-y-0.5 text-[11px] border-b border-dashed border-black pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Subtotal:</span>
                    <span>{formatMoney(order.subtotal, sym)}</span>
                  </div>
                  {Number(order.discount) > 0 && (
                    <div className="flex justify-between">
                      <span>Discount:</span>
                      <span>-{formatMoney(order.discount, sym)}</span>
                    </div>
                  )}
                  {Number(order.tax_amount) > 0 && (
                    <div className="flex justify-between">
                      <span>Tax:</span>
                      <span>{formatMoney(order.tax_amount, sym)}</span>
                    </div>
                  )}
                  <div className="flex justify-between text-sm font-bold pt-1 border-t border-black">
                    <span>TOTAL:</span>
                    <span>{formatMoney(order.total, sym)}</span>
                  </div>
                </div>

                {/* Payment */}
                <div className="space-y-0.5 text-[11px] border-b border-dashed border-black pb-2 mb-2">
                  <div className="flex justify-between">
                    <span>Payment:</span>
                    <span className="uppercase font-bold">{order.payment_type}</span>
                  </div>
                  <div className="flex justify-between">
                    <span>Amount Paid:</span>
                    <span>{formatMoney(amountPaid, sym)}</span>
                  </div>
                  {order.payment_type === "cash" && (
                    <div className="flex justify-between font-bold">
                      <span>Change Due:</span>
                      <span>{formatMoney(changeDue, sym)}</span>
                    </div>
                  )}
                  {order.payment_type === "credit" && splits.length > 0 && (
                    <div className="pt-1 space-y-0.5">
                      <div className="font-bold">Split Credit Shares:</div>
                      {splits.map((sp) => (
                        <div key={sp.customer_id} className="flex justify-between">
                          <span>{sp.customer_name}:</span>
                          <span className="font-semibold">
                            {formatMoney(sp.amount, sym)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {order.payment_type === "credit" && splits.length === 0 && (
                    <>
                      <div className="flex justify-between font-bold">
                        <span>Order Balance:</span>
                        <span>{formatMoney(orderBalanceDue, sym)}</span>
                      </div>
                      {customerBalance !== null && (
                        <div className="flex justify-between font-bold">
                          <span>Account Balance:</span>
                          <span>{formatMoney(customerBalance, sym)}</span>
                        </div>
                      )}
                    </>
                  )}
                  {order.notes && (
                    <div className="pt-1 text-[10px] italic">Note: {order.notes}</div>
                  )}
                </div>
              </>
            ) : (
              <div className="space-y-0.5 text-[11px] border-b border-dashed border-black pb-2 mb-2">
                <div className="flex justify-between font-bold">
                  <span>Slip Total:</span>
                  <span>{formatMoney(slip.items[0].line_total, sym)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Order Payment:</span>
                  <span className="uppercase font-bold">{order.payment_type}</span>
                </div>
                {order.notes && (
                  <div className="pt-1 text-[10px] italic">Note: {order.notes}</div>
                )}
              </div>
            )}

            {/* Footer */}
            <div className="text-center text-[11px] pt-1">
              <div>{settings.receipt_footer}</div>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

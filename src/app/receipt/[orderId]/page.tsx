"use client";

import React, { useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Printer, ArrowLeft, Loader2 } from "lucide-react";
import {
  ReceiptItem,
  ReceiptOrder,
  ReceiptSplit,
  ReceiptView,
} from "@/components/ReceiptView";
import type { AppSettings } from "@/lib/settings";

export default function ReceiptPage() {
  const params = useParams<{ orderId: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();

  const [order, setOrder] = useState<ReceiptOrder | null>(null);
  const [items, setItems] = useState<ReceiptItem[]>([]);
  const [splits, setSplits] = useState<ReceiptSplit[]>([]);
  const [customerBalance, setCustomerBalance] = useState<number | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [error, setError] = useState("");
  const [printed, setPrinted] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [orderRes, settingsRes] = await Promise.all([
          fetch(`/api/orders/${params.orderId}`),
          fetch("/api/settings"),
        ]);
        if (!orderRes.ok) {
          const d = await orderRes.json();
          if (active) setError(d.error || "Order not found");
          return;
        }
        const orderData = await orderRes.json();
        const settingsData = await settingsRes.json();
        if (!active) return;
        setOrder(orderData.order);
        setItems(orderData.items);
        setSplits(orderData.splits || []);
        setCustomerBalance(orderData.customerBalance);
        setSettings(settingsData.settings);
      } catch {
        if (active) setError("Failed to load receipt");
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [params.orderId]);

  useEffect(() => {
    if (
      order &&
      settings &&
      !printed &&
      searchParams.get("autoprint") === "1"
    ) {
      setPrinted(true);
      const t = setTimeout(() => {
        window.print();
      }, 250);
      return () => clearTimeout(t);
    }
  }, [order, settings, printed, searchParams]);

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center p-6">
        <p className="text-red-600 font-medium mb-4">{error}</p>
        <button
          onClick={() => router.back()}
          className="rounded-xl bg-stone-900 px-4 py-2 text-sm text-white"
        >
          Go Back
        </button>
      </div>
    );
  }

  if (!order || !settings) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    );
  }

  const formattedDate = new Intl.DateTimeFormat("en-PK", {
    timeZone: "Asia/Karachi",
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).format(new Date(order.created_at));

  return (
    <div className="min-h-screen bg-stone-100 py-6 px-4">
      <div className="no-print max-w-md mx-auto mb-4 flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.push("/pos")}
          className="flex items-center gap-2 rounded-xl border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-700 hover:bg-stone-50"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to POS
        </button>
        <button
          type="button"
          onClick={() => window.print()}
          className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 shadow-sm"
        >
          <Printer className="h-4 w-4" />
          Print Slip
        </button>
      </div>

      <ReceiptView
        order={order}
        items={items}
        splits={splits}
        customerBalance={customerBalance}
        settings={settings}
        formattedDate={formattedDate}
      />
    </div>
  );
}

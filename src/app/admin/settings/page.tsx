"use client";

import React, { useEffect, useState } from "react";
import { Save, Loader2 } from "lucide-react";
import { useToast } from "@/components/ToastProvider";
import type { AppSettings } from "@/lib/settings";

export default function AdminSettingsPage() {
  const toast = useToast();
  const [form, setForm] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    async function load() {
      try {
        const res = await fetch("/api/settings");
        const data = await res.json();
        setForm(data.settings);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await fetch("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to save settings");
        return;
      }
      toast.success("Settings saved");
    } finally {
      setSaving(false);
    }
  }

  if (loading || !form) {
    return (
      <div className="py-24 flex justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-orange-600" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Settings</h1>
        <p className="text-sm text-stone-500">
          Restaurant profile, thermal receipt, and tax configuration
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="rounded-2xl bg-white p-6 border border-stone-200 shadow-sm space-y-4"
      >
        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Restaurant Name
          </label>
          <input
            type="text"
            required
            value={form.restaurant_name}
            onChange={(e) =>
              setForm({ ...form, restaurant_name: e.target.value })
            }
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Address
          </label>
          <input
            type="text"
            value={form.restaurant_address}
            onChange={(e) =>
              setForm({ ...form, restaurant_address: e.target.value })
            }
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Phone
            </label>
            <input
              type="text"
              value={form.restaurant_phone}
              onChange={(e) =>
                setForm({ ...form, restaurant_phone: e.target.value })
              }
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Currency Symbol
            </label>
            <input
              type="text"
              required
              value={form.currency_symbol}
              onChange={(e) =>
                setForm({ ...form, currency_symbol: e.target.value })
              }
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Receipt Paper Size
            </label>
            <select
              value={form.receipt_paper_width}
              onChange={(e) =>
                setForm({
                  ...form,
                  receipt_paper_width: e.target.value as AppSettings["receipt_paper_width"],
                })
              }
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            >
              <option value="80">80mm — Standard Thermal Roll (Most Common)</option>
              <option value="58">58mm — Compact / Bluetooth Thermal Roll</option>
              <option value="76">76mm — Dot-Matrix / Impact Printer Roll</option>
              <option value="A5">A5 — Half-Sheet Laser/Inkjet (148 × 210mm)</option>
              <option value="A4">A4 — Full-Sheet Laser/Inkjet (210 × 297mm)</option>
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-stone-700 mb-1">
              Tax Percent (%)
            </label>
            <input
              type="number"
              min="0"
              max="100"
              step="0.01"
              value={form.tax_percent}
              onChange={(e) =>
                setForm({ ...form, tax_percent: Number(e.target.value || 0) })
              }
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Outsider Commission (%)
          </label>
          <input
            type="number"
            min="0"
            max="100"
            step="0.5"
            value={form.outsider_commission_percent}
            onChange={(e) =>
              setForm({
                ...form,
                outsider_commission_percent: Number(e.target.value || 0),
              })
            }
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
          <p className="mt-1 text-xs text-stone-500">
            Default 20%. Applied to new Outsider orders (e.g. 15%, 20%, 25%).
          </p>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Slip Print Mode
          </label>
          <select
            value={form.receipt_print_mode}
            onChange={(e) =>
              setForm({
                ...form,
                receipt_print_mode:
                  e.target.value === "per_item" ? "per_item" : "single",
              })
            }
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          >
            <option value="single">All items in one receipt (Single Slip)</option>
            <option value="per_item">
              Separate slip for each order item (Counter / Kitchen Split)
            </option>
          </select>
        </div>

        <div>
          <label className="block text-sm font-medium text-stone-700 mb-1">
            Receipt Footer Text
          </label>
          <input
            type="text"
            value={form.receipt_footer}
            onChange={(e) =>
              setForm({ ...form, receipt_footer: e.target.value })
            }
            className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
          />
        </div>

        <label className="flex items-center gap-2.5 text-sm font-medium text-stone-700 pt-1">
          <input
            type="checkbox"
            checked={form.auto_print}
            onChange={(e) => setForm({ ...form, auto_print: e.target.checked })}
            className="h-4 w-4 rounded border-stone-300 text-orange-600"
          />
          Auto-trigger print dialog immediately after completing an order
        </label>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="flex items-center gap-2 rounded-xl bg-orange-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-orange-700 disabled:opacity-50"
          >
            {saving ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Save className="h-4 w-4" />
            )}
            Save Settings
          </button>
        </div>
      </form>
    </div>
  );
}

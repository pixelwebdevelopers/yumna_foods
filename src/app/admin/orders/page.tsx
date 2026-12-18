"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Search, Eye, Printer, Ban, Trash2, X, Loader2 } from "lucide-react";
import { formatMoney } from "@/lib/money";
import { useToast } from "@/components/ToastProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface OrderRow {
  id: number;
  order_number: string;
  cashier_name: string;
  customer_name: string | null;
  order_type: string;
  table_no: string | null;
  subtotal: number;
  discount: number;
  tax_amount: number;
  total: number;
  payment_type: string;
  amount_paid: number;
  status: "completed" | "cancelled";
  cancel_reason: string | null;
  created_at: string;
}

interface OrderItem {
  id: number;
  product_name: string;
  unit_price: number;
  quantity: number;
  line_total: number;
}

export default function AdminOrdersPage() {
  const toast = useToast();
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [sym, setSym] = useState("Rs.");
  const [loading, setLoading] = useState(true);

  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [paymentType, setPaymentType] = useState("");
  const [status, setStatus] = useState("");
  const [customerId, setCustomerId] = useState("");
  const [userId, setUserId] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const pageSize = 25;
  const [customers, setCustomers] = useState<Array<{ id: number; name: string }>>([]);
  const [users, setUsers] = useState<Array<{ id: number; full_name: string }>>([]);

  // Detail Modal
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Cancel Modal
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelling, setCancelling] = useState(false);

  // Delete Confirm
  const [deleteTarget, setDeleteTarget] = useState<OrderRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  async function loadOrders(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      params.set("page", String(targetPage));
      params.set("pageSize", String(pageSize));
      if (from) params.set("from", from);
      if (to) params.set("to", to);
      if (paymentType) params.set("paymentType", paymentType);
      if (status) params.set("status", status);
      if (customerId) params.set("customerId", customerId);
      if (userId) params.set("userId", userId);
      if (q.trim()) params.set("q", q.trim());

      const [oRes, sRes] = await Promise.all([
        fetch(`/api/orders?${params.toString()}`),
        fetch("/api/settings"),
      ]);
      const oData = await oRes.json();
      const sData = await sRes.json();
      setOrders(oData.orders || []);
      if (oData.pagination) {
        setPage(oData.pagination.page);
        setTotal(oData.pagination.total);
        setTotalPages(oData.pagination.totalPages);
      }
      if (sData.settings?.currency_symbol) setSym(sData.settings.currency_symbol);
    } catch {
      toast.error("Failed to load orders");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadOrders();
    Promise.all([fetch("/api/customers"), fetch("/api/users")])
      .then(async ([cRes, uRes]) => {
        if (cRes.ok) {
          const cData = await cRes.json();
          setCustomers(cData.customers || []);
        }
        if (uRes.ok) {
          const uData = await uRes.json();
          setUsers(uData.users || []);
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function openDetail(order: OrderRow) {
    setSelectedOrder(order);
    setLoadingDetail(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`);
      const data = await res.json();
      setOrderItems(data.items || []);
    } finally {
      setLoadingDetail(false);
    }
  }

  async function handleCancelOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) return;
    setCancelling(true);
    try {
      const res = await fetch(`/api/orders/${cancelTarget.id}/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: cancelReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to cancel order");
        return;
      }
      toast.success(`Order ${cancelTarget.order_number} cancelled`);
      setCancelTarget(null);
      setCancelReason("");
      setSelectedOrder(null);
      await loadOrders();
    } finally {
      setCancelling(false);
    }
  }

  async function handleDeleteOrder() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/orders/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to delete order");
        return;
      }
      toast.success(`Order ${deleteTarget.order_number} deleted`);
      setDeleteTarget(null);
      setSelectedOrder(null);
      await loadOrders();
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-stone-900">Orders &amp; Sales</h1>
        <p className="text-sm text-stone-500">
          Search, inspect, reprint, or cancel orders
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 border border-stone-200 shadow-sm grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
          <input
            type="text"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Order # or customer..."
            className="w-full rounded-xl border border-stone-300 pl-9 pr-3 py-2 text-sm"
          />
        </div>
        <input
          type="date"
          value={from}
          onChange={(e) => setFrom(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
        <input
          type="date"
          value={to}
          onChange={(e) => setTo(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        />
        <select
          value={paymentType}
          onChange={(e) => setPaymentType(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">All Payments</option>
          <option value="cash">Cash</option>
          <option value="credit">Credit</option>
        </select>
        <select
          value={customerId}
          onChange={(e) => setCustomerId(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">All Customers</option>
          {customers.map((c) => (
            <option key={c.id} value={String(c.id)}>
              {c.name}
            </option>
          ))}
        </select>
        <select
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">All Cashiers</option>
          {users.map((u) => (
            <option key={u.id} value={String(u.id)}>
              {u.full_name}
            </option>
          ))}
        </select>
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded-xl border border-stone-300 px-3 py-2 text-sm"
        >
          <option value="">All Status</option>
          <option value="completed">Completed</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <button
          type="button"
          onClick={() => loadOrders(1)}
          className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700"
        >
          Apply Filters
        </button>
      </div>

      {/* Table */}
      <div className="rounded-2xl bg-white border border-stone-200 shadow-sm overflow-hidden">
        {loading ? (
          <div className="p-12 flex justify-center">
            <Loader2 className="h-7 w-7 animate-spin text-orange-600" />
          </div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-sm text-stone-500">
            No orders match the selected filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-stone-50 border-b border-stone-200 text-xs uppercase text-stone-500">
                <tr>
                  <th className="px-4 py-3">Order #</th>
                  <th className="px-4 py-3">Date &amp; Time</th>
                  <th className="px-4 py-3">Cashier</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-4 py-3">Total</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((o) => (
                  <tr key={o.id} className="hover:bg-stone-50/70">
                    <td className="px-4 py-3 font-bold text-stone-900">
                      {o.order_number}
                    </td>
                    <td className="px-4 py-3 text-stone-600 whitespace-nowrap">
                      {new Date(o.created_at).toLocaleString("en-PK", {
                        timeZone: "Asia/Karachi",
                        dateStyle: "short",
                        timeStyle: "short",
                      })}
                    </td>
                    <td className="px-4 py-3 text-stone-700">{o.cashier_name}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold uppercase ${
                          o.payment_type === "cash"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-orange-100 text-orange-800"
                        }`}
                      >
                        {o.payment_type}
                      </span>
                      {o.customer_name && (
                        <span className="ml-1.5 text-xs text-stone-500">
                          ({o.customer_name})
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-bold text-stone-900">
                      {formatMoney(o.total, sym)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-xs font-semibold uppercase ${
                          o.status === "completed"
                            ? "bg-stone-100 text-stone-700"
                            : "bg-red-100 text-red-700"
                        }`}
                      >
                        {o.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right space-x-2 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openDetail(o)}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        View
                      </button>
                      <Link
                        href={`/receipt/${o.id}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                      >
                        <Printer className="h-3.5 w-3.5" />
                        Slip
                      </Link>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(o)}
                        className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {!loading && total > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200 bg-stone-50 px-4 py-3 text-xs text-stone-600">
            <div>
              Showing{" "}
              <strong className="text-stone-900">
                {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, total)}
              </strong>{" "}
              of <strong className="text-stone-900">{total}</strong> orders
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => loadOrders(page - 1)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
              >
                Previous
              </button>
              <span className="font-medium text-stone-700">
                Page {page} of {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => loadOrders(page + 1)}
                className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 font-semibold text-stone-700 hover:bg-stone-100 disabled:opacity-40"
              >
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Order Detail Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-stone-900">
                  Order {selectedOrder.order_number}
                </h3>
                <p className="text-xs text-stone-500">
                  Cashier: {selectedOrder.cashier_name} •{" "}
                  {selectedOrder.order_type === "dine_in"
                    ? `Dine-In${selectedOrder.table_no ? ` (Table ${selectedOrder.table_no})` : ""}`
                    : "Takeaway"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {selectedOrder.status === "cancelled" && (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs text-red-700">
                <strong>Cancelled:</strong> {selectedOrder.cancel_reason || "No reason"}
              </div>
            )}

            {loadingDetail ? (
              <div className="py-8 flex justify-center">
                <Loader2 className="h-6 w-6 animate-spin text-orange-600" />
              </div>
            ) : (
              <div className="border border-stone-200 rounded-2xl divide-y divide-stone-100">
                {orderItems.map((it) => (
                  <div
                    key={it.id}
                    className="flex items-center justify-between px-4 py-2.5 text-sm"
                  >
                    <div>
                      <div className="font-medium text-stone-900">
                        {it.product_name}
                      </div>
                      <div className="text-xs text-stone-500">
                        {it.quantity} × {formatMoney(it.unit_price, sym)}
                      </div>
                    </div>
                    <div className="font-bold text-stone-900">
                      {formatMoney(it.line_total, sym)}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-2xl bg-stone-50 p-4 space-y-1 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatMoney(selectedOrder.subtotal, sym)}</span>
              </div>
              {Number(selectedOrder.discount) > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Discount</span>
                  <span>-{formatMoney(selectedOrder.discount, sym)}</span>
                </div>
              )}
              {Number(selectedOrder.tax_amount) > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Tax</span>
                  <span>{formatMoney(selectedOrder.tax_amount, sym)}</span>
                </div>
              )}
              <div className="flex justify-between font-bold text-base text-stone-900 pt-1 border-t border-stone-200">
                <span>Total</span>
                <span>{formatMoney(selectedOrder.total, sym)}</span>
              </div>
              <div className="flex justify-between text-xs text-stone-500 pt-1">
                <span>Payment ({selectedOrder.payment_type.toUpperCase()})</span>
                <span>Paid: {formatMoney(selectedOrder.amount_paid, sym)}</span>
              </div>
            </div>

            <div className="flex justify-between gap-3 pt-1">
              {selectedOrder.status === "completed" ? (
                <button
                  type="button"
                  onClick={() => setCancelTarget(selectedOrder)}
                  className="flex items-center gap-1.5 rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  <Ban className="h-4 w-4" />
                  Cancel Order
                </button>
              ) : (
                <div />
              )}
              <Link
                href={`/receipt/${selectedOrder.id}`}
                className="flex items-center gap-1.5 rounded-xl bg-stone-900 px-4 py-2 text-sm font-semibold text-white hover:bg-stone-800"
              >
                <Printer className="h-4 w-4" />
                Reprint Slip
              </Link>
            </div>
          </div>
        </div>
      )}

      {/* Cancel Reason Modal */}
      {cancelTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <form
            onSubmit={handleCancelOrder}
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl space-y-4"
          >
            <h3 className="text-lg font-bold text-stone-900">
              Cancel Order {cancelTarget.order_number}?
            </h3>
            <p className="text-xs text-stone-600">
              If this was a credit order, the customer&apos;s ledger balance will be
              automatically reversed.
            </p>
            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1">
                Cancellation Reason *
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g., Customer changed mind / Wrong entry"
                className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="rounded-xl border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700"
              >
                Keep Order
              </button>
              <button
                type="submit"
                disabled={cancelling}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {cancelling ? "Cancelling..." : "Confirm Cancel"}
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={`Delete Order ${deleteTarget?.order_number || ""}?`}
        message="This will permanently delete the order, its items, and any associated credit ledger entries."
        confirmLabel="Delete Order"
        destructive
        loading={deleting}
        onConfirm={handleDeleteOrder}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}

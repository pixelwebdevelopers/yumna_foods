"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Search,
  X,
  Plus,
  Minus,
  Trash2,
  Banknote,
  CreditCard,
  LogOut,
  ClipboardList,
  ShieldCheck,
  KeyRound,
  UserPlus,
  Loader2,
  ShoppingBag,
} from "lucide-react";
import { formatMoney, toCents, fromCents } from "@/lib/money";
import type { AppSettings } from "@/lib/settings";
import { useToast } from "@/components/ToastProvider";
import { ConfirmDialog } from "@/components/ConfirmDialog";

interface Category {
  id: number;
  name: string;
  sort_order: number;
}

interface Product {
  id: number;
  category_id: number | null;
  name: string;
  price: number;
  image_path: string | null;
}

interface CartItem {
  product: Product;
  quantity: number;
}

interface Customer {
  id: number;
  name: string;
  phone: string;
  balance: number;
}

interface SessionUser {
  userId: number;
  username: string;
  fullName: string;
  role: "admin" | "cashier";
}

export default function PosPage() {
  const router = useRouter();
  const toast = useToast();
  const searchRef = useRef<HTMLInputElement>(null);

  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<SessionUser | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [settings, setSettings] = useState<AppSettings | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | "all">("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orderType, setOrderType] = useState<"dine_in" | "takeaway">("dine_in");
  const [isOutsider, setIsOutsider] = useState(false);
  const [tableNo, setTableNo] = useState("");
  const [discountInput, setDiscountInput] = useState("");
  const [notes, setNotes] = useState("");

  const [confirmClearOpen, setConfirmClearOpen] = useState(false);
  const [mobileView, setMobileView] = useState<"menu" | "cart">("menu");

  // Payment modals
  const [paymentModal, setPaymentModal] = useState<"cash" | "credit" | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Cash state
  const [cashReceivedInput, setCashReceivedInput] = useState("");

  // Credit state
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [creditPaidNowInput, setCreditPaidNowInput] = useState("0");
  const [splitMode, setSplitMode] = useState(false);
  const [splitRows, setSplitRows] = useState<Array<{ customer: Customer; amount: string }>>([]);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [newCustName, setNewCustName] = useState("");
  const [newCustPhone, setNewCustPhone] = useState("");
  const [creatingCustomer, setCreatingCustomer] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/pos/init");
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        const data = await res.json();
        if (!active) return;
        setUser(data.user);
        setCategories(data.categories || []);
        setProducts(data.products || []);
        setSettings(data.settings);
      } catch {
        toast.error("Failed to load POS menu");
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [router, toast]);

  // Keyboard shortcut: '/' focuses search box
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (
        e.key === "/" &&
        document.activeElement?.tagName !== "INPUT" &&
        document.activeElement?.tagName !== "TEXTAREA"
      ) {
        e.preventDefault();
        searchRef.current?.focus();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const sym = settings?.currency_symbol || "Rs.";
  const taxPercent = settings?.tax_percent || 0;

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      const matchesCat =
        selectedCategoryId === "all" || p.category_id === selectedCategoryId;
      const matchesSearch = !q || p.name.toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [products, selectedCategoryId, searchQuery]);

  const cartMap = useMemo(() => {
    const m = new Map<number, number>();
    for (const item of cart) m.set(item.product.id, item.quantity);
    return m;
  }, [cart]);

  // Exact integer-cent totals
  const subtotalCents = useMemo(() => {
    return cart.reduce(
      (sum, item) => sum + toCents(item.product.price) * item.quantity,
      0
    );
  }, [cart]);

  const discountCents = useMemo(() => {
    const raw = toCents(discountInput || 0);
    return Math.max(0, Math.min(raw, subtotalCents));
  }, [discountInput, subtotalCents]);

  const taxCents = useMemo(() => {
    const taxable = subtotalCents - discountCents;
    return Math.round((taxable * taxPercent) / 100);
  }, [subtotalCents, discountCents, taxPercent]);

  const totalCents = subtotalCents - discountCents + taxCents;
  const totalAmount = fromCents(totalCents);

  function addToCart(product: Product) {
    setCart((prev) => {
      const existing = prev.find((i) => i.product.id === product.id);
      if (existing) {
        return prev.map((i) =>
          i.product.id === product.id ? { ...i, quantity: i.quantity + 1 } : i
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  }

  function updateQty(productId: number, delta: number) {
    setCart((prev) =>
      prev
        .map((i) =>
          i.product.id === productId ? { ...i, quantity: i.quantity + delta } : i
        )
        .filter((i) => i.quantity > 0)
    );
  }

  function removeItem(productId: number) {
    setCart((prev) => prev.filter((i) => i.product.id !== productId));
  }

  function clearCart() {
    setCart([]);
    setDiscountInput("");
    setTableNo("");
    setNotes("");
    setIsOutsider(false);
    setOrderType("dine_in");
    setConfirmClearOpen(false);
    setMobileView("menu");
  }

  async function openCashModal() {
    if (cart.length === 0) return;
    setCashReceivedInput(String(totalAmount));
    setPaymentModal("cash");
  }

  async function openCreditModal() {
    if (cart.length === 0) return;
    setCreditPaidNowInput("0");
    setCustomerSearch("");
    setSelectedCustomerId(null);
    setSplitMode(false);
    setSplitRows([]);
    setShowNewCustomer(false);
    setPaymentModal("credit");
    try {
      const res = await fetch("/api/customers");
      if (res.ok) {
        const data = await res.json();
        setCustomers(data.customers || []);
      }
    } catch {
      toast.error("Failed to load customers");
    }
  }

  async function handleCreateInlineCustomer(e: React.FormEvent) {
    e.preventDefault();
    if (!newCustName.trim()) return;
    setCreatingCustomer(true);
    try {
      const res = await fetch("/api/customers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newCustName.trim(),
          phone: newCustPhone.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to create customer");
        return;
      }
      const created: Customer = data.customer;
      setCustomers((prev) => [created, ...prev]);
      if (splitMode) {
        setSplitRows((prev) => [...prev, { customer: created, amount: "" }]);
      } else {
        setSelectedCustomerId(created.id);
      }
      setShowNewCustomer(false);
      setNewCustName("");
      setNewCustPhone("");
      toast.success(`Customer "${created.name}" added`);
    } catch {
      toast.error("Failed to create customer");
    } finally {
      setCreatingCustomer(false);
    }
  }

  async function submitOrder(type: "cash" | "credit", shouldPrint: boolean) {
    if (cart.length === 0 || submitting) return;

    const amountPaid =
      type === "cash"
        ? Number(cashReceivedInput || 0)
        : Number(creditPaidNowInput || 0);

    if (type === "cash" && toCents(amountPaid) < totalCents) {
      toast.error("Amount received cannot be less than total");
      return;
    }
    if (type === "credit") {
      if (splitMode) {
        if (splitRows.length < 2) {
          toast.error("Select at least 2 customers to split the bill");
          return;
        }
        const splitSumCents = splitRows.reduce((s, r) => s + toCents(r.amount || 0), 0);
        if (splitRows.some((r) => toCents(r.amount || 0) <= 0)) {
          toast.error("Every split customer must have an amount greater than 0");
          return;
        }
        if (splitSumCents !== totalCents) {
          toast.error("Split amounts must equal the order total");
          return;
        }
      } else {
        if (!selectedCustomerId) {
          toast.error("Please select a customer");
          return;
        }
        if (toCents(amountPaid) > totalCents || amountPaid < 0) {
          toast.error("Amount paid now must be between 0 and total");
          return;
        }
      }
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
          orderType,
          isOutsider,
          tableNo: orderType === "dine_in" && !isOutsider ? tableNo.trim() || null : null,
          discount: fromCents(discountCents),
          paymentType: type,
          amountPaid: splitMode ? 0 : amountPaid,
          customerId: type === "credit" && !splitMode ? selectedCustomerId : null,
          creditSplits:
            type === "credit" && splitMode
              ? splitRows.map((r) => ({
                  customerId: r.customer.id,
                  amount: fromCents(toCents(r.amount || 0)),
                }))
              : null,
          notes: notes.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to place order");
        setSubmitting(false);
        return;
      }

      toast.success(`Order ${data.orderNumber} completed`);
      clearCart();
      setPaymentModal(null);
      setSubmitting(false);
      if (shouldPrint) {
        router.push(`/receipt/${data.orderId}?autoprint=1`);
      }
    } catch {
      toast.error("Network error placing order");
      setSubmitting(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
  }

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  const cashReceivedCents = toCents(cashReceivedInput || 0);
  const changeDueCents = Math.max(0, cashReceivedCents - totalCents);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-stone-50">
        <Loader2 className="h-9 w-9 animate-spin text-orange-600" />
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col bg-stone-100 overflow-hidden">
      {/* Top Bar */}
      <header className="shrink-0 bg-white border-b border-stone-200 px-4 py-2 flex items-center justify-between gap-3">
        <div className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/images/logo.png"
            alt={settings?.restaurant_name || "Yumna Foods"}
            className="h-14 w-auto object-contain shrink-0"
          />
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/orders"
            className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50"
          >
            <ClipboardList className="h-4 w-4" />
            <span className="hidden sm:inline">Today&apos;s Orders</span>
          </Link>
          {user?.role === "admin" && (
            <Link
              href="/admin"
              className="flex items-center gap-1.5 rounded-xl border border-orange-200 bg-orange-50 px-3 py-2 text-sm font-semibold text-orange-700 hover:bg-orange-100"
            >
              <ShieldCheck className="h-4 w-4" />
              <span className="hidden sm:inline">Admin</span>
            </Link>
          )}
          <Link
            href="/account/password"
            title="Change Password"
            className="flex items-center justify-center rounded-xl border border-stone-200 bg-white p-2 text-stone-600 hover:bg-stone-50"
          >
            <KeyRound className="h-4 w-4" />
          </Link>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">Logout</span>
          </button>
        </div>
      </header>

      {/* Main Split Layout (Desktop/Tablet) / Tabbed View (Mobile) */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Search, Categories & Product Grid */}
        <div
          className={`flex-1 flex-col overflow-hidden p-3 sm:p-4 gap-3 ${
            mobileView === "cart" ? "hidden lg:flex" : "flex"
          }`}
        >
          {/* Search + Category Chips */}
          <div className="shrink-0 space-y-2.5">
            <div className="relative">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-5 w-5 text-stone-400" />
              <input
                ref={searchRef}
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search menu items... (Press / to focus)"
                className="w-full rounded-2xl border border-stone-300 bg-white pl-11 pr-10 py-3 text-base text-stone-900 placeholder-stone-400 shadow-sm focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-500/20"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery("");
                    searchRef.current?.focus();
                  }}
                  className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-stone-400 hover:bg-stone-100 hover:text-stone-700"
                  aria-label="Clear search"
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedCategoryId("all")}
                className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                  selectedCategoryId === "all"
                    ? "bg-orange-600 text-white shadow-sm"
                    : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
                }`}
              >
                All Items
              </button>
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategoryId(cat.id)}
                  className={`shrink-0 rounded-xl px-4 py-2 text-sm font-semibold transition ${
                    selectedCategoryId === cat.id
                      ? "bg-orange-600 text-white shadow-sm"
                      : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
                  }`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          </div>

          {/* Product Grid */}
          <div className="flex-1 overflow-y-auto pr-1">
            {filteredProducts.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-stone-400">
                <ShoppingBag className="h-12 w-12 mb-2 opacity-40" />
                <p className="text-sm font-medium">No matching products found</p>
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-3">
                {filteredProducts.map((product) => {
                  const qtyInCart = cartMap.get(product.id) || 0;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      onClick={() => addToCart(product)}
                      className={`group relative flex flex-col overflow-hidden rounded-2xl bg-white border text-left shadow-sm transition active:scale-[0.97] hover:shadow-md ${
                        qtyInCart > 0
                          ? "border-orange-500 ring-2 ring-orange-500/20"
                          : "border-stone-200"
                      }`}
                    >
                      <div className="relative h-28 w-full bg-stone-100 overflow-hidden">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={
                            product.image_path ||
                            `/api/placeholder?label=${encodeURIComponent(
                              product.name.slice(0, 14)
                            )}`
                          }
                          alt={product.name}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-200"
                        />
                        {qtyInCart > 0 && (
                          <span className="absolute top-2 right-2 flex h-7 min-w-[28px] items-center justify-center rounded-full bg-orange-600 px-2 text-xs font-bold text-white shadow">
                            {qtyInCart}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 flex flex-col justify-between p-2.5">
                        <div className="text-sm font-semibold text-stone-900 line-clamp-2 leading-snug">
                          {product.name}
                        </div>
                        <div className="mt-1.5 text-sm font-bold text-orange-600">
                          {formatMoney(product.price, sym)}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Mobile Sticky Cart Summary Bar */}
          <div className="lg:hidden shrink-0 pt-1">
            <button
              type="button"
              onClick={() => setMobileView("cart")}
              className="w-full flex items-center justify-between rounded-2xl bg-stone-900 px-4 py-3.5 text-white shadow-lg active:scale-[0.99]"
            >
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-orange-400" />
                <span className="text-sm font-bold">
                  View Cart ({cart.reduce((s, i) => s + i.quantity, 0)})
                </span>
              </div>
              <span className="text-base font-extrabold text-orange-400">
                {formatMoney(totalAmount, sym)}
              </span>
            </button>
          </div>
        </div>

        {/* Right: Cart Panel */}
        <aside
          className={`w-full lg:w-[390px] xl:w-[420px] shrink-0 bg-white border-t lg:border-t-0 lg:border-l border-stone-200 flex-col flex-1 lg:flex-initial overflow-hidden ${
            mobileView === "cart" ? "flex" : "hidden lg:flex"
          }`}
        >
          {/* Cart Header */}
          <div className="shrink-0 px-4 py-3 border-b border-stone-200 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setMobileView("menu")}
                className="lg:hidden rounded-xl border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
              >
                ← Menu
              </button>
              <h2 className="text-base font-bold text-stone-900">Current Order</h2>
              <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-bold text-orange-700">
                {cart.reduce((s, i) => s + i.quantity, 0)} items
              </span>
            </div>
            {cart.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmClearOpen(true)}
                className="text-xs font-semibold text-red-600 hover:text-red-700 px-2 py-1 rounded-lg hover:bg-red-50"
              >
                Clear Cart
              </button>
            )}
          </div>

          {/* Order Type & Table */}
          <div className="shrink-0 px-4 py-2.5 border-b border-stone-100 bg-stone-50/70 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => {
                  setOrderType("dine_in");
                  setIsOutsider(false);
                }}
                className={`rounded-xl py-2 text-xs font-bold border transition ${
                  orderType === "dine_in" && !isOutsider
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-700 border-stone-200"
                }`}
              >
                Dine-In
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType("takeaway");
                  setIsOutsider(false);
                }}
                className={`rounded-xl py-2 text-xs font-bold border transition ${
                  orderType === "takeaway" && !isOutsider
                    ? "bg-stone-900 text-white border-stone-900"
                    : "bg-white text-stone-700 border-stone-200"
                }`}
              >
                Takeaway
              </button>
              <button
                type="button"
                onClick={() => {
                  setOrderType("takeaway");
                  setIsOutsider(true);
                }}
                className={`rounded-xl py-2 text-xs font-bold border transition ${
                  isOutsider
                    ? "bg-orange-600 text-white border-orange-600"
                    : "bg-white text-stone-700 border-stone-200"
                }`}
              >
                Outsider
              </button>
            </div>
            <div className="flex gap-2">
              {orderType === "dine_in" && !isOutsider && (
                <input
                  type="text"
                  value={tableNo}
                  onChange={(e) => setTableNo(e.target.value)}
                  placeholder="Table #"
                  className="w-24 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
                />
              )}
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Order note (optional)"
                className="flex-1 rounded-xl border border-stone-200 bg-white px-3 py-1.5 text-xs focus:border-orange-500 focus:outline-none"
              />
            </div>
          </div>

          {/* Cart Items */}
          <div className="flex-1 overflow-y-auto px-4 py-2 divide-y divide-stone-100">
            {cart.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-stone-400 py-8">
                <p className="text-sm">Tap products to add to order</p>
              </div>
            ) : (
              cart.map((item) => {
                const lineTotal = fromCents(
                  toCents(item.product.price) * item.quantity
                );
                return (
                  <div
                    key={item.product.id}
                    className="py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-stone-900 truncate">
                        {item.product.name}
                      </div>
                      <div className="text-xs text-stone-500">
                        {formatMoney(item.product.price, sym)} each
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, -1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                        aria-label="Decrease quantity"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </button>
                      <span className="w-7 text-center text-sm font-bold text-stone-900">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQty(item.product.id, 1)}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-stone-200 bg-stone-50 text-stone-700 hover:bg-stone-100"
                        aria-label="Increase quantity"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="w-20 text-right text-sm font-bold text-stone-900">
                      {formatMoney(lineTotal, sym)}
                    </div>

                    <button
                      type="button"
                      onClick={() => removeItem(item.product.id)}
                      className="p-1.5 text-stone-400 hover:text-red-600"
                      aria-label="Remove item"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>

          {/* Totals & Pay Actions */}
          <div className="shrink-0 border-t border-stone-200 bg-stone-50 p-4 space-y-3">
            <div className="space-y-1.5 text-sm">
              <div className="flex justify-between text-stone-600">
                <span>Subtotal</span>
                <span>{formatMoney(fromCents(subtotalCents), sym)}</span>
              </div>
              <div className="flex items-center justify-between text-stone-600">
                <span>Discount ({sym})</span>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value)}
                  placeholder="0"
                  className="w-24 rounded-lg border border-stone-300 bg-white px-2.5 py-1 text-right text-sm font-medium focus:border-orange-500 focus:outline-none"
                />
              </div>
              {taxPercent > 0 && (
                <div className="flex justify-between text-stone-600">
                  <span>Tax ({taxPercent}%)</span>
                  <span>{formatMoney(fromCents(taxCents), sym)}</span>
                </div>
              )}
              <div className="flex justify-between text-lg font-extrabold text-stone-900 pt-1.5 border-t border-stone-200">
                <span>Total</span>
                <span className="text-orange-600">{formatMoney(totalAmount, sym)}</span>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={openCashModal}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-base font-bold text-white shadow-sm hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-40"
              >
                <Banknote className="h-5 w-5" />
                Cash
              </button>
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={openCreditModal}
                className="flex items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-base font-bold text-white shadow-sm hover:bg-orange-700 active:scale-[0.98] disabled:opacity-40"
              >
                <CreditCard className="h-5 w-5" />
                Credit
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Clear Cart Confirm */}
      <ConfirmDialog
        open={confirmClearOpen}
        title="Clear Cart?"
        message="Remove all items from the current order?"
        confirmLabel="Clear Cart"
        destructive
        onConfirm={clearCart}
        onCancel={() => setConfirmClearOpen(false)}
      />

      {/* Cash Payment Modal */}
      {paymentModal === "cash" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitOrder("cash", true);
            }}
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl space-y-5"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">Cash Payment</h3>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-2xl bg-stone-50 p-4 text-center border border-stone-200">
              <div className="text-xs font-medium uppercase text-stone-500">
                Total Payable
              </div>
              <div className="text-3xl font-extrabold text-stone-900 mt-1">
                {formatMoney(totalAmount, sym)}
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-stone-700 mb-1.5">
                Amount Received ({sym})
              </label>
              <input
                type="number"
                min={totalAmount}
                step="1"
                autoFocus
                value={cashReceivedInput}
                onChange={(e) => setCashReceivedInput(e.target.value)}
                className="w-full rounded-xl border border-stone-300 px-4 py-3 text-xl font-bold text-stone-900 focus:border-emerald-500 focus:outline-none"
              />
              <div className="mt-2 flex flex-wrap gap-2">
                {[totalAmount, 500, 1000, 2000, 5000].map((preset, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setCashReceivedInput(String(preset))}
                    className="rounded-xl border border-stone-200 bg-stone-50 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-100"
                  >
                    {idx === 0 ? "Exact" : `${sym} ${preset}`}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3">
              <span className="text-sm font-semibold text-emerald-900">Change Due</span>
              <span className="text-xl font-extrabold text-emerald-700">
                {formatMoney(fromCents(changeDueCents), sym)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={submitting || cashReceivedCents < totalCents}
                onClick={() => submitOrder("cash", false)}
                className="flex items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white py-3.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirm
              </button>
              <button
                type="submit"
                disabled={submitting || cashReceivedCents < totalCents}
                className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3.5 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirm &amp; Print
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Credit Payment Modal */}
      {paymentModal === "credit" && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white p-6 shadow-2xl space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-xl font-bold text-stone-900">Credit Sale</h3>
              <button
                type="button"
                onClick={() => setPaymentModal(null)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex items-center justify-between rounded-2xl bg-orange-50 border border-orange-200 px-4 py-3">
              <span className="text-sm font-medium text-orange-900">Order Total</span>
              <span className="text-xl font-extrabold text-orange-700">
                {formatMoney(totalAmount, sym)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl bg-stone-100 p-1">
              <button
                type="button"
                onClick={() => setSplitMode(false)}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  !splitMode ? "bg-white text-stone-900 shadow-sm" : "text-stone-600"
                }`}
              >
                Single Customer
              </button>
              <button
                type="button"
                onClick={() => setSplitMode(true)}
                className={`rounded-lg py-2 text-xs font-bold transition ${
                  splitMode ? "bg-orange-600 text-white shadow-sm" : "text-stone-600"
                }`}
              >
                Split Between Customers
              </button>
            </div>

            {!showNewCustomer ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-sm font-medium text-stone-700">
                    {splitMode ? "Add Customers to Split" : "Select Customer"}
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomer(true)}
                    className="flex items-center gap-1 text-xs font-semibold text-orange-600 hover:text-orange-700"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    New Customer
                  </button>
                </div>
                <input
                  type="text"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Search customer by name or phone..."
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-orange-500 focus:outline-none"
                />
                <div className="max-h-36 overflow-y-auto rounded-xl border border-stone-200 divide-y divide-stone-100">
                  {filteredCustomers.length === 0 ? (
                    <div className="p-3 text-center text-xs text-stone-400">
                      No customers found. Click &quot;New Customer&quot; to add one.
                    </div>
                  ) : (
                    filteredCustomers.map((c) => {
                      const inSplit = splitRows.some((r) => r.customer.id === c.id);
                      const isSelected = splitMode ? inSplit : selectedCustomerId === c.id;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          onClick={() => {
                            if (!splitMode) {
                              setSelectedCustomerId(c.id);
                            } else if (!inSplit) {
                              setSplitRows((prev) => [...prev, { customer: c, amount: "" }]);
                            }
                          }}
                          className={`w-full flex items-center justify-between px-3.5 py-2 text-left text-sm transition ${
                            isSelected
                              ? "bg-orange-50 text-orange-900 font-semibold"
                              : "hover:bg-stone-50"
                          }`}
                        >
                          <div>
                            <div>{c.name}</div>
                            {c.phone && (
                              <div className="text-xs text-stone-500">{c.phone}</div>
                            )}
                          </div>
                          <div className="text-xs font-semibold text-stone-600">
                            {splitMode && inSplit
                              ? "Added ✓"
                              : `Bal: ${formatMoney(c.balance, sym)}`}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>

                {splitMode && (
                  <div className="rounded-2xl border border-stone-200 bg-stone-50 p-3 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase text-stone-600">
                        Split Shares ({splitRows.length})
                      </span>
                      {splitRows.length >= 2 && (
                        <button
                          type="button"
                          onClick={() => {
                            const n = splitRows.length;
                            const each = Math.floor(totalCents / n);
                            const rem = totalCents - each * n;
                            setSplitRows((prev) =>
                              prev.map((r, idx) => ({
                                ...r,
                                amount: String(fromCents(each + (idx === 0 ? rem : 0))),
                              }))
                            );
                          }}
                          className="text-xs font-semibold text-orange-600 hover:underline"
                        >
                          Split Equally
                        </button>
                      )}
                    </div>

                    {splitRows.length === 0 ? (
                      <p className="text-xs text-stone-400 text-center py-2">
                        Tap 2 or more customers above to split this bill.
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-40 overflow-y-auto">
                        {splitRows.map((row) => (
                          <div
                            key={row.customer.id}
                            className="flex items-center justify-between gap-2 bg-white rounded-xl border border-stone-200 px-3 py-1.5"
                          >
                            <span className="text-xs font-semibold text-stone-800 truncate flex-1">
                              {row.customer.name}
                            </span>
                            <input
                              type="number"
                              min="0.01"
                              step="0.01"
                              value={row.amount}
                              onChange={(e) => {
                                const val = e.target.value;
                                setSplitRows((prev) =>
                                  prev.map((r) =>
                                    r.customer.id === row.customer.id
                                      ? { ...r, amount: val }
                                      : r
                                  )
                                );
                              }}
                              placeholder="Amount"
                              className="w-24 rounded-lg border border-stone-300 px-2 py-1 text-right text-xs font-bold"
                            />
                            <button
                              type="button"
                              onClick={() =>
                                setSplitRows((prev) =>
                                  prev.filter((r) => r.customer.id !== row.customer.id)
                                )
                              }
                              className="text-stone-400 hover:text-red-600 p-1"
                              aria-label="Remove customer"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}

                    {(() => {
                      const assignedCents = splitRows.reduce(
                        (s, r) => s + toCents(r.amount || 0),
                        0
                      );
                      const remainingCents = totalCents - assignedCents;
                      return (
                        <div className="flex justify-between text-xs font-semibold pt-1 border-t border-stone-200">
                          <span className="text-stone-600">
                            Assigned: {formatMoney(fromCents(assignedCents), sym)}
                          </span>
                          <span
                            className={
                              remainingCents === 0 ? "text-emerald-700" : "text-red-600"
                            }
                          >
                            {remainingCents === 0
                              ? "Exact Match ✓"
                              : `Remaining: ${formatMoney(fromCents(remainingCents), sym)}`}
                          </span>
                        </div>
                      );
                    })()}
                  </div>
                )}
              </div>
            ) : (
              <form
                onSubmit={handleCreateInlineCustomer}
                className="rounded-2xl border border-stone-200 bg-stone-50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-stone-800">
                    Quick Add Customer
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowNewCustomer(false)}
                    className="text-xs text-stone-500 hover:text-stone-800"
                  >
                    Cancel
                  </button>
                </div>
                <input
                  type="text"
                  required
                  value={newCustName}
                  onChange={(e) => setNewCustName(e.target.value)}
                  placeholder="Customer full name *"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                />
                <input
                  type="text"
                  value={newCustPhone}
                  onChange={(e) => setNewCustPhone(e.target.value)}
                  placeholder="Phone number (optional)"
                  className="w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
                />
                <button
                  type="submit"
                  disabled={creatingCustomer}
                  className="w-full rounded-xl bg-stone-900 py-2 text-sm font-semibold text-white hover:bg-stone-800 disabled:opacity-50"
                >
                  {creatingCustomer ? "Saving..." : "Save Customer"}
                </button>
              </form>
            )}

            {!splitMode && (
              <div>
                <label className="block text-sm font-medium text-stone-700 mb-1">
                  Amount Paid Now ({sym}) — Optional partial payment
                </label>
                <input
                  type="number"
                  min="0"
                  max={totalAmount}
                  step="1"
                  value={creditPaidNowInput}
                  onChange={(e) => setCreditPaidNowInput(e.target.value)}
                  className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-base font-bold focus:border-orange-500 focus:outline-none"
                />
                <p className="mt-1 text-xs text-stone-500">
                  Remaining added to customer balance:{" "}
                  <strong className="text-stone-800">
                    {formatMoney(
                      Math.max(0, totalAmount - Number(creditPaidNowInput || 0)),
                      sym
                    )}
                  </strong>
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={
                  submitting ||
                  (!splitMode
                    ? !selectedCustomerId
                    : splitRows.length < 2 ||
                      splitRows.some((r) => toCents(r.amount || 0) <= 0) ||
                      splitRows.reduce((s, r) => s + toCents(r.amount || 0), 0) !==
                        totalCents)
                }
                onClick={() => submitOrder("credit", false)}
                className="flex items-center justify-center gap-2 rounded-2xl border border-stone-300 bg-white py-3.5 text-sm font-bold text-stone-800 hover:bg-stone-50 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirm
              </button>
              <button
                type="button"
                disabled={
                  submitting ||
                  (!splitMode
                    ? !selectedCustomerId
                    : splitRows.length < 2 ||
                      splitRows.some((r) => toCents(r.amount || 0) <= 0) ||
                      splitRows.reduce((s, r) => s + toCents(r.amount || 0), 0) !==
                        totalCents)
                }
                onClick={() => submitOrder("credit", true)}
                className="flex items-center justify-center gap-2 rounded-2xl bg-orange-600 py-3.5 text-sm font-bold text-white hover:bg-orange-700 disabled:opacity-50"
              >
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                Confirm &amp; Print
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

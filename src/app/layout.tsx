import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ToastProvider";

export const metadata: Metadata = {
  title: "Yumna Foods POS",
  description: "Point of Sale & Restaurant Management System for Yumna Foods",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-stone-50 text-stone-900">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}

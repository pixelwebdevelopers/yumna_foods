# Yumna Foods POS (Next.js + MySQL)

A production-ready, touch-friendly Point of Sale and Restaurant Management System built with Next.js (App Router, TypeScript), Tailwind CSS, and MySQL (`mysql2/promise`).

## Features

- **Touch-Friendly POS (`/pos`)**: Category tabs, instant search (`/` shortcut), product tiles with cart quantity badges, Dine-in / Takeaway + Table #, per-order discount, Cash (with change calculator) & Credit (customer lookup + inline customer creation + partial payment) checkout.
- **Thermal Receipt Printing (`/receipt/[orderId]`)**: 80mm / 58mm thermal slip layout with `@media print`, auto-print on order completion, and reprint from order history.
- **Automatic Database Setup & Migrations**: Runs automatically on server startup via `src/instrumentation.ts` (with MySQL `GET_LOCK` concurrency safety), creates the database if missing, applies numbered `/migrations/*.sql`, and seeds default settings, admin user, categories, and ~27 sample menu items.
- **Admin Panel (`/admin`)**:
  - **Dashboard**: Today's & monthly KPIs, 7/30-day sales trend, top products, and cash vs credit split (`recharts`).
  - **Products & Categories**: Full CRUD, soft-delete (preserves order history snapshots), image upload optimized with `sharp` (served via `/api/uploads/[filename]`).
  - **Orders / Sales**: Filterable order history, order detail modal, reprint, and admin order cancellation (automatically reverses customer credit ledger).
  - **Reports**: Daily and monthly sales reports with per-product & per-cashier breakdowns and CSV export.
  - **Customers / Credit Accounts**: Running ledger, expandable credit order items, receive payments, and printable customer statements.
  - **Users & Settings**: Role-based access (`admin`, `cashier`), password resets, restaurant profile, paper width, tax %, and currency symbol (`Rs.`).

## Quick Start (Local Development)

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   Copy `.env.example` to `.env` and set your MySQL credentials and a strong `AUTH_SECRET`:
   ```bash
   cp .env.example .env
   ```

3. **Start the app**
   ```bash
   npm run dev
   ```
   Or for production:
   ```bash
   npm run build
   npm start
   ```

   On first start, `src/instrumentation.ts` automatically:
   - Creates `DB_NAME` if it does not exist.
   - Applies `/migrations/001_init.sql` (tracked in the `migrations` table).
   - Seeds the default admin user (`ADMIN_USERNAME` / `ADMIN_PASSWORD`, default `admin` / `admin123`).
   - Seeds sample categories and 27 menu items if the `products` table is empty.

   You can also run migrations manually anytime:
   ```bash
   npm run migrate
   ```

## Default Login

- **URL**: `http://localhost:3000/login`
- **Username**: `admin` (or `ADMIN_USERNAME` from `.env`)
- **Password**: `admin123` (or `ADMIN_PASSWORD` from `.env`)

> **Important**: Change the default admin password immediately after logging in via the **Change Password** link or `/account/password`.

## Thermal Printer & Chrome Kiosk Printing Setup

1. Install your thermal printer driver (80mm or 58mm) in Windows/Linux/macOS and set it as the **System Default Printer**.
2. In your printer preferences, set paper size to **80mm x 297mm** (or **80mm continuous** / **58mm**) with **0mm margins** and headers/footers disabled.
3. In Yumna Foods **Admin → Settings**, set **Receipt Paper Width** (`80mm` or `58mm`) and enable **Auto-trigger print dialog**.
4. To print **silently without showing the print dialog** (recommended for fast counter checkout), launch Google Chrome with the `--kiosk-printing` flag:
   - **Windows Shortcut Target**:
     ```text
     "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk-printing http://localhost:3000/pos
     ```
   - **Linux**:
     ```bash
     google-chrome --kiosk-printing http://localhost:3000/pos
     ```

## Deployment

### Option 1: Docker Compose (Recommended)
```bash
docker compose up -d --build
```
This starts MySQL 8.0 and the Next.js app on port `3000` with persistent volumes for database data and uploaded product images.

### Option 2: VPS with PM2
```bash
npm ci
npm run build
pm2 start npm --name "yumna-foods-pos" -- start
pm2 save
```
Ensure `.env` is present in the project root with `NODE_ENV=production`, a strong `AUTH_SECRET`, and valid MySQL connection details.

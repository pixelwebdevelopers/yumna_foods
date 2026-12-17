import fs from "fs";
import path from "path";
import mysql, { RowDataPacket } from "mysql2/promise";
import bcrypt from "bcryptjs";
import { getEnv } from "./env";

const LOCK_NAME = "yumna_foods_pos_migration_lock";

let migrationPromise: Promise<void> | null = null;

/**
 * Ensures the database, schema migrations, default admin user, settings,
 * and sample catalog are initialized. Safe for concurrent calls via MySQL GET_LOCK.
 */
export async function ensureDatabaseReady(): Promise<void> {
  if (!migrationPromise) {
    migrationPromise = runMigrationsAndSeed().catch((err) => {
      migrationPromise = null;
      throw err;
    });
  }
  return migrationPromise;
}

export async function runMigrationsAndSeed(): Promise<void> {
  const env = getEnv();

  // Validate DB_NAME to prevent SQL injection in identifier
  if (!/^[a-zA-Z0-9_]+$/.test(env.DB_NAME)) {
    throw new Error(`Invalid DB_NAME "${env.DB_NAME}". Only alphanumeric and underscore characters are allowed.`);
  }

  let conn: mysql.Connection | null = null;
  let lockAcquired = false;

  try {
    // 1. Try connecting directly to DB_NAME first (works on Hostinger/managed hosts
    // where the DB is pre-created and the user lacks global CREATE DATABASE privilege).
    try {
      conn = await mysql.createConnection({
        host: env.DB_HOST,
        port: env.DB_PORT,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        database: env.DB_NAME,
        multipleStatements: true,
        timezone: "Z",
      });
    } catch (connectErr: unknown) {
      const code = (connectErr as { code?: string })?.code;
      if (code !== "ER_BAD_DB_ERROR") {
        throw connectErr;
      }
      // Database does not exist yet: connect without database and create it
      conn = await mysql.createConnection({
        host: env.DB_HOST,
        port: env.DB_PORT,
        user: env.DB_USER,
        password: env.DB_PASSWORD,
        multipleStatements: true,
        timezone: "Z",
      });
      await conn.query(
        `CREATE DATABASE IF NOT EXISTS \`${env.DB_NAME}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
      );
      await conn.changeUser({ database: env.DB_NAME });
    }

    // 2. Acquire advisory lock so concurrent startups don't race
    const [lockRows] = await conn.query<RowDataPacket[]>(
      "SELECT GET_LOCK(?, 30) AS acquired",
      [LOCK_NAME]
    );
    lockAcquired = Boolean(lockRows[0]?.acquired === 1);
    if (!lockAcquired) {
      throw new Error("Could not acquire database migration lock within 30 seconds.");
    }

    // 3. Ensure migrations table exists
    await conn.query(`
      CREATE TABLE IF NOT EXISTS migrations (
        id INT UNSIGNED NOT NULL AUTO_INCREMENT,
        filename VARCHAR(255) NOT NULL,
        executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (id),
        UNIQUE KEY uq_migrations_filename (filename)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    `);

    // 4. Read and apply pending .sql files in order
    const migrationsDir = path.resolve(process.cwd(), "migrations");
    if (fs.existsSync(migrationsDir)) {
      const files = fs
        .readdirSync(migrationsDir)
        .filter((f) => f.endsWith(".sql"))
        .sort((a, b) => a.localeCompare(b));

      const [appliedRows] = await conn.query<RowDataPacket[]>(
        "SELECT filename FROM migrations"
      );
      const applied = new Set(appliedRows.map((r) => String(r.filename)));

      for (const file of files) {
        if (applied.has(file)) continue;

        const sqlPath = path.join(migrationsDir, file);
        const sql = fs.readFileSync(sqlPath, "utf8").trim();

        await conn.beginTransaction();
        try {
          if (sql.length > 0) {
            await conn.query(sql);
          }
          await conn.execute("INSERT INTO migrations (filename) VALUES (?)", [file]);
          await conn.commit();
          console.log(`[DB] Applied migration ${file}`);
        } catch (err) {
          // Note: MySQL DDL causes implicit commit, but DML rolls back cleanly
          try {
            await conn.rollback();
          } catch {
            // ignore rollback error if implicit commit happened
          }
          throw new Error(
            `Failed applying migration ${file}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      }
    }

    // 5. Seed default settings (if missing)
    await seedDefaultSettings(conn, env.CURRENCY_SYMBOL);

    // 6. Seed default admin user ONLY if users table is empty
    await seedDefaultAdmin(conn, env.ADMIN_USERNAME, env.ADMIN_PASSWORD);

    // 7. Seed sample categories and ~25 products ONLY if products table is empty
    await seedSampleCatalog(conn);

    // 8. Ensure upload directory exists
    if (!fs.existsSync(env.UPLOAD_DIR)) {
      fs.mkdirSync(env.UPLOAD_DIR, { recursive: true });
    }

    console.log("[DB] Database ready");
  } catch (err) {
    console.error("[DB] Database initialization error:", err);
    throw err;
  } finally {
    if (conn) {
      if (lockAcquired) {
        try {
          await conn.query("SELECT RELEASE_LOCK(?)", [LOCK_NAME]);
        } catch {
          // ignore
        }
      }
      await conn.end();
    }
  }
}

async function seedDefaultSettings(conn: mysql.Connection, currencySymbol: string) {
  const defaults: Record<string, string> = {
    restaurant_name: "Yumna Foods",
    restaurant_address: "Main Boulevard, Gulberg III, Lahore",
    restaurant_phone: "+92 300 1234567",
    receipt_footer: "Thank you for dining with Yumna Foods! Visit again.",
    receipt_paper_width: "80",
    receipt_print_mode: "single",
    currency_symbol: currencySymbol || "Rs.",
    tax_percent: "0",
    auto_print: "true",
    outsider_commission_percent: "20",
  };

  for (const [key, value] of Object.entries(defaults)) {
    await conn.execute(
      "INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)",
      [key, value]
    );
  }
}

async function seedDefaultAdmin(
  conn: mysql.Connection,
  username: string,
  password: string
) {
  const [rows] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM users");
  const count = Number(rows[0]?.cnt || 0);
  if (count > 0) return;

  const passwordHash = await bcrypt.hash(password, 10);
  await conn.execute(
    "INSERT INTO users (username, password_hash, full_name, role, is_active) VALUES (?, ?, ?, 'admin', 1)",
    [username, passwordHash, "System Administrator"]
  );

  if (password === "admin123") {
    console.warn(
      `[DB] Seeded default admin user "${username}" with default password. Please change this password immediately after login!`
    );
  } else {
    console.log(`[DB] Seeded default admin user "${username}".`);
  }
}

async function seedSampleCatalog(conn: mysql.Connection) {
  const [prodRows] = await conn.query<RowDataPacket[]>("SELECT COUNT(*) AS cnt FROM products");
  if (Number(prodRows[0]?.cnt || 0) > 0) return;

  const [catRows] = await conn.query<RowDataPacket[]>("SELECT id, name FROM categories");
  const categoryMap = new Map<string, number>(
    catRows.map((c) => [String(c.name), Number(c.id)])
  );

  const categoriesToSeed = [
    { name: "BBQ & Grill", sort_order: 1 },
    { name: "Curry & Rice", sort_order: 2 },
    { name: "Tandoor & Sides", sort_order: 3 },
    { name: "Beverages", sort_order: 4 },
  ];

  for (const cat of categoriesToSeed) {
    if (!categoryMap.has(cat.name)) {
      const [res] = await conn.execute<mysql.ResultSetHeader>(
        "INSERT INTO categories (name, sort_order, is_active) VALUES (?, ?, 1)",
        [cat.name, cat.sort_order]
      );
      categoryMap.set(cat.name, res.insertId);
    }
  }

  const sampleProducts: Array<{
    cat: string;
    name: string;
    price: number;
    img: string;
  }> = [
    // BBQ & Grill
    { cat: "BBQ & Grill", name: "Chicken Tikka Boti (One Dozen)", price: 1800, img: "/images/menu/chicken-tikka-boti.webp" },
    { cat: "BBQ & Grill", name: "Chicken Piece (Leg)", price: 380, img: "/images/menu/chicken-piece-leg.webp" },
    { cat: "BBQ & Grill", name: "Chicken Piece (Chest)", price: 400, img: "/images/menu/chicken-piece-chest.webp" },
    { cat: "BBQ & Grill", name: "Malai Tikka (One Dozen)", price: 2400, img: "/images/menu/malai-tikka-dozen.webp" },
    { cat: "BBQ & Grill", name: "Malai Tikka (Plate)", price: 200, img: "/images/menu/malai-tikka-plate.webp" },
    { cat: "BBQ & Grill", name: "Seekh Kabab Beef (One Dozen)", price: 1440, img: "/images/menu/seekh-kabab-beef-dozen.webp" },
    { cat: "BBQ & Grill", name: "Seekh Kabab (Plate)", price: 120, img: "/images/menu/seekh-kabab-plate.webp" },
    { cat: "BBQ & Grill", name: "Chicken Tikka (Plate)", price: 150, img: "/images/menu/chicken-tikka-plate.webp" },

    // Curry & Rice
    { cat: "Curry & Rice", name: "Chicken Qorma (Plate)", price: 250, img: "/images/menu/chicken-qorma.webp" },
    { cat: "Curry & Rice", name: "Biryani (Plate)", price: 250, img: "/images/menu/biryani.webp" },
    { cat: "Curry & Rice", name: "Sabzi (Plate)", price: 170, img: "/images/menu/sabzi.webp" },
    { cat: "Curry & Rice", name: "Daal (Plate)", price: 170, img: "/images/menu/daal.webp" },

    // Tandoor & Sides
    { cat: "Tandoor & Sides", name: "Fries (Single)", price: 150, img: "/images/menu/fries-single.webp" },
    { cat: "Tandoor & Sides", name: "Fries (Double)", price: 250, img: "/images/menu/fries-double.webp" },
    { cat: "Tandoor & Sides", name: "Paratha (Single)", price: 60, img: "/images/menu/paratha.webp" },
    { cat: "Tandoor & Sides", name: "Roti (Single)", price: 35, img: "/images/menu/roti.webp" },
    { cat: "Tandoor & Sides", name: "Raita (Single)", price: 30, img: "/images/menu/raita.webp" },
    { cat: "Tandoor & Sides", name: "Salad (Single)", price: 30, img: "/images/menu/salad.webp" },

    // Beverages
    { cat: "Beverages", name: "Tea (Cup)", price: 70, img: "/images/menu/tea.webp" },
    { cat: "Beverages", name: "Drinks (Single)", price: 100, img: "/images/menu/drinks.webp" },
  ];

  for (let i = 0; i < sampleProducts.length; i++) {
    const p = sampleProducts[i];
    const catId = categoryMap.get(p.cat) ?? null;
    await conn.execute(
      `INSERT INTO products (category_id, name, price, image_path, is_active, sort_order)
       VALUES (?, ?, ?, ?, 1, ?)`,
      [catId, p.name, p.price.toFixed(2), p.img, i + 1]
    );
  }

  console.log(`[DB] Seeded ${categoriesToSeed.length} categories and ${sampleProducts.length} sample products.`);
}

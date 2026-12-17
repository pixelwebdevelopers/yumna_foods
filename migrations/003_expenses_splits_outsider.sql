-- 003_expenses_splits_outsider.sql:
-- 1. Daily/monthly expenses log table
-- 2. Split credit bills across multiple customers
-- 3. Outsider order tracking and snapshotted commission

CREATE TABLE IF NOT EXISTS expenses (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  title VARCHAR(150) NOT NULL,
  category VARCHAR(80) NOT NULL DEFAULT 'General',
  amount DECIMAL(10, 2) NOT NULL,
  expense_date DATE NOT NULL,
  note VARCHAR(255) NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_expenses_date (expense_date),
  KEY idx_expenses_category (category),
  CONSTRAINT fk_expenses_user
    FOREIGN KEY (created_by) REFERENCES users(id)
    ON DELETE SET NULL ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS order_credit_splits (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  order_id BIGINT UNSIGNED NOT NULL,
  customer_id INT UNSIGNED NOT NULL,
  amount DECIMAL(10, 2) NOT NULL,
  PRIMARY KEY (id),
  KEY idx_splits_order_id (order_id),
  KEY idx_splits_customer_id (customer_id),
  CONSTRAINT fk_splits_order
    FOREIGN KEY (order_id) REFERENCES orders(id)
    ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT fk_splits_customer
    FOREIGN KEY (customer_id) REFERENCES customers(id)
    ON DELETE RESTRICT ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE orders
  ADD COLUMN is_outsider TINYINT(1) NOT NULL DEFAULT 0 AFTER order_type,
  ADD COLUMN outsider_commission_percent DECIMAL(5, 2) NOT NULL DEFAULT 0.00 AFTER is_outsider,
  ADD COLUMN outsider_commission_amount DECIMAL(10, 2) NOT NULL DEFAULT 0.00 AFTER outsider_commission_percent,
  ADD KEY idx_orders_is_outsider (is_outsider);

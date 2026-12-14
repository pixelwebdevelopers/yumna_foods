-- 002_product_images.sql: Store optimized product images in a dedicated table
-- Keeps the products table lean and fast for POS/menu queries.

CREATE TABLE IF NOT EXISTS product_images (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  mime_type VARCHAR(64) NOT NULL DEFAULT 'image/webp',
  etag VARCHAR(32) NOT NULL,
  size_bytes INT UNSIGNED NOT NULL,
  data MEDIUMBLOB NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

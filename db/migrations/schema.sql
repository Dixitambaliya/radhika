-- ==============================================================================
-- Radhika Stock Manager - Comprehensive Database Schema & Initial Migration
-- Compatible with MySQL (8.0+) and SQLite (3.24+)
-- ==============================================================================

-- 1. Admins Table
CREATE TABLE IF NOT EXISTS `admins` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `username` VARCHAR(120) NOT NULL,
  `password_hash` VARCHAR(255) NOT NULL,
  `email` VARCHAR(255) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_admins_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Stock Product Models Lookup Table
CREATE TABLE IF NOT EXISTS `stock_models` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `model_no` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_stock_models_model_no` (`model_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Stock Product Colors Lookup Table
CREATE TABLE IF NOT EXISTS `stock_colors` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `color_name` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_stock_colors_color_name` (`color_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Stock Product Calibers Lookup Table
CREATE TABLE IF NOT EXISTS `stock_calibers` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `caliber_name` VARCHAR(120) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_stock_calibers_caliber_name` (`caliber_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Main Stock Products Table
CREATE TABLE IF NOT EXISTS `stock_products` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `model_no` VARCHAR(120) NOT NULL,
  `model_id` BIGINT UNSIGNED NULL,
  `product_type` VARCHAR(120) NOT NULL DEFAULT '',
  `quantity` VARCHAR(255) NOT NULL,
  `description` TEXT NULL,
  `color` VARCHAR(120) NOT NULL,
  `color_id` BIGINT UNSIGNED NULL,
  `caliber` VARCHAR(120) NOT NULL,
  `caliber_id` BIGINT UNSIGNED NULL,
  `in_stock` TINYINT(1) NOT NULL DEFAULT 1,
  `has_dial` TINYINT(1) NOT NULL DEFAULT 0,
  `sort_order` BIGINT UNSIGNED NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_stock_products_model_no` (`model_no`),
  KEY `idx_stock_products_model_id` (`model_id`),
  KEY `idx_stock_products_color_id` (`color_id`),
  KEY `idx_stock_products_caliber_id` (`caliber_id`),
  KEY `idx_stock_products_has_dial` (`has_dial`),
  KEY `idx_stock_products_sort_order` (`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Stock Product Images Table
CREATE TABLE IF NOT EXISTS `stock_product_images` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `image_url` TEXT NOT NULL,
  `imagekit_file_id` VARCHAR(255) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_stock_product_images_product_id` (`product_id`),
  CONSTRAINT `fk_stock_product_images_product_id`
    FOREIGN KEY (`product_id`) REFERENCES `stock_products` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Legacy Inventory Images Table
CREATE TABLE IF NOT EXISTS `inventory_images` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT NOT NULL,
  `model_no` VARCHAR(120) NOT NULL,
  `image_url` TEXT NOT NULL,
  `storage_type` VARCHAR(16) NOT NULL DEFAULT 'url',
  `mime_type` VARCHAR(64) NULL,
  `original_file_name` VARCHAR(255) NULL,
  `image_blob` LONGBLOB NULL,
  `checksum_sha256` CHAR(64) NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_inventory_images_product_id` (`product_id`),
  KEY `idx_inventory_images_checksum` (`checksum_sha256`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 8. Notes Table
CREATE TABLE IF NOT EXISTS `notes` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `model_number` VARCHAR(120) NOT NULL,
  `description` TEXT NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_notes_model_number` (`model_number`),
  KEY `idx_notes_created_at` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Activity Logs Table
CREATE TABLE IF NOT EXISTS `activity_logs` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `product_id` BIGINT UNSIGNED NOT NULL,
  `action` VARCHAR(50) NOT NULL,
  `field` VARCHAR(50) NULL,
  `old_value` TEXT NULL,
  `new_value` TEXT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_activity_logs_product_id` (`product_id`),
  KEY `idx_activity_logs_created_at` (`created_at`),
  CONSTRAINT `fk_activity_logs_product_id`
    FOREIGN KEY (`product_id`) REFERENCES `stock_products` (`id`)
    ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Initial Seed Data: Default Admin User (username: admin, password: admin123)
-- PBKDF2 Hashed Password using salt: d8a9f0e1c2b3a4f5
INSERT IGNORE INTO `admins` (`id`, `username`, `password_hash`) VALUES
(1, 'admin', 'd8a9f0e1c2b3a4f5:d08e5e78bc87483d25d886915fbbf1fef5ffb0502128a3f8734005b4b1a4369df0efc31f47b2ae6faad7aa38fbbcd96f642ae2a05d8f6d7abdf1c68e1e7fa83c');

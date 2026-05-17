export function buildInventoryImagesSql(inventoryImagesTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${inventoryImagesTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id BIGINT NOT NULL,
      model_no VARCHAR(120) NOT NULL,
      image_url TEXT NOT NULL,
      storage_type VARCHAR(16) NOT NULL DEFAULT 'url',
      mime_type VARCHAR(64) NULL,
      original_file_name VARCHAR(255) NULL,
      image_blob LONGBLOB NULL,
      checksum_sha256 CHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${inventoryImagesTable}_product_id (product_id),
      KEY idx_${inventoryImagesTable}_checksum (checksum_sha256)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildAddInventoryColumnSql(
  tableName: string,
  columnDefinition: string,
  afterColumn: string,
): string {
  return `
    ALTER TABLE ${tableName}
    ADD COLUMN ${columnDefinition} AFTER ${afterColumn}
  `;
}

export function buildInventoryTableExistsSql(): string {
  return `
    SELECT COUNT(*) AS count
    FROM information_schema.TABLES
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
  `;
}

export function buildInventoryColumnExistsSql(): string {
  return `
    SELECT COUNT(*) AS count
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
  `;
}

export function buildNormalizeStorageTypeSql(tableName: string): string {
  return `
    UPDATE ${tableName}
    SET storage_type = 'url'
    WHERE storage_type IS NULL OR storage_type = ''
  `;
}

export function buildImportLegacyInventoryImagesSql(
  inventoryImagesTable: string,
  legacyImagesTable: string,
  productsTable: string,
): string {
  return `
    INSERT INTO ${inventoryImagesTable} (product_id, model_no, image_url)
    SELECT DISTINCT legacy.product_id, product_row.model_no, legacy.image_url
    FROM ${legacyImagesTable} legacy
    JOIN ${productsTable} product_row ON product_row.id = legacy.product_id
    LEFT JOIN ${inventoryImagesTable} current_row
      ON current_row.product_id = legacy.product_id
     AND current_row.image_url = legacy.image_url
    WHERE current_row.id IS NULL
  `;
}

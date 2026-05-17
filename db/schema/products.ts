export function buildProductModelsSql(productModelsTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${productModelsTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      model_no VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${productModelsTable}_model_no (model_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildProductColorsSql(productColorsTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${productColorsTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      color_name VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${productColorsTable}_color_name (color_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildProductCalibersSql(productCalibersTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${productCalibersTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      caliber_name VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${productCalibersTable}_caliber_name (caliber_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildProductsSql(productsTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${productsTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      model_no VARCHAR(120) NOT NULL,
      model_id BIGINT UNSIGNED NULL,
      product_type VARCHAR(120) NOT NULL DEFAULT '',
      quantity VARCHAR(255) NOT NULL,
      description TEXT NULL,
      color VARCHAR(120) NOT NULL,
      color_id BIGINT UNSIGNED NULL,
      caliber VARCHAR(120) NOT NULL,
      caliber_id BIGINT UNSIGNED NULL,
      in_stock TINYINT(1) NOT NULL DEFAULT 1,
      has_dial TINYINT(1) NOT NULL DEFAULT 0,
      sort_order BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${productsTable}_model_no (model_no),
      KEY idx_${productsTable}_model_id (model_id),
      KEY idx_${productsTable}_color_id (color_id),
      KEY idx_${productsTable}_caliber_id (caliber_id),
      KEY idx_${productsTable}_has_dial (has_dial),
      KEY idx_${productsTable}_sort_order (sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildProductImagesSql(productImagesTable: string, productsTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${productImagesTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id BIGINT UNSIGNED NOT NULL,
      image_url TEXT NOT NULL,
      imagekit_file_id VARCHAR(255) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${productImagesTable}_product_id (product_id),
      CONSTRAINT fk_${productImagesTable}_product_id
        FOREIGN KEY (product_id) REFERENCES ${productsTable}(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildActivityLogsSql(activityLogsTable: string, productsTable: string): string {
  return `
    CREATE TABLE IF NOT EXISTS ${activityLogsTable} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id INT UNSIGNED NOT NULL,
      action VARCHAR(50) NOT NULL,
      field VARCHAR(50) NULL,
      old_value TEXT NULL,
      new_value TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${activityLogsTable}_product_id (product_id),
      KEY idx_${activityLogsTable}_created_at (created_at),
      CONSTRAINT fk_${activityLogsTable}_product_id
        FOREIGN KEY (product_id) REFERENCES ${productsTable}(id)
        ON DELETE CASCADE
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `;
}

export function buildAddNullableBigIntColumnSql(
  tableName: string,
  columnName: string,
  afterColumn: string,
): string {
  return `
    ALTER TABLE ${tableName}
    ADD COLUMN ${columnName} BIGINT UNSIGNED NULL AFTER ${afterColumn}
  `;
}

export function buildAddProductTypeColumnSql(tableName: string): string {
  return `
    ALTER TABLE ${tableName}
    ADD COLUMN product_type VARCHAR(120) NOT NULL DEFAULT '' AFTER model_id
  `;
}

export function buildAddHasDialColumnSql(tableName: string): string {
  return `
    ALTER TABLE ${tableName}
    ADD COLUMN has_dial TINYINT(1) NOT NULL DEFAULT 0 AFTER in_stock
  `;
}

export function buildAddSortOrderColumnSql(tableName: string): string {
  return `
    ALTER TABLE ${tableName}
    ADD COLUMN sort_order BIGINT UNSIGNED NULL AFTER has_dial
  `;
}

export function buildAddIndexSql(tableName: string, indexName: string, columnName: string): string {
  return `
    ALTER TABLE ${tableName}
    ADD INDEX ${indexName} (${columnName})
  `;
}

export function buildDropIndexSql(tableName: string, indexName: string): string {
  return `
    ALTER TABLE ${tableName}
    DROP INDEX ${indexName}
  `;
}

export function buildAddForeignKeySql(
  tableName: string,
  constraintName: string,
  columnName: string,
  referencedTable: string,
): string {
  return `
    ALTER TABLE ${tableName}
    ADD CONSTRAINT ${constraintName}
    FOREIGN KEY (${columnName}) REFERENCES ${referencedTable}(id)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
  `;
}

export function buildHasColumnSql(): string {
  return `
    SELECT COUNT(*) AS count
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
  `;
}

export function buildHasForeignKeySql(): string {
  return `
    SELECT COUNT(*) AS count
    FROM information_schema.KEY_COLUMN_USAGE
    WHERE TABLE_SCHEMA = DATABASE()
      AND TABLE_NAME = ?
      AND COLUMN_NAME = ?
      AND REFERENCED_TABLE_NAME = ?
  `;
}

export function buildShowIndexesForColumnSql(tableName: string, columnName: string): string {
  return `
    SHOW INDEX FROM ${tableName} WHERE Column_name = '${columnName}'
  `;
}

export function buildShowUniqueIndexesForColumnSql(tableName: string, columnName: string): string {
  return `
    SHOW INDEX FROM ${tableName}
    WHERE Column_name = '${columnName}'
      AND Non_unique = 0
  `;
}

export function buildBackfillLookupValuesSql(
  sourceTable: string,
  sourceColumn: string,
  lookupTable: string,
  lookupColumn: string,
): string {
  return `
    INSERT IGNORE INTO ${lookupTable} (${lookupColumn})
    SELECT normalized.value
    FROM (
      SELECT DISTINCT TRIM(${sourceColumn}) AS value
      FROM ${sourceTable}
      WHERE ${sourceColumn} IS NOT NULL
        AND TRIM(${sourceColumn}) <> ''
    ) AS normalized
    ORDER BY normalized.value
  `;
}

export function buildBackfillLookupIdSql(
  sourceTable: string,
  sourceValueColumn: string,
  sourceIdColumn: string,
  lookupTable: string,
  lookupValueColumn: string,
): string {
  return `
    UPDATE ${sourceTable}
    SET ${sourceIdColumn} = (
      SELECT lookup_row.id
      FROM ${lookupTable} lookup_row
      WHERE lookup_row.${lookupValueColumn} = TRIM(${sourceTable}.${sourceValueColumn})
      LIMIT 1
    )
    WHERE ${sourceIdColumn} IS NULL
      AND ${sourceValueColumn} IS NOT NULL
      AND TRIM(${sourceValueColumn}) <> ''
      AND EXISTS (
        SELECT 1
        FROM ${lookupTable} lookup_row
        WHERE lookup_row.${lookupValueColumn} = TRIM(${sourceTable}.${sourceValueColumn})
      )
  `;
}

export function buildResyncInStockSql(productsTable: string, threshold: number): string {
  return `
    UPDATE ${productsTable}
    SET in_stock = CASE
      WHEN CAST(quantity AS DECIMAL(20,4)) > ${threshold} THEN 1
      ELSE 0
    END
    WHERE quantity REGEXP '^-?[0-9]+(\\.[0-9]+)?$'
  `;
}

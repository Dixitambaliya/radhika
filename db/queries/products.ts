export function buildProductSelectSql(
  productsTable: string,
  productColorsTable: string,
  productCalibersTable: string,
): string {
  return `
    SELECT
      p.id,
      p.model_id AS modelId,
      p.model_no AS modelNo,
      p.color_id AS colorId,
      p.caliber_id AS caliberId,
      p.product_type AS type,
      p.quantity,
      p.description,
      COALESCE(c.color_name, p.color) AS color,
      COALESCE(cb.caliber_name, p.caliber) AS caliber,
      p.in_stock AS inStock,
      p.has_dial AS hasDial,
      p.sort_order AS sortOrder,
      p.created_at AS createdAt,
      p.updated_at AS updatedAt
    FROM ${productsTable} p
    LEFT JOIN ${productColorsTable} c ON c.id = p.color_id
    LEFT JOIN ${productCalibersTable} cb ON cb.id = p.caliber_id
  `;
}

export function buildRecentProductsSql(
  productsTable: string,
  productColorsTable: string,
  productCalibersTable: string,
): string {
  const baseSql = buildProductSelectSql(productsTable, productColorsTable, productCalibersTable);
  return `
    ${baseSql}
    WHERE p.updated_at >= ?
    ORDER BY p.updated_at DESC
    LIMIT 20
  `;
}

export function buildProductOrderBySql(): string {
  return `
    ORDER BY
      CASE WHEN p.sort_order IS NULL THEN 1 ELSE 0 END,
      p.sort_order ASC,
      p.id ASC
  `;
}

export function buildAcquireLockSql(): string {
  return "SELECT GET_LOCK(?, ?) AS lockStatus";
}

export function buildReleaseLockSql(): string {
  return "SELECT RELEASE_LOCK(?) AS released";
}

export function buildActivityLogsQuerySql(
  activityLogsTable: string,
  productsTable: string,
): string {
  return `
    SELECT
      al.id,
      al.product_id AS productId,
      al.action,
      al.field,
      al.old_value AS oldValue,
      al.new_value AS newValue,
      al.created_at AS createdAt,
      p.model_no AS modelNo,
      p.product_type AS type
    FROM ${activityLogsTable} al
    JOIN ${productsTable} p ON al.product_id = p.id
    WHERE al.created_at >= ?
    ORDER BY al.created_at DESC
    LIMIT 50
  `;
}

export function buildLookupRecordByIdSql(tableName: string, nameColumn: string): string {
  return `
    SELECT id, ${nameColumn} AS value
    FROM ${tableName}
    WHERE id = ?
  `;
}

export function buildUpdateLookupRecordByIdSql(tableName: string, nameColumn: string): string {
  return `
    UPDATE ${tableName}
    SET ${nameColumn} = ?
    WHERE id = ?
  `;
}

export function buildInsertIgnoreLookupValueSql(tableName: string, nameColumn: string): string {
  return `
    INSERT IGNORE INTO ${tableName} (${nameColumn}) VALUES (?)
  `;
}

export function buildLookupRecordByValueSql(tableName: string, nameColumn: string): string {
  return `
    SELECT id, ${nameColumn} AS value
    FROM ${tableName}
    WHERE ${nameColumn} = ?
  `;
}

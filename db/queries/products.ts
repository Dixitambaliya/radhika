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
      p.created_at AS createdAt,
      p.updated_at AS updatedAt
    FROM ${productsTable} p
    LEFT JOIN ${productColorsTable} c ON c.id = p.color_id
    LEFT JOIN ${productCalibersTable} cb ON cb.id = p.caliber_id
  `;
}

export function buildAcquireLockSql(): string {
  return "SELECT GET_LOCK(?, ?) AS lockStatus";
}

export function buildReleaseLockSql(): string {
  return "SELECT RELEASE_LOCK(?) AS released";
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

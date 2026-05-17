export function buildInventoryImageRowsByProductIdsSql(
  inventoryImagesTable: string,
  placeholders: string,
): string {
  return `
    SELECT
      id,
      product_id AS productId,
      image_url AS imageUrl
    FROM ${inventoryImagesTable}
    WHERE product_id IN (${placeholders})
    ORDER BY id DESC
  `;
}

export function buildInventoryCountSql(productsTable: string, whereSql: string): string {
  return `
    SELECT COUNT(*) AS totalItems
    FROM ${productsTable} p${whereSql}
  `;
}

export function buildInventoryListSql(productSelectSql: string, whereSql: string): string {
  return `
    ${productSelectSql}${whereSql}
    ORDER BY
      CASE WHEN p.sort_order IS NULL THEN 1 ELSE 0 END,
      p.sort_order ASC,
      p.id ASC
    LIMIT ? OFFSET ?
  `;
}

export function buildInventoryByIdSql(productSelectSql: string): string {
  return `${productSelectSql} WHERE p.id = ?`;
}

export function buildCurrentInventoryImageRowsSql(inventoryImagesTable: string): string {
  return `
    SELECT
      id,
      image_url AS imageUrl
    FROM ${inventoryImagesTable}
    WHERE product_id = ?
  `;
}

export function buildInsertInventoryImageSql(inventoryImagesTable: string): string {
  return `
    INSERT INTO ${inventoryImagesTable} (
      product_id,
      model_no,
      image_url,
      storage_type
    ) VALUES (?, ?, ?, 'url')
  `;
}

export function buildDeleteInventoryImagesByIdsSql(
  inventoryImagesTable: string,
  placeholders: string,
): string {
  return `
    DELETE FROM ${inventoryImagesTable}
    WHERE id IN (${placeholders})
  `;
}

export function buildInsertProductSql(productsTable: string): string {
  return `
    INSERT INTO ${productsTable} (
      model_id,
      model_no,
      color_id,
      color,
      caliber_id,
      caliber,
      product_type,
      quantity,
      description,
      in_stock,
      has_dial
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `;
}

export function buildUpdateProductSql(productsTable: string): string {
  return `
    UPDATE ${productsTable}
    SET
      model_id = ?,
      model_no = ?,
      color_id = ?,
      color = ?,
      caliber_id = ?,
      caliber = ?,
      product_type = ?,
      quantity = ?,
      description = ?,
      in_stock = ?,
      has_dial = ?
    WHERE id = ?
  `;
}

export function buildUpdateInventoryImageModelNoSql(inventoryImagesTable: string): string {
  return `
    UPDATE ${inventoryImagesTable}
    SET model_no = ?
    WHERE product_id = ?
  `;
}

export function buildDeleteInventoryImagesByProductIdSql(inventoryImagesTable: string): string {
  return `
    DELETE FROM ${inventoryImagesTable}
    WHERE product_id = ?
  `;
}

export function buildDeleteProductByIdSql(productsTable: string): string {
  return `DELETE FROM ${productsTable} WHERE id = ?`;
}

export function buildListInventoryModelsSql(productsTable: string): string {
  return `
    SELECT DISTINCT
      p.model_id AS id,
      p.model_no AS modelNo
    FROM ${productsTable} p
    WHERE TRIM(p.model_no) <> ''
    ORDER BY p.model_no ASC
  `;
}

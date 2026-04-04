export const OUT_OF_STOCK_QUANTITY_THRESHOLD = 10;

const NUMERIC_QUANTITY_PATTERN = /^-?\d+(\.\d+)?$/;

export function parseQuantityValue(quantity: string): number | null {
  const normalizedQuantity = quantity.trim();
  if (!normalizedQuantity || !NUMERIC_QUANTITY_PATTERN.test(normalizedQuantity)) {
    return null;
  }

  const parsedQuantity = Number.parseFloat(normalizedQuantity);
  if (!Number.isFinite(parsedQuantity)) {
    return null;
  }

  return parsedQuantity;
}

export function deriveInStockFromQuantity(quantity: string, fallback = true): boolean {
  const parsedQuantity = parseQuantityValue(quantity);
  if (parsedQuantity === null) {
    return fallback;
  }

  return parsedQuantity > OUT_OF_STOCK_QUANTITY_THRESHOLD;
}

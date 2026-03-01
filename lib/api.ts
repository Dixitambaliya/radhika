export type InStockFilter = "all" | "true" | "false";

export interface ProductImage {
  id: number;
  imageUrl: string;
  fileId: string;
}

export interface UploadedImage {
  imageUrl: string;
  fileId: string;
}

export interface Product {
  id: number;
  modelNo: string;
  quantity: string;
  description: string | null;
  color: string;
  caliber: string;
  inStock: boolean;
  createdAt: string;
  updatedAt: string;
  images: ProductImage[];
}

export interface ProductPayload {
  modelNo: string;
  quantity: string;
  description: string;
  color: string;
  caliber: string;
  inStock: boolean;
  images: UploadedImage[];
}

export interface ProductFilters {
  q?: string;
  caliber?: string;
  inStock?: InStockFilter;
}

export interface ModelCreateResponse {
  modelNo: string;
  created: boolean;
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });

  const data = await response.json();

  if (!response.ok) {
    const message =
      typeof data?.error === "string" ? data.error : "Request failed";
    throw new Error(message);
  }

  return data as T;
}

export async function getProducts(filters: ProductFilters): Promise<Product[]> {
  const params = new URLSearchParams();

  if (filters.q?.trim()) {
    params.set("q", filters.q.trim());
  }

  if (filters.caliber?.trim()) {
    params.set("caliber", filters.caliber.trim());
  }

  if (filters.inStock && filters.inStock !== "all") {
    params.set("inStock", filters.inStock);
  }

  const query = params.toString();
  return requestJson<Product[]>(`/api/products${query ? `?${query}` : ""}`);
}

export async function getModelNumbers(): Promise<string[]> {
  return requestJson<string[]>("/api/products/models");
}

export async function createModelNumber(modelNo: string): Promise<ModelCreateResponse> {
  return requestJson<ModelCreateResponse>("/api/products/models", {
    method: "POST",
    body: JSON.stringify({ modelNo }),
  });
}

export async function getProductById(id: number): Promise<Product> {
  return requestJson<Product>(`/api/products/${id}`);
}

export async function createProduct(payload: ProductPayload): Promise<Product> {
  return requestJson<Product>("/api/products", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function updateProduct(id: number, payload: ProductPayload): Promise<Product> {
  return requestJson<Product>(`/api/products/${id}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteProduct(id: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/products/${id}`, {
    method: "DELETE",
  });
}

export async function addProductImage(
  productId: number,
  image: UploadedImage,
): Promise<ProductImage> {
  return requestJson<ProductImage>(`/api/products/${productId}/images`, {
    method: "POST",
    body: JSON.stringify(image),
  });
}

export async function deleteProductImage(imageId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/product-images/${imageId}`, {
    method: "DELETE",
  });
}

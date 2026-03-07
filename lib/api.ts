export type InStockFilter = "all" | "true" | "false";
export type QuantityCompareFilter = "lt" | "gt";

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
  modelId: number | null;
  modelNo: string;
  type: string;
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
  modelId: number | null;
  modelNo: string;
  type: string;
  quantity: string;
  description: string;
  color: string;
  caliber: string;
  inStock: boolean;
  images: UploadedImage[];
}

export interface ProductFilters {
  q?: string;
  type?: string;
  caliber?: string;
  inStock?: InStockFilter;
  quantityCompare?: QuantityCompareFilter;
  quantityValue?: number;
  page?: number;
  pageSize?: number;
}

export interface PaginationMeta {
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
  hasNextPage: boolean;
  hasPreviousPage: boolean;
}

export interface PaginatedProductsResponse {
  items: Product[];
  pagination: PaginationMeta;
}

export interface ProductModel {
  id: number;
  modelNo: string;
  productCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductTypeOption {
  type: string;
  productCount: number;
}

export interface ModelCreateResponse {
  model: Pick<ProductModel, "id" | "modelNo">;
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

export async function getProducts(filters: ProductFilters): Promise<PaginatedProductsResponse> {
  const params = new URLSearchParams();

  if (filters.q?.trim()) {
    params.set("q", filters.q.trim());
  }

  if (filters.type?.trim()) {
    params.set("type", filters.type.trim());
  }

  if (filters.caliber?.trim()) {
    params.set("caliber", filters.caliber.trim());
  }

  if (filters.inStock && filters.inStock !== "all") {
    params.set("inStock", filters.inStock);
  }

  if (filters.quantityCompare) {
    params.set("quantityCompare", filters.quantityCompare);
  }

  if (typeof filters.quantityValue === "number" && Number.isFinite(filters.quantityValue)) {
    params.set("quantityValue", String(filters.quantityValue));
  }

  if (typeof filters.page === "number" && Number.isInteger(filters.page) && filters.page > 0) {
    params.set("page", String(filters.page));
  }

  if (typeof filters.pageSize === "number" && Number.isInteger(filters.pageSize) && filters.pageSize > 0) {
    params.set("pageSize", String(filters.pageSize));
  }

  const query = params.toString();
  return requestJson<PaginatedProductsResponse>(`/api/products${query ? `?${query}` : ""}`);
}

export async function getModels(query = "", typeFilter = ""): Promise<ProductModel[]> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }
  if (typeFilter.trim()) {
    params.set("type", typeFilter.trim());
  }

  const suffix = params.toString();
  return requestJson<ProductModel[]>(`/api/products/models${suffix ? `?${suffix}` : ""}`);
}

export async function getModelNumbers(): Promise<string[]> {
  const models = await getModels();
  return models.map((model) => model.modelNo);
}

export async function getProductTypes(query = ""): Promise<ProductTypeOption[]> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }

  const suffix = params.toString();
  return requestJson<ProductTypeOption[]>(`/api/products/types${suffix ? `?${suffix}` : ""}`);
}

export async function createModelNumber(modelNo: string): Promise<ModelCreateResponse> {
  return requestJson<ModelCreateResponse>("/api/products/models", {
    method: "POST",
    body: JSON.stringify({ modelNo }),
  });
}

export async function updateModelNumber(modelId: number, modelNo: string): Promise<Pick<ProductModel, "id" | "modelNo">> {
  return requestJson<Pick<ProductModel, "id" | "modelNo">>(`/api/products/models/${modelId}`, {
    method: "PUT",
    body: JSON.stringify({ modelNo }),
  });
}

export async function deleteModelNumber(modelId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/products/models/${modelId}`, {
    method: "DELETE",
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

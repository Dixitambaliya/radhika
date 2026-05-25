import {
  buildLoginHref,
  clearStoredAuthToken,
  getStoredAuthToken,
} from "@/lib/client-auth";

export type InStockFilter = "all" | "true" | "false";
export type QuantityCompareFilter = "lt" | "gt";
export type LookupDataset = "models" | "colors" | "calibers";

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
  colorId: number | null;
  caliberId: number | null;
  type: string;
  quantity: string;
  description: string | null;
  color: string;
  caliber: string;
  inStock: boolean;
  hasDial: boolean;
  createdAt: string;
  updatedAt: string;
  images: ProductImage[];
}

export interface ProductPayload {
  modelId: number | null;
  modelNo: string;
  colorId: number | null;
  caliberId: number | null;
  type: string;
  quantity: string;
  description: string;
  color: string;
  caliber: string;
  inStock: boolean;
  hasDial: boolean;
  images: UploadedImage[];
}

export interface ProductFilters {
  q?: string;
  type?: string;
  color?: string;
  caliber?: string;
  inStock?: InStockFilter;
  hasDial?: InStockFilter;
  noImage?: "true" | "false";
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

export interface ProductColor {
  id: number;
  colorName: string;
  productCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ProductCaliber {
  id: number;
  caliberName: string;
  productCount: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface ActivityLog {
  id: number;
  productId: number;
  modelNo: string;
  type: string;
  action: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
}

export interface ColorCreateResponse {
  color: Pick<ProductColor, "id" | "colorName">;
  created: boolean;
}

export interface CaliberCreateResponse {
  caliber: Pick<ProductCaliber, "id" | "caliberName">;
  created: boolean;
}

export interface LookupDatasetItem {
  id: number;
  label: string;
  productCount: number;
}

export interface NotePayload {
  modelNumber: string;
  description: string;
}

export interface Note {
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
}

export interface NoteFilters {
  page?: number;
  pageSize?: number;
}

export interface PaginatedNotesResponse {
  items: Note[];
  pagination: PaginationMeta;
}

export interface LoginResponse {
  success: true;
  token: string;
  expiresIn: number;
  user: {
    username: string;
  };
}

function isFormData(body: RequestInit["body"]): body is FormData {
  return typeof FormData !== "undefined" && body instanceof FormData;
}

function attachAuthorizationHeader(path: string, headers: Headers): void {
  if (typeof window === "undefined" || headers.has("Authorization") || path === "/api/auth/login") {
    return;
  }

  const token = getStoredAuthToken();
  if (token) {
    headers.set("Authorization", `Bearer ${token}`);
  }
}

function handleUnauthorized(path: string): void {
  if (typeof window === "undefined" || path === "/api/auth/login") {
    return;
  }

  clearStoredAuthToken();

  if (window.location.pathname !== "/login") {
    window.location.assign(buildLoginHref(window.location.pathname));
  }
}

async function requestJson<T>(path: string, init?: RequestInit): Promise<T> {
  const headers = new Headers(init?.headers);
  const body = init?.body;
  const hasFormDataBody = isFormData(body);

  if (!hasFormDataBody && body !== undefined && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  attachAuthorizationHeader(path, headers);

  const response = await fetch(path, {
    ...init,
    headers,
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      handleUnauthorized(path);
    }
    const message = typeof data?.error === "string" ? data.error : "Request failed";
    throw new Error(message);
  }

  return data as T;
}

function buildInventoryFormData(payload: ProductPayload, imageFiles: File[]): FormData {
  const formData = new FormData();
  formData.set("modelId", payload.modelId ? String(payload.modelId) : "");
  formData.set("modelNo", payload.modelNo ?? "");
  formData.set("colorId", payload.colorId ? String(payload.colorId) : "");
  formData.set("color", payload.color ?? "");
  formData.set("caliberId", payload.caliberId ? String(payload.caliberId) : "");
  formData.set("caliber", payload.caliber ?? "");
  formData.set("type", payload.type ?? "");
  formData.set("quantity", payload.quantity ?? "");
  formData.set("description", payload.description ?? "");
  formData.set("inStock", payload.inStock ? "true" : "false");
  formData.set("hasDial", payload.hasDial ? "true" : "false");
  formData.set(
    "existingImageUrls",
    JSON.stringify(payload.images.map((image) => image.imageUrl)),
  );

  for (const file of imageFiles) {
    formData.append("images", file);
  }

  return formData;
}

function normalizeProductImage(image: Partial<ProductImage> & { id?: number; imageUrl?: string }): ProductImage {
  const imageId = Number(image.id ?? 0);
  const fileId = String((image.fileId ?? imageId) || "");
  return {
    id: imageId,
    imageUrl: String(image.imageUrl ?? ""),
    fileId,
  };
}

function normalizeProduct(product: Product): Product {
  return {
    ...product,
    images: Array.isArray(product.images) ? product.images.map((image) => normalizeProductImage(image)) : [],
  };
}

export async function getProducts(filters: ProductFilters): Promise<PaginatedProductsResponse> {
  const params = new URLSearchParams();

  if (filters.q?.trim()) {
    params.set("q", filters.q.trim());
  }

  if (filters.type?.trim()) {
    params.set("type", filters.type.trim());
  }

  if (filters.color?.trim()) {
    params.set("color", filters.color.trim());
  }

  if (filters.caliber?.trim()) {
    params.set("caliber", filters.caliber.trim());
  }

  if (filters.inStock && filters.inStock !== "all") {
    params.set("inStock", filters.inStock);
  }

  if (filters.hasDial && filters.hasDial !== "all") {
    params.set("hasDial", filters.hasDial);
  }

  if (filters.noImage === "true") {
    params.set("noImage", "true");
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
  const response = await requestJson<PaginatedProductsResponse>(`/api/inventory${query ? `?${query}` : ""}`);
  return {
    ...response,
    items: response.items.map((item) => normalizeProduct(item)),
  };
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

export async function getInventoryModels(): Promise<Array<{ id: number; modelNo: string }>> {
  return requestJson<Array<{ id: number; modelNo: string }>>("/api/inventory/models");
}

export async function getModelNumbers(): Promise<string[]> {
  const models = await getInventoryModels();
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

export async function getColors(query = ""): Promise<ProductColor[]> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }

  const suffix = params.toString();
  return requestJson<ProductColor[]>(`/api/products/colors${suffix ? `?${suffix}` : ""}`);
}

export async function createColorName(colorName: string): Promise<ColorCreateResponse> {
  return requestJson<ColorCreateResponse>("/api/products/colors", {
    method: "POST",
    body: JSON.stringify({ colorName }),
  });
}

export async function updateColorName(
  colorId: number,
  colorName: string,
): Promise<Pick<ProductColor, "id" | "colorName">> {
  return requestJson<Pick<ProductColor, "id" | "colorName">>(`/api/products/colors/${colorId}`, {
    method: "PUT",
    body: JSON.stringify({ colorName }),
  });
}

export async function deleteColorName(colorId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/products/colors/${colorId}`, {
    method: "DELETE",
  });
}

export async function getCalibers(query = ""): Promise<ProductCaliber[]> {
  const params = new URLSearchParams();
  if (query.trim()) {
    params.set("q", query.trim());
  }

  const suffix = params.toString();
  return requestJson<ProductCaliber[]>(`/api/products/calibers${suffix ? `?${suffix}` : ""}`);
}

export async function createCaliberName(caliberName: string): Promise<CaliberCreateResponse> {
  return requestJson<CaliberCreateResponse>("/api/products/calibers", {
    method: "POST",
    body: JSON.stringify({ caliberName }),
  });
}

export async function updateCaliberName(
  caliberId: number,
  caliberName: string,
): Promise<Pick<ProductCaliber, "id" | "caliberName">> {
  return requestJson<Pick<ProductCaliber, "id" | "caliberName">>(`/api/products/calibers/${caliberId}`, {
    method: "PUT",
    body: JSON.stringify({ caliberName }),
  });
}

export async function deleteCaliberName(caliberId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/products/calibers/${caliberId}`, {
    method: "DELETE",
  });
}

export async function getProductById(id: number): Promise<Product> {
  const response = await requestJson<Product>(`/api/inventory/${id}`);
  return normalizeProduct(response);
}

export async function createProduct(payload: ProductPayload, imageFiles: File[] = []): Promise<Product> {
  const formData = buildInventoryFormData(payload, imageFiles);
  const response = await requestJson<Product>("/api/inventory", {
    method: "POST",
    body: formData,
  });
  return normalizeProduct(response);
}

export async function updateProduct(id: number, payload: ProductPayload, imageFiles: File[] = []): Promise<Product> {
  const formData = buildInventoryFormData(payload, imageFiles);
  const response = await requestJson<Product>(`/api/inventory/${id}`, {
    method: "PUT",
    body: formData,
  });
  return normalizeProduct(response);
}

export async function deleteProduct(id: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/inventory/${id}`, {
    method: "DELETE",
  });
}

export async function addProductImage(
  productId: number,
  image: UploadedImage,
): Promise<ProductImage> {
  const response = await requestJson<ProductImage>(`/api/products/${productId}/images`, {
    method: "POST",
    body: JSON.stringify({
      imageUrl: image.imageUrl,
      fileId: image.fileId,
    }),
  });
  return normalizeProductImage(response);
}

export async function deleteProductImage(imageId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/product-images/${imageId}`, {
    method: "DELETE",
  });
}

export async function getLookupDataset(
  dataset: LookupDataset,
  signal?: AbortSignal,
): Promise<LookupDatasetItem[]> {
  return requestJson<LookupDatasetItem[]>(`/api/lookups/${dataset}`, { signal });
}

export async function login(username: string, password: string): Promise<LoginResponse> {
  return requestJson<LoginResponse>("/api/auth/login", {
    method: "POST",
    body: JSON.stringify({ username, password }),
  });
}

export async function logout(): Promise<void> {
  await requestJson<{ success: true }>("/api/auth/logout", {
    method: "POST",
  });
}

export async function createNote(payload: NotePayload): Promise<{
  id: number;
  modelNumber: string;
  description: string;
  createdAt: string;
}> {
  return requestJson("/api/notes", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function getNotes(filters: NoteFilters = {}): Promise<PaginatedNotesResponse> {
  const params = new URLSearchParams();

  if (typeof filters.page === "number" && Number.isInteger(filters.page) && filters.page > 0) {
    params.set("page", String(filters.page));
  }

  if (
    typeof filters.pageSize === "number" &&
    Number.isInteger(filters.pageSize) &&
    filters.pageSize > 0
  ) {
    params.set("pageSize", String(filters.pageSize));
  }

  const suffix = params.toString();
  return requestJson<PaginatedNotesResponse>(`/api/notes${suffix ? `?${suffix}` : ""}`);
}

export async function getRecentProducts(days = 7): Promise<Product[]> {
  const response = await requestJson<Product[]>(`/api/products/recent?days=${days}`);
  return response.map((item) => normalizeProduct(item));
}

export async function getActivityLogs(days = 7): Promise<ActivityLog[]> {
  return requestJson<ActivityLog[]>(`/api/activity-logs?days=${days}`);
}

export async function updateNote(noteId: number, payload: NotePayload): Promise<Note> {
  return requestJson<Note>(`/api/notes/${noteId}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export async function deleteNote(noteId: number): Promise<void> {
  await requestJson<{ message: string }>(`/api/notes/${noteId}`, {
    method: "DELETE",
  });
}

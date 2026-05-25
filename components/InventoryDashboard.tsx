"use client";

import { FormEvent, Key, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Input,
  Modal,
  ModalBody,
  ModalContent,
  ModalFooter,
  ModalHeader,
  Pagination,
  Switch,
  Tab,
  Table,
  TableBody,
  TableCell,
  TableColumn,
  TableHeader,
  TableRow,
  Tabs,
} from "@heroui/react";
import {
  createCaliberName,
  createColorName,
  createModelNumber,
  deleteCaliberName,
  deleteColorName,
  deleteModelNumber,
  deleteProduct,
  getModels,
  getCalibers,
  getColors,
  getProductById,
  getProductTypes,
  updateCaliberName,
  updateColorName,
  updateModelNumber,
  getProducts,
  updateProduct,
  type InStockFilter,
  type PaginationMeta,
  type Product,
  type ProductTypeOption,
  type ProductModel,
  type ProductColor,
  type ProductCaliber,
  type QuantityCompareFilter,
  type ProductImage,
  type ProductPayload,
} from "@/lib/api";
import { deriveInStockFromQuantity } from "@/lib/stock-status";
import { appToast } from "@/lib/toast";
import { statusStripClassName, surfaceCardClassName } from "@/lib/ui-classes";

const EMPTY_EDIT_FORM: ProductPayload = {
  modelId: null,
  modelNo: "",
  colorId: null,
  caliberId: null,
  type: "",
  quantity: "",
  description: "",
  color: "",
  caliber: "",
  inStock: true,
  hasDial: false,
  images: [],
};

const DEFAULT_PAGE_SIZE = 10;
const ALL_RESULTS_PAGE_SIZE = 10000;
type QuantityCompareUiFilter = "none" | QuantityCompareFilter;

const INITIAL_PAGINATION: PaginationMeta = {
  page: 1,
  pageSize: DEFAULT_PAGE_SIZE,
  totalItems: 0,
  totalPages: 0,
  hasNextPage: false,
  hasPreviousPage: false,
};

function toEditForm(product: Product): ProductPayload {
  return {
    modelId: product.modelId,
    modelNo: product.modelNo,
    colorId: product.colorId,
    caliberId: product.caliberId,
    type: product.type,
    quantity: product.quantity,
    description: "",
    color: product.color,
    caliber: product.caliber,
    inStock: product.inStock,
    hasDial: product.hasDial,
    images: product.images.map((image) => ({
      imageUrl: image.imageUrl,
      fileId: image.fileId,
    })),
  };
}

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return value;
  }
  return date.toLocaleDateString();
}

function normalizeLookupText(value: string): string {
  return value.trim().toLowerCase();
}

function sortModels(rows: ProductModel[]): ProductModel[] {
  return [...rows].sort((left, right) => left.modelNo.localeCompare(right.modelNo));
}

function sortColors(rows: ProductColor[]): ProductColor[] {
  return [...rows].sort((left, right) => left.colorName.localeCompare(right.colorName));
}

function sortCalibers(rows: ProductCaliber[]): ProductCaliber[] {
  return [...rows].sort((left, right) => left.caliberName.localeCompare(right.caliberName));
}

function getPendingFileKey(file: File): string {
  return `${file.name}-${file.size}-${file.lastModified}`;
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" className="h-4 w-4" aria-hidden="true">
      <path
        d="M12 3v12m0 0 4-4m-4 4-4-4M5 20h14"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type FileSystemWritableFileStreamLike = {
  write: (data: Blob) => Promise<void>;
  close: () => Promise<void>;
};

type FileSystemFileHandleLike = {
  createWritable: () => Promise<FileSystemWritableFileStreamLike>;
};

type FileSystemDirectoryHandleLike = {
  getFileHandle: (name: string, options: { create: boolean }) => Promise<FileSystemFileHandleLike>;
};

type WindowWithDirectoryPicker = Window & {
  showDirectoryPicker?: () => Promise<FileSystemDirectoryHandleLike>;
};

type NavigatorWithShare = Navigator & {
  share?: (data?: ShareData) => Promise<void>;
  canShare?: (data?: ShareData) => boolean;
};

type DownloadQueueItem = {
  imageUrl: string;
  fileNameBase: string;
};

function sanitizeFileNamePart(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

function inferFileExtension(url: string, mimeType: string): string {
  const path = url.split("?")[0] ?? "";
  const fileName = path.split("/").pop() ?? "";
  const extension = fileName.includes(".") ? fileName.split(".").pop()?.toLowerCase() ?? "" : "";
  if (extension && extension.length <= 5) {
    return extension;
  }

  if (mimeType.includes("png")) {
    return "png";
  }
  if (mimeType.includes("webp")) {
    return "webp";
  }
  return "jpg";
}

async function fetchDownloadBlob(entry: DownloadQueueItem, index: number) {
  const response = await fetch(entry.imageUrl);
  if (!response.ok) {
    throw new Error(`Failed to download image ${index + 1}.`);
  }

  const blob = await response.blob();
  const extension = inferFileExtension(entry.imageUrl, blob.type);
  return {
    blob,
    fileName: `${entry.fileNameBase}.${extension}`,
  };
}

function triggerBrowserFileDownload(blob: Blob, fileName: string) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.rel = "noopener";
  anchor.style.display = "none";
  document.body.append(anchor);
  anchor.click();
  anchor.remove();

  window.setTimeout(() => {
    URL.revokeObjectURL(objectUrl);
  }, 1_000);
}

async function shareOrDownloadArchive(blob: Blob, fileName: string) {
  const shareNavigator = navigator as NavigatorWithShare;
  if (typeof File !== "undefined") {
    const archiveFile = new File([blob], fileName, { type: "application/zip" });
    if (shareNavigator.share && shareNavigator.canShare?.({ files: [archiveFile] })) {
      await shareNavigator.share({
        files: [archiveFile],
        title: fileName,
      });
      return;
    }
  }

  triggerBrowserFileDownload(blob, fileName);
}

export default function InventoryDashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [caliberFilter, setCaliberFilter] = useState("");
  const [typeOptions, setTypeOptions] = useState<ProductTypeOption[]>([]);
  const [colorOptions, setColorOptions] = useState<ProductColor[]>([]);
  const [caliberOptions, setCaliberOptions] = useState<ProductCaliber[]>([]);
  const [inStockFilter, setInStockFilter] = useState<InStockFilter>("all");
  const [hasDialFilter, setHasDialFilter] = useState<InStockFilter>("all");
  const [noImageFilter, setNoImageFilter] = useState(false);
  const [quantityCompare, setQuantityCompare] = useState<QuantityCompareUiFilter>("none");
  const [quantityFilterValue, setQuantityFilterValue] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [pagination, setPagination] = useState<PaginationMeta>(INITIAL_PAGINATION);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editingImages, setEditingImages] = useState<ProductImage[]>([]);
  const [editForm, setEditForm] = useState<ProductPayload>(EMPTY_EDIT_FORM);
  const [pendingEditFiles, setPendingEditFiles] = useState<File[]>([]);
  const [loadingEditDetails, setLoadingEditDetails] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [deleteCandidate, setDeleteCandidate] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const [previewCandidate, setPreviewCandidate] = useState<Product | null>(null);
  const [previewImageIndex, setPreviewImageIndex] = useState(0);
  const [downloadCandidate, setDownloadCandidate] = useState<Product | null>(null);
  const [selectedDownloadImageIds, setSelectedDownloadImageIds] = useState<number[]>([]);
  const [selectedProductIds, setSelectedProductIds] = useState<number[]>([]);
  const [downloadingImages, setDownloadingImages] = useState(false);
  const autoEditInStock = deriveInStockFromQuantity(editForm.quantity, editForm.inStock);
  const editRequestRef = useRef(0);
  const submitEditRef = useRef<() => void>(() => {});
  const savingEditRef = useRef(savingEdit);
  const loadingEditDetailsRef = useRef(loadingEditDetails);
  savingEditRef.current = savingEdit;
  loadingEditDetailsRef.current = loadingEditDetails;
  const selectAllDownloadCheckboxRef = useRef<HTMLInputElement | null>(null);
  const selectAllProductsCheckboxRef = useRef<HTMLInputElement | null>(null);
  const selectAllProductsTableCheckboxRef = useRef<HTMLInputElement | null>(null);

  const [lookupTab, setLookupTab] = useState<"models" | "colors" | "calibers">("models");
  const [models, setModels] = useState<ProductModel[]>([]);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);

  const [newModelInput, setNewModelInput] = useState("");
  const [lookupModelFilter, setLookupModelFilter] = useState("");
  const [creatingModel, setCreatingModel] = useState(false);
  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [editingModelNo, setEditingModelNo] = useState("");
  const [savingModelId, setSavingModelId] = useState<number | null>(null);
  const [deletingModelId, setDeletingModelId] = useState<number | null>(null);

  const [newColorInput, setNewColorInput] = useState("");
  const [lookupColorFilter, setLookupColorFilter] = useState("");
  const [creatingColor, setCreatingColor] = useState(false);
  const [editingColorId, setEditingColorId] = useState<number | null>(null);
  const [editingColorName, setEditingColorName] = useState("");
  const [savingColorId, setSavingColorId] = useState<number | null>(null);
  const [deletingColorId, setDeletingColorId] = useState<number | null>(null);

  const [newCaliberInput, setNewCaliberInput] = useState("");
  const [lookupCaliberFilter, setLookupCaliberFilter] = useState("");
  const [creatingCaliber, setCreatingCaliber] = useState(false);
  const [editingCaliberId, setEditingCaliberId] = useState<number | null>(null);
  const [editingCaliberName, setEditingCaliberName] = useState("");
  const [savingCaliberId, setSavingCaliberId] = useState<number | null>(null);
  const [deletingCaliberId, setDeletingCaliberId] = useState<number | null>(null);

  const filterFieldClassNames = {
    inputWrapper:
      "min-h-12 bg-white px-2 shadow-none border-none ring-0 focus-within:ring-0 focus-within:shadow-none data-[focus=true]:border-none data-[focus=true]:ring-0",
    input: "outline-none focus:outline-none focus:ring-0 focus-visible:outline-none",
  };

  const editFieldClassNames = {
    inputWrapper: "min-h-12 bg-white px-3 shadow-none",
  };

  const stockTabSharedClassName =
    "h-10 w-full min-w-0 border px-2 text-xs font-semibold transition-colors sm:min-w-[140px] sm:w-auto sm:text-sm data-[focus-visible=true]:outline-none data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-sky-500/35";
  const quantityTabSharedClassName =
    "h-9 min-w-[88px] border px-2 font-semibold text-xs transition-colors data-[focus-visible=true]:outline-none data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-sky-500/35 sm:text-sm";

  const paginationRangeLabel = useMemo(() => {
    if (!pagination.totalItems) {
      return "Showing 0 to 0 of 0";
    }

    const start = (pagination.page - 1) * pagination.pageSize + 1;
    const end = Math.min(pagination.totalItems, pagination.page * pagination.pageSize);
    return `Showing ${start} to ${end} of ${pagination.totalItems}`;
  }, [pagination]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const quantityAmount = quantityFilterValue.trim();
      const includeQuantityFilter = quantityCompare !== "none" && quantityAmount.length > 0;
      const parsedQuantityValue = Number(quantityAmount);
      const isQuantityValueValid = Number.isFinite(parsedQuantityValue) && parsedQuantityValue >= 0;

      // When any filter/search is active, fetch all matching results on a single page.
      const isFilterActive =
        query.trim().length > 0 ||
        typeFilter.trim().length > 0 ||
        colorFilter.trim().length > 0 ||
        caliberFilter.trim().length > 0 ||
        inStockFilter !== "all" ||
        hasDialFilter !== "all" ||
        noImageFilter ||
        (includeQuantityFilter && isQuantityValueValid);

      const effectivePageSize = isFilterActive ? ALL_RESULTS_PAGE_SIZE : DEFAULT_PAGE_SIZE;
      const effectivePage = isFilterActive ? 1 : currentPage;

      const [response, fetchedTypes, fetchedColors, fetchedCalibers] = await Promise.all([
        getProducts({
          q: query,
          type: typeFilter,
          color: colorFilter,
          caliber: caliberFilter,
          inStock: inStockFilter,
          hasDial: hasDialFilter,
          noImage: noImageFilter ? "true" : "false",
          quantityCompare: includeQuantityFilter && isQuantityValueValid ? quantityCompare : undefined,
          quantityValue: includeQuantityFilter && isQuantityValueValid ? parsedQuantityValue : undefined,
          page: effectivePage,
          pageSize: effectivePageSize,
        }),
        getProductTypes(),
        getColors(),
        getCalibers(),
      ]);
      setProducts(response.items);
      setPagination(response.pagination);
      setTypeOptions(fetchedTypes);
      setColorOptions(sortColors(fetchedColors));
      setCaliberOptions(sortCalibers(fetchedCalibers));

      if (response.pagination.page !== currentPage) {
        setCurrentPage(response.pagination.page);
      }
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [
    caliberFilter,
    colorFilter,
    currentPage,
    hasDialFilter,
    inStockFilter,
    noImageFilter,
    query,
    quantityCompare,
    quantityFilterValue,
    typeFilter,
  ]);

  const pendingEditPreviews = useMemo(
    () =>
      pendingEditFiles.map((file) => ({
        key: getPendingFileKey(file),
        file,
        previewUrl: URL.createObjectURL(file),
      })),
    [pendingEditFiles],
  );

  useEffect(() => {
    return () => {
      for (const preview of pendingEditPreviews) {
        URL.revokeObjectURL(preview.previewUrl);
      }
    };
  }, [pendingEditPreviews]);

  useEffect(() => {
    loadProducts().catch((effectError) => {
      setError(effectError instanceof Error ? effectError.message : "Failed to load inventory");
    });
  }, [loadProducts]);

  useEffect(() => {
    void loadLookupModels();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function startEdit(product: Product) {
    const requestId = ++editRequestRef.current;
    setEditingId(product.id);
    setEditingProduct(product);
    setEditingImages(product.images);
    setEditForm(toEditForm(product));
    setPendingEditFiles([]);
    setLoadingEditDetails(true);
    setError(null);

    try {
      const fullProduct = await getProductById(product.id);
      if (editRequestRef.current !== requestId) {
        return;
      }

      setEditingProduct(fullProduct);
      setEditingImages(fullProduct.images);
      setEditForm(toEditForm(fullProduct));
    } catch (loadError) {
      if (editRequestRef.current !== requestId) {
        return;
      }

      const message = loadError instanceof Error ? loadError.message : "Failed to load product details";
      setError(message);
      appToast("error", {
        title: "Unable to load full product details",
        description: message,
      });
    } finally {
      if (editRequestRef.current === requestId) {
        setLoadingEditDetails(false);
      }
    }
  }

  function stopEdit() {
    editRequestRef.current += 1;
    setEditingId(null);
    setEditingProduct(null);
    setEditingImages([]);
    setEditForm(EMPTY_EDIT_FORM);
    setPendingEditFiles([]);
    setLoadingEditDetails(false);
    setSavingEdit(false);
  }

  function updateEditField<K extends keyof ProductPayload>(field: K, value: ProductPayload[K]) {
    setEditForm((current) => ({
      ...current,
      [field]: value,
    }));
  }

  async function submitFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const quantityAmount = quantityFilterValue.trim();
    const hasQuantityAmount = quantityAmount.length > 0;
    const hasQuantityCompare = quantityCompare !== "none";

    if (hasQuantityAmount !== hasQuantityCompare) {
      setError("Select both quantity condition and amount to apply quantity filtering.");
      return;
    }

    if (hasQuantityAmount) {
      const parsedQuantityValue = Number(quantityAmount);
      if (!Number.isFinite(parsedQuantityValue) || parsedQuantityValue < 0) {
        setError("Quantity amount must be a valid non-negative number.");
        return;
      }
    }

    if (currentPage !== 1) {
      setCurrentPage(1);
      return;
    }

    await loadProducts();
  }

  async function submitEdit() {
    if (!editingId) {
      return;
    }

    setSavingEdit(true);
    setError(null);
    setNotice(null);

    try {
      await updateProduct(
        editingId,
        {
          ...editForm,
          inStock: autoEditInStock,
        },
        pendingEditFiles,
      );
      setNotice("Product updated.");
      appToast("success", {
        title: "Product updated",
        description: `${editForm.quantity} (${editForm.modelNo}) saved successfully.`,
      });
      stopEdit();
      await loadProducts();
    } catch (editError) {
      const message = editError instanceof Error ? editError.message : "Failed to update product";
      setError(message);
      appToast("error", {
        title: "Update failed",
        description: message,
      });
      setSavingEdit(false);
    }
  }

  function askDelete(product: Product) {
    setDeleteCandidate(product);
  }

  function closeDeleteModal() {
    if (deletingProduct) {
      return;
    }
    setDeleteCandidate(null);
  }

  async function confirmDelete() {
    if (!deleteCandidate) {
      return;
    }

    const deleting = deleteCandidate;
    setDeletingProduct(true);
    setError(null);
    setNotice(null);

    try {
      await deleteProduct(deleting.id);
      setNotice("Product deleted.");
      appToast("success", {
        title: "Product deleted",
        description: `${deleting.quantity} (${deleting.modelNo}) removed from inventory.`,
      });
      if (editingId === deleting.id) {
        stopEdit();
      }
      setDeleteCandidate(null);
      await loadProducts();
    } catch (deleteError) {
      const message = deleteError instanceof Error ? deleteError.message : "Failed to delete product";
      setError(message);
      appToast("error", {
        title: "Delete failed",
        description: message,
      });
    } finally {
      setDeletingProduct(false);
    }
  }

  function handleEditFileSelection(files: FileList | null) {
    if (!files?.length) {
      return;
    }

    const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
    const existingKeys = new Set(pendingEditFiles.map(getPendingFileKey));
    const nextFiles = [...pendingEditFiles];

    for (const file of Array.from(files)) {
      if (!allowedTypes.has(file.type)) {
        appToast("warning", {
          title: "Invalid image type",
          description: `${file.name} must be jpg, png, or webp.`,
        });
        continue;
      }

      if (file.size > 5 * 1024 * 1024) {
        appToast("warning", {
          title: "Image too large",
          description: `${file.name} exceeds 5MB.`,
        });
        continue;
      }

      const key = getPendingFileKey(file);
      if (existingKeys.has(key)) {
        continue;
      }

      existingKeys.add(key);
      nextFiles.push(file);
    }

    setPendingEditFiles(nextFiles);
  }

  function removePendingEditFile(file: File) {
    const key = getPendingFileKey(file);
    setPendingEditFiles((current) => current.filter((entry) => getPendingFileKey(entry) !== key));
  }

  function removeExistingEditImage(image: ProductImage) {
    setEditingImages((currentImages) => {
      const nextImages = currentImages.filter((entry) => entry.id !== image.id);
      setEditingProduct((currentProduct) =>
        currentProduct ? { ...currentProduct, images: nextImages } : currentProduct,
      );
      setEditForm((currentForm) => ({
        ...currentForm,
        images: nextImages.map((entry) => ({
          imageUrl: entry.imageUrl,
          fileId: entry.fileId,
        })),
      }));
      return nextImages;
    });
    appToast("warning", {
      title: "Image removed",
      description: "Image will be removed when you save changes.",
    });
  }

  const selectedDownloadImages = useMemo(() => {
    if (!downloadCandidate) {
      return [];
    }

    const selectedIds = new Set(selectedDownloadImageIds);
    return downloadCandidate.images
      .map((image, index) => ({
        image,
        displayIndex: index + 1,
      }))
      .filter(({ image }) => selectedIds.has(image.id));
  }, [downloadCandidate, selectedDownloadImageIds]);

  const allDownloadImagesSelected =
    !!downloadCandidate &&
    downloadCandidate.images.length > 0 &&
    selectedDownloadImages.length === downloadCandidate.images.length;
  const someDownloadImagesSelected =
    selectedDownloadImages.length > 0 && !allDownloadImagesSelected;
  const selectedProducts = useMemo(() => {
    const selectedIds = new Set(selectedProductIds);
    return products.filter((product) => selectedIds.has(product.id));
  }, [products, selectedProductIds]);
  const allVisibleProductsSelected = products.length > 0 && selectedProducts.length === products.length;
  const someVisibleProductsSelected =
    selectedProducts.length > 0 && !allVisibleProductsSelected;

  useEffect(() => {
    if (selectAllDownloadCheckboxRef.current) {
      selectAllDownloadCheckboxRef.current.indeterminate = someDownloadImagesSelected;
    }
  }, [someDownloadImagesSelected]);

  useEffect(() => {
    if (selectAllProductsCheckboxRef.current) {
      selectAllProductsCheckboxRef.current.indeterminate = someVisibleProductsSelected;
    }
    if (selectAllProductsTableCheckboxRef.current) {
      selectAllProductsTableCheckboxRef.current.indeterminate = someVisibleProductsSelected;
    }
  }, [someVisibleProductsSelected]);

  useEffect(() => {
    const visibleProductIds = new Set(products.map((product) => product.id));
    setSelectedProductIds((current) => {
      const next = current.filter((id) => visibleProductIds.has(id));
      return next.length === current.length ? current : next;
    });
  }, [products]);

  useEffect(() => {
    submitEditRef.current = () => { void submitEdit(); };
  });

  useEffect(() => {
    if (!editingId) return;

    function handleEditKeyDown(e: KeyboardEvent) {
      if (e.key !== "Enter") return;
      if (savingEditRef.current || loadingEditDetailsRef.current) return;
      const target = e.target as HTMLElement;
      if (target.tagName === "TEXTAREA" || target.tagName === "SELECT") return;
      e.preventDefault();
      submitEditRef.current();
    }

    document.addEventListener("keydown", handleEditKeyDown);
    return () => document.removeEventListener("keydown", handleEditKeyDown);
  }, [editingId]);

  function openPreview(product: Product, showMissingToast = true) {
    if (!product.images.length) {
      if (showMissingToast) {
        appToast("warning", {
          title: "No images",
          description: "This product does not have images to preview.",
        });
      }
      return;
    }

    setPreviewCandidate(product);
    setPreviewImageIndex(0);
  }

  function openDownloadModal(product: Product) {
    if (!product.images.length) {
      appToast("warning", {
        title: "No images",
        description: "This product does not have images to download.",
      });
      return;
    }

    setDownloadCandidate(product);
    setSelectedDownloadImageIds(product.images.map((image) => image.id));
  }

  function toggleAllDownloadImages() {
    if (!downloadCandidate) {
      return;
    }

    const allImageIds = downloadCandidate.images.map((image) => image.id);
    setSelectedDownloadImageIds((current) => {
      const allSelected = allImageIds.every((imageId) => current.includes(imageId));
      return allSelected ? [] : allImageIds;
    });
  }

  function toggleDownloadImage(imageId: number) {
    setSelectedDownloadImageIds((current) =>
      current.includes(imageId) ? current.filter((id) => id !== imageId) : [...current, imageId],
    );
  }

  function toggleProductSelection(productId: number) {
    setSelectedProductIds((current) =>
      current.includes(productId) ? current.filter((id) => id !== productId) : [...current, productId],
    );
  }

  function toggleAllVisibleProducts() {
    const visibleProductIds = products.map((product) => product.id);
    setSelectedProductIds((current) => {
      const allSelected = visibleProductIds.length > 0 && visibleProductIds.every((id) => current.includes(id));
      return allSelected ? [] : visibleProductIds;
    });
  }

  async function saveDownloadQueue(entries: DownloadQueueItem[], archiveName: string) {
    const pickerWindow = window as WindowWithDirectoryPicker;
    if (pickerWindow.showDirectoryPicker) {
      const directoryHandle = await pickerWindow.showDirectoryPicker();

      for (let index = 0; index < entries.length; index += 1) {
        const { blob, fileName } = await fetchDownloadBlob(entries[index], index);
        const fileHandle = await directoryHandle.getFileHandle(fileName, { create: true });
        const writable = await fileHandle.createWritable();
        await writable.write(blob);
        await writable.close();
      }

      return;
    }

    const { default: JSZip } = await import("jszip");
    const zip = new JSZip();
    for (let index = 0; index < entries.length; index += 1) {
      const { blob, fileName } = await fetchDownloadBlob(entries[index], index);
      zip.file(fileName, blob);
    }

    const zipBlob = await zip.generateAsync({ type: "blob" });
    const safeArchiveName = sanitizeFileNamePart(archiveName) || "images";
    await shareOrDownloadArchive(zipBlob, `${safeArchiveName}.zip`);
  }

  async function downloadSelectedImages() {
    if (!downloadCandidate) {
      return;
    }

    if (!selectedDownloadImages.length) {
      appToast("warning", {
        title: "Select images",
        description: "Select at least one image to download.",
      });
      return;
    }

    setDownloadingImages(true);

    try {
      const modelSlug = sanitizeFileNamePart(downloadCandidate.modelNo) || `product-${downloadCandidate.id}`;
      const sequencePadLength = Math.max(2, String(downloadCandidate.images.length).length);
      const entries: DownloadQueueItem[] = [];
      for (let index = 0; index < selectedDownloadImages.length; index += 1) {
        const { image, displayIndex } = selectedDownloadImages[index];
        entries.push({
          imageUrl: image.imageUrl,
          fileNameBase: `${modelSlug}-${String(displayIndex).padStart(sequencePadLength, "0")}`,
        });
      }

      await saveDownloadQueue(entries, `${modelSlug}-images`);

      appToast("success", {
        title: "Download complete",
        description: `${selectedDownloadImages.length} image(s) saved.`,
      });
      setDownloadCandidate(null);
      setSelectedDownloadImageIds([]);
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        appToast("info", {
          title: "Download canceled",
          description: "No files were downloaded.",
        });
      } else {
        appToast("error", {
          title: "Download failed",
          description: error instanceof Error ? error.message : "Unable to download images.",
        });
      }
    } finally {
      setDownloadingImages(false);
    }
  }

  async function downloadSelectedProductsImages() {
    if (!selectedProducts.length) {
      appToast("warning", {
        title: "Select products",
        description: "Select at least one product from the list to download its images.",
      });
      return;
    }

    const totalImageCount = selectedProducts.reduce((sum, product) => sum + product.images.length, 0);
    if (!totalImageCount) {
      appToast("warning", {
        title: "No images",
        description: "The selected products do not have images to download.",
      });
      return;
    }

    setDownloadingImages(true);

    try {
      const globalPadLength = Math.max(2, String(totalImageCount).length);
      let globalIndex = 1;
      const entries: DownloadQueueItem[] = [];

      for (let productIndex = 0; productIndex < selectedProducts.length; productIndex += 1) {
        const product = selectedProducts[productIndex];
        const modelSlug = sanitizeFileNamePart(product.modelNo) || `product-${product.id}`;
        const productPadLength = Math.max(2, String(product.images.length).length);

        for (let imageIndex = 0; imageIndex < product.images.length; imageIndex += 1) {
          const image = product.images[imageIndex];
          entries.push({
            imageUrl: image.imageUrl,
            fileNameBase: `${String(globalIndex).padStart(globalPadLength, "0")}-${modelSlug}-${String(
              imageIndex + 1,
            ).padStart(productPadLength, "0")}`,
          });
          globalIndex += 1;
        }
      }

      await saveDownloadQueue(entries, "selected-products-images");

      appToast("success", {
        title: "Download complete",
        description: `${entries.length} image(s) saved from ${selectedProducts.length} product(s).`,
      });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") {
        appToast("info", {
          title: "Download canceled",
          description: "No files were downloaded.",
        });
      } else {
        appToast("error", {
          title: "Download failed",
          description: error instanceof Error ? error.message : "Unable to download images.",
        });
      }
    } finally {
      setDownloadingImages(false);
    }
  }

  const filteredLookupModels = useMemo(() => {
    const token = normalizeLookupText(lookupModelFilter);
    if (!token) {
      return models;
    }

    return models.filter((model) => normalizeLookupText(model.modelNo).includes(token));
  }, [lookupModelFilter, models]);

  const filteredLookupColors = useMemo(() => {
    const token = normalizeLookupText(lookupColorFilter);
    if (!token) {
      return colorOptions;
    }

    return colorOptions.filter((color) => normalizeLookupText(color.colorName).includes(token));
  }, [colorOptions, lookupColorFilter]);

  const filteredLookupCalibers = useMemo(() => {
    const token = normalizeLookupText(lookupCaliberFilter);
    if (!token) {
      return caliberOptions;
    }

    return caliberOptions.filter((caliber) =>
      normalizeLookupText(caliber.caliberName).includes(token),
    );
  }, [caliberOptions, lookupCaliberFilter]);

  const loadLookupModels = useCallback(
    async (force = false) => {
      if (loadingModels || (modelsLoaded && !force)) {
        return;
      }

      setLoadingModels(true);
      try {
        const rows = await getModels();
        setModels(sortModels(rows));
        setModelsLoaded(true);
      } catch (loadError) {
        appToast("error", {
          title: "Failed to load models",
          description: loadError instanceof Error ? loadError.message : "Please try again.",
        });
      } finally {
        setLoadingModels(false);
      }
    },
    [loadingModels, modelsLoaded],
  );

  async function refreshLookupColors(): Promise<void> {
    const rows = await getColors();
    setColorOptions(sortColors(rows));
  }

  async function refreshLookupCalibers(): Promise<void> {
    const rows = await getCalibers();
    setCaliberOptions(sortCalibers(rows));
  }

  function handleLookupTabChange(key: Key) {
    const nextTab = String(key) as "models" | "colors" | "calibers";
    setLookupTab(nextTab);

    if (nextTab === "models") {
      void loadLookupModels(true);
      return;
    }

    if (nextTab === "colors") {
      void refreshLookupColors();
      return;
    }

    void refreshLookupCalibers();
  }

  async function handleCreateLookupModel() {
    const modelNo = newModelInput.trim();
    if (!modelNo) {
      appToast("warning", {
        title: "Model required",
        description: "Type a model number to add.",
      });
      return;
    }

    setCreatingModel(true);
    try {
      const response = await createModelNumber(modelNo);
      setModels((current) => {
        const created: ProductModel = {
          id: response.model.id,
          modelNo: response.model.modelNo,
          productCount: 0,
        };
        const withoutCurrent = current.filter((entry) => entry.id !== created.id);
        return sortModels([created, ...withoutCurrent]);
      });
      setNewModelInput("");
      appToast(response.created ? "success" : "info", {
        title: response.created ? "Model created" : "Model already exists",
        description: response.model.modelNo,
      });
      await loadProducts();
    } catch (createError) {
      appToast("error", {
        title: "Model create failed",
        description: createError instanceof Error ? createError.message : "Please try again.",
      });
    } finally {
      setCreatingModel(false);
    }
  }

  async function saveLookupModelEdit(modelId: number) {
    const modelNo = editingModelNo.trim();
    if (!modelNo) {
      appToast("warning", {
        title: "Model required",
        description: "Model number cannot be empty.",
      });
      return;
    }

    setSavingModelId(modelId);
    try {
      const updated = await updateModelNumber(modelId, modelNo);
      setModels((current) =>
        sortModels(
          current.map((model) =>
            model.id === modelId ? { ...model, modelNo: updated.modelNo } : model,
          ),
        ),
      );
      setEditingModelId(null);
      setEditingModelNo("");
      appToast("success", {
        title: "Model updated",
        description: updated.modelNo,
      });
      await loadProducts();
    } catch (updateError) {
      appToast("error", {
        title: "Model update failed",
        description: updateError instanceof Error ? updateError.message : "Please try again.",
      });
    } finally {
      setSavingModelId(null);
    }
  }

  async function removeLookupModel(model: ProductModel) {
    const shouldDelete = window.confirm(
      `Delete model "${model.modelNo}"? This will fail if products are still using it.`,
    );
    if (!shouldDelete) {
      return;
    }

    setDeletingModelId(model.id);
    try {
      await deleteModelNumber(model.id);
      setModels((current) => current.filter((entry) => entry.id !== model.id));
      appToast("success", {
        title: "Model deleted",
        description: model.modelNo,
      });
      await loadProducts();
    } catch (deleteError) {
      appToast("error", {
        title: "Model delete failed",
        description: deleteError instanceof Error ? deleteError.message : "Please try again.",
      });
    } finally {
      setDeletingModelId(null);
    }
  }

  async function handleCreateLookupColor() {
    const colorName = newColorInput.trim();
    if (!colorName) {
      appToast("warning", {
        title: "Color required",
        description: "Type a color to add.",
      });
      return;
    }

    setCreatingColor(true);
    try {
      const response = await createColorName(colorName);
      const created: ProductColor = {
        id: response.color.id,
        colorName: response.color.colorName,
        productCount: 0,
      };
      setColorOptions((current) => {
        const withoutCurrent = current.filter((entry) => entry.id !== created.id);
        return sortColors([created, ...withoutCurrent]);
      });
      setNewColorInput("");
      appToast(response.created ? "success" : "info", {
        title: response.created ? "Color created" : "Color already exists",
        description: response.color.colorName,
      });
      await loadProducts();
    } catch (createError) {
      appToast("error", {
        title: "Color create failed",
        description: createError instanceof Error ? createError.message : "Please try again.",
      });
    } finally {
      setCreatingColor(false);
    }
  }

  async function saveLookupColorEdit(colorId: number) {
    const colorName = editingColorName.trim();
    if (!colorName) {
      appToast("warning", {
        title: "Color required",
        description: "Color cannot be empty.",
      });
      return;
    }

    setSavingColorId(colorId);
    try {
      const updated = await updateColorName(colorId, colorName);
      setColorOptions((current) =>
        sortColors(
          current.map((color) =>
            color.id === colorId ? { ...color, colorName: updated.colorName } : color,
          ),
        ),
      );
      setEditingColorId(null);
      setEditingColorName("");
      appToast("success", {
        title: "Color updated",
        description: updated.colorName,
      });
      await loadProducts();
    } catch (updateError) {
      appToast("error", {
        title: "Color update failed",
        description: updateError instanceof Error ? updateError.message : "Please try again.",
      });
    } finally {
      setSavingColorId(null);
    }
  }

  async function removeLookupColor(color: ProductColor) {
    const shouldDelete = window.confirm(
      `Delete color "${color.colorName}"? This will fail if products are still using it.`,
    );
    if (!shouldDelete) {
      return;
    }

    setDeletingColorId(color.id);
    try {
      await deleteColorName(color.id);
      setColorOptions((current) => current.filter((entry) => entry.id !== color.id));
      appToast("success", {
        title: "Color deleted",
        description: color.colorName,
      });
      await loadProducts();
    } catch (deleteError) {
      appToast("error", {
        title: "Color delete failed",
        description: deleteError instanceof Error ? deleteError.message : "Please try again.",
      });
    } finally {
      setDeletingColorId(null);
    }
  }

  async function handleCreateLookupCaliber() {
    const caliberName = newCaliberInput.trim();
    if (!caliberName) {
      appToast("warning", {
        title: "Caliber required",
        description: "Type a caliber to add.",
      });
      return;
    }

    setCreatingCaliber(true);
    try {
      const response = await createCaliberName(caliberName);
      const created: ProductCaliber = {
        id: response.caliber.id,
        caliberName: response.caliber.caliberName,
        productCount: 0,
      };
      setCaliberOptions((current) => {
        const withoutCurrent = current.filter((entry) => entry.id !== created.id);
        return sortCalibers([created, ...withoutCurrent]);
      });
      setNewCaliberInput("");
      appToast(response.created ? "success" : "info", {
        title: response.created ? "Caliber created" : "Caliber already exists",
        description: response.caliber.caliberName,
      });
      await loadProducts();
    } catch (createError) {
      appToast("error", {
        title: "Caliber create failed",
        description: createError instanceof Error ? createError.message : "Please try again.",
      });
    } finally {
      setCreatingCaliber(false);
    }
  }

  async function saveLookupCaliberEdit(caliberId: number) {
    const caliberName = editingCaliberName.trim();
    if (!caliberName) {
      appToast("warning", {
        title: "Caliber required",
        description: "Caliber cannot be empty.",
      });
      return;
    }

    setSavingCaliberId(caliberId);
    try {
      const updated = await updateCaliberName(caliberId, caliberName);
      setCaliberOptions((current) =>
        sortCalibers(
          current.map((caliber) =>
            caliber.id === caliberId ? { ...caliber, caliberName: updated.caliberName } : caliber,
          ),
        ),
      );
      setEditingCaliberId(null);
      setEditingCaliberName("");
      appToast("success", {
        title: "Caliber updated",
        description: updated.caliberName,
      });
      await loadProducts();
    } catch (updateError) {
      appToast("error", {
        title: "Caliber update failed",
        description: updateError instanceof Error ? updateError.message : "Please try again.",
      });
    } finally {
      setSavingCaliberId(null);
    }
  }

  async function removeLookupCaliber(caliber: ProductCaliber) {
    const shouldDelete = window.confirm(
      `Delete caliber "${caliber.caliberName}"? This will fail if products are still using it.`,
    );
    if (!shouldDelete) {
      return;
    }

    setDeletingCaliberId(caliber.id);
    try {
      await deleteCaliberName(caliber.id);
      setCaliberOptions((current) => current.filter((entry) => entry.id !== caliber.id));
      appToast("success", {
        title: "Caliber deleted",
        description: caliber.caliberName,
      });
      await loadProducts();
    } catch (deleteError) {
      appToast("error", {
        title: "Caliber delete failed",
        description: deleteError instanceof Error ? deleteError.message : "Please try again.",
      });
    } finally {
      setDeletingCaliberId(null);
    }
  }

  return (
    <div className="space-y-4">
      <Card
        className={`${surfaceCardClassName} border border-sky-200/70 bg-gradient-to-r from-slate-50 to-sky-50/30`}
      >
        <CardBody className="space-y-2">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
                Inventory Search
              </h1>
              <p className="text-sm text-slate-600">
                Search by model/quantity text, filter by type/color/caliber, compare quantity, and check stock/dial status.
              </p>
            </div>
            <Chip color="primary" variant="flat">
              {pagination.totalItems} Item(s)
            </Chip>
          </div>
          <p
            className={`${statusStripClassName} px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700`}
          >
            Filter by stock, dial, type, color, and caliber to quickly edit or delete products.
          </p>
        </CardBody>
      </Card>

      {(notice || error) && (
        <div className="flex flex-wrap gap-2">
          {notice && <Chip color="success">{notice}</Chip>}
          {error && <Chip color="danger">{error}</Chip>}
        </div>
      )}

      <Card className={`${surfaceCardClassName} border border-slate-200/80 from-slate-50 to-slate-100/45`}>
        <CardHeader className="pb-1">
          <form
            onSubmit={submitFilters}
            className="grid w-full grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3
  md:grid-cols-2 xl:grid-cols-3"
          >
            {/* SEARCH */}
            <Input
              variant="flat"
              label="Search"
              placeholder="Search products..."
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setCurrentPage(1);
              }}
              classNames={filterFieldClassNames}
            />

            {/* TYPE */}
            <div className="rounded-xl border border-slate-200/80 bg-white/85 p-2">
              <label className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Type
              </label>

              <select
                value={typeFilter}
                onChange={(event) => {
                  setTypeFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-400"
              >
                <option value="">All Types</option>

                {typeOptions.map((entry) => (
                  <option key={entry.type} value={entry.type}>
                    {entry.type}
                  </option>
                ))}
              </select>
            </div>

            {/* COLOR */}
            <div className="rounded-xl border border-slate-200/80 bg-white/85 p-2">
              <label className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Color
              </label>

              <select
                value={colorFilter}
                onChange={(event) => {
                  setColorFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-400"
              >
                <option value="">All Colors</option>

                {colorOptions.map((entry) => (
                  <option key={entry.id} value={entry.colorName}>
                    {entry.colorName}
                  </option>
                ))}
              </select>
            </div>

            {/* CALIBER */}
            <div className="rounded-xl border border-slate-200/80 bg-white/85 p-2">
              <label className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Caliber
              </label>

              <select
                value={caliberFilter}
                onChange={(event) => {
                  setCaliberFilter(event.target.value);
                  setCurrentPage(1);
                }}
                className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-400"
              >
                <option value="">All Calibers</option>

                {caliberOptions.map((entry) => (
                  <option key={entry.id} value={entry.caliberName}>
                    {entry.caliberName}
                  </option>
                ))}
              </select>
            </div>

            {/* QUANTITY CONDITION */}
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-white/85 p-2">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Quantity Condition
              </p>
              <Input
                variant="flat"
                type="number"
                min={0}
                step="1"
                label="Quantity Amount"
                placeholder="e.g. 50"
                value={quantityFilterValue}
                onChange={(event) => {
                  setQuantityFilterValue(event.target.value);
                  setCurrentPage(1);
                }}
                classNames={filterFieldClassNames}
              />
              <Tabs
                selectedKey={quantityCompare}
                onSelectionChange={(key) => {
                  setQuantityCompare(String(key) as QuantityCompareUiFilter);
                  setCurrentPage(1);
                }}
                variant="light"
                classNames={{
                  tabList: "gap-2 rounded-lg bg-transparent p-0",
                  cursor: "hidden",
                }}
              >
                <Tab
                  key="none"
                  title="Any"
                  className={`${quantityTabSharedClassName} border-slate-300 bg-white text-slate-700`}
                />

                <Tab
                  key="lt"
                  title="Less Than"
                  className={`${quantityTabSharedClassName} border-sky-300 bg-sky-50/40 text-sky-700`}
                />

                <Tab
                  key="gt"
                  title="Greater Than"
                  className={`${quantityTabSharedClassName} border-emerald-300 bg-emerald-50/35 text-emerald-700`}
                />
              </Tabs>
            </div>

            {/* RESET */}
            <div className="flex items-end">
              <Button
                variant="flat"
                className="h-11 w-full bg-slate-200/70 font-semibold"
                onClick={() => {
                  setQuery("");
                  setTypeFilter("");
                  setColorFilter("");
                  setCaliberFilter("");
                  setInStockFilter("all");
                  setHasDialFilter("all");
                  setNoImageFilter(false);
                  setQuantityCompare("none");
                  setQuantityFilterValue("");
                  setCurrentPage(1);
                }}
              >
                Reset Filters
              </Button>
            </div>
          </form>
        </CardHeader>
        <CardBody className="space-y-4 pt-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
            <Tabs
              selectedKey={inStockFilter}
              onSelectionChange={(key) => {
                setInStockFilter(String(key) as InStockFilter);
                setCurrentPage(1);
              }}
              variant="bordered"
              classNames={{
                tabList: "grid w-full grid-cols-3 gap-2 rounded-lg bg-transparent p-0",
                cursor: "hidden",
              }}
            >
              <Tab
                key="all"
                title="All Stock"
                className={`${stockTabSharedClassName} border-slate-300 bg-white text-slate-700 data-[hover-unselected=true]:bg-slate-100 data-[selected=true]:border-sky-400 data-[selected=true]:bg-sky-100 data-[selected=true]:text-sky-800`}
              />
              <Tab
                key="true"
                title="In Stock"
                className={`${stockTabSharedClassName} border-emerald-300 bg-emerald-50/40 text-emerald-700 data-[hover-unselected=true]:bg-emerald-100/60 data-[selected=true]:border-emerald-500 data-[selected=true]:bg-emerald-200/70 data-[selected=true]:text-emerald-900`}
              />
              <Tab
                key="false"
                title="Out of Stock"
                className={`${stockTabSharedClassName} border-rose-300 bg-rose-50/35 text-rose-700 data-[hover-unselected=true]:bg-rose-100/60 data-[selected=true]:border-rose-500 data-[selected=true]:bg-rose-200/70 data-[selected=true]:text-rose-900`}
              />
            </Tabs>
          </div>
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
            <Tabs
              selectedKey={hasDialFilter}
              onSelectionChange={(key) => {
                setHasDialFilter(String(key) as InStockFilter);
                setCurrentPage(1);
              }}
              variant="bordered"
              classNames={{
                tabList: "grid w-full grid-cols-3 gap-2 rounded-lg bg-transparent p-0",
                cursor: "hidden",
              }}
            >
              <Tab
                key="all"
                title="All Dial"
                className={`${stockTabSharedClassName} border-slate-300 bg-white text-slate-700 data-[hover-unselected=true]:bg-slate-100 data-[selected=true]:border-sky-400 data-[selected=true]:bg-sky-100 data-[selected=true]:text-sky-800`}
              />
              <Tab
                key="true"
                title="Dial"
                className={`${stockTabSharedClassName} border-cyan-300 bg-cyan-50/40 text-cyan-700 data-[hover-unselected=true]:bg-cyan-100/60 data-[selected=true]:border-cyan-500 data-[selected=true]:bg-cyan-200/70 data-[selected=true]:text-cyan-900`}
              />
              <Tab
                key="false"
                title="No Dial"
                className={`${stockTabSharedClassName} border-slate-300 bg-slate-100/65 text-slate-700 data-[hover-unselected=true]:bg-slate-200/70 data-[selected=true]:border-slate-500 data-[selected=true]:bg-slate-300/70 data-[selected=true]:text-slate-900`}
              />
            </Tabs>
          </div>

          {/* NO IMAGE TOGGLE */}
          <div className="flex items-center gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-4 py-3">
            <Switch
              id="no-image-filter-toggle"
              isSelected={noImageFilter}
              onValueChange={(checked) => {
                setNoImageFilter(checked);
                setCurrentPage(1);
              }}
              size="sm"
              color="warning"
            />
            <label
              htmlFor="no-image-filter-toggle"
              className="cursor-pointer select-none text-sm font-semibold text-slate-700"
            >
              Show only products without images
            </label>
            {noImageFilter && (
              <span className="ml-auto inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-700">
                🖼️ No image filter active
              </span>
            )}
          </div>

          <div className="flex flex-col gap-3 rounded-xl border border-slate-200/80 bg-white/85 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  ref={selectAllProductsCheckboxRef}
                  type="checkbox"
                  checked={allVisibleProductsSelected}
                  onChange={toggleAllVisibleProducts}
                  className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                />
                Select all in this list
              </label>
              <Chip size="sm" variant="flat" color="primary">
                {selectedProducts.length} selected
              </Chip>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="flat"
                isDisabled={!selectedProducts.length || downloadingImages}
                onClick={() => setSelectedProductIds([])}
              >
                Clear Selection
              </Button>
              <Button
                size="sm"
                color="secondary"
                isDisabled={!selectedProducts.length}
                isLoading={downloadingImages}
                startContent={downloadingImages ? undefined : <DownloadIcon />}
                onClick={() => {
                  void downloadSelectedProductsImages();
                }}
              >
                Download Selected Photos
              </Button>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-50/60">
            <Table
              aria-label="Inventory products table"
              removeWrapper
              classNames={{
                table: "min-w-[1140px] table-fixed",
              }}

            >
              <TableHeader className="mt-10">
                <TableColumn className="w-14 text-center">
                  <input
                    ref={selectAllProductsTableCheckboxRef}
                    type="checkbox"
                    aria-label="Select all products in this list"
                    checked={allVisibleProductsSelected}
                    onChange={toggleAllVisibleProducts}
                    className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                  />
                </TableColumn>
                <TableColumn className="text-left">MODEL</TableColumn>
                <TableColumn className="text-left">TYPE</TableColumn>
                <TableColumn className="text-left">QUANTITY</TableColumn>
                <TableColumn className="text-left">CALIBER</TableColumn>
                <TableColumn className="text-left">COLOR</TableColumn>
                <TableColumn className="text-left">STOCK</TableColumn>
                <TableColumn className="text-left">DIAL</TableColumn>
                <TableColumn className="text-left">IMAGE</TableColumn>
                <TableColumn className="text-left">UPDATED</TableColumn>
                <TableColumn className="text-left">ACTIONS</TableColumn>
              </TableHeader>
              <TableBody emptyContent={loading ? "Loading inventory..." : "No products found."}>
                {products.map((product) => (

                  <TableRow
                    key={product.id}
                    className="group cursor-pointer hover:bg-slate-100/50"
                    onClick={() => openPreview(product, false)}
                  >
                    <TableCell className="text-center">
                      <input
                        type="checkbox"
                        aria-label={`Select ${product.modelNo}`}
                        checked={selectedProductIds.includes(product.id)}
                        onClick={(event) => event.stopPropagation()}
                        onChange={() => toggleProductSelection(product.id)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                      />
                    </TableCell>
                    <TableCell className="font-semibold text-slate-900">{product.modelNo}</TableCell>
                    <TableCell>{product.type || "-"}</TableCell>
                    <TableCell>{product.quantity}</TableCell>
                    <TableCell>{product.caliber}</TableCell>
                    <TableCell>{product.color}</TableCell>
                    <TableCell>
                      <Chip color={product.inStock ? "success" : "danger"} variant="flat" size="sm">
                        {product.inStock ? "In Stock" : "Out of Stock"}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      <Chip color={product.hasDial ? "secondary" : "default"} variant="flat" size="sm">
                        {product.hasDial ? "Dial" : "No Dial"}
                      </Chip>
                    </TableCell>
                    <TableCell className="text-center">
                      {product.images[0]?.imageUrl ? (
                        <img
                          src={product.images[0].imageUrl}
                          alt={product.modelNo}
                          className="h-10 w-10 rounded-md object-cover mx-auto"
                        />
                      ) : (
                        <span className="text-xs text-slate-400">No image</span>
                      )}
                    </TableCell>
                    <TableCell>{formatDate(product.updatedAt)}</TableCell>
                    <TableCell>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          size="sm"
                          color="primary"
                          variant="flat"
                          className="pointer-events-auto"
                          onClick={(event) => {
                            event.stopPropagation();
                            void startEdit(product);
                          }}
                        >
                          Edit
                        </Button>

                        <Button
                          size="sm"
                          color="danger"
                          variant="flat"
                          className="pointer-events-auto"
                          onClick={(event) => {
                            event.stopPropagation();
                            askDelete(product);
                          }}
                        >
                          Delete
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
            <p className="text-xs font-medium text-slate-500">{paginationRangeLabel}</p>
            <Pagination
              showControls
              isCompact
              color="primary"
              variant="flat"
              page={pagination.page}
              total={Math.max(pagination.totalPages, 1)}
              isDisabled={loading || pagination.totalPages <= 1}
              onChange={setCurrentPage}
            />
          </div>
        </CardBody>
      </Card>

      <Modal
        isOpen={editingId !== null}
        onOpenChange={(open) => !open && stopEdit()}
        size="4xl"
        scrollBehavior="inside"
      >
        <ModalContent className="max-h-[90vh]">
          <ModalHeader className="flex flex-col gap-1">
            <span className="text-lg font-semibold">Edit Product Details</span>
            {editingProduct && (
              <span className="text-xs font-medium text-slate-500">
                #{editingProduct.id} - Updated {formatDate(editingProduct.updatedAt)}
              </span>
            )}
          </ModalHeader>
          <ModalBody className="space-y-4 overflow-y-auto">
            {loadingEditDetails && (
              <Chip color="warning" variant="flat">
                Loading latest product details...
              </Chip>
            )}

            {editingProduct && (
              <div className="grid gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-sm text-slate-700 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Model</p>
                  <p className="font-semibold text-slate-900">{editingProduct.modelNo}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Quantity</p>
                  <p className="font-semibold text-slate-900">{editingProduct.quantity}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Created</p>
                  <p className="font-semibold text-slate-900">{formatDate(editingProduct.createdAt)}</p>
                </div>
                <div>
                  <p className="text-xs uppercase tracking-wide text-slate-500">Images</p>
                  <p className="font-semibold text-slate-900">
                    {editingImages.length + pendingEditFiles.length}
                  </p>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="mb-3 text-sm font-semibold text-slate-900">Product Images</p>

              <input
                type="file"
                multiple
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={(event) => handleEditFileSelection(event.target.files)}
                className="mb-3 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-slate-700"
              />

              {editingImages.length === 0 && pendingEditPreviews.length === 0 ? (
                <p className="text-xs text-slate-500">No images attached to this product.</p>
              ) : (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {editingImages.map((image) => (
                    <div key={image.id} className="overflow-hidden rounded-lg border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.imageUrl} alt={editForm.modelNo} className="h-24 w-full object-cover" />
                      <div className="p-2">
                        <Button
                          size="sm"
                          color="danger"
                          variant="flat"
                          fullWidth
                          onClick={() => removeExistingEditImage(image)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}

                  {pendingEditPreviews.map((preview) => (
                    <div key={preview.key} className="overflow-hidden rounded-lg border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={preview.previewUrl}
                        alt={preview.file.name}
                        className="h-24 w-full object-cover"
                      />
                      <div className="space-y-1 p-2">
                        <p className="truncate text-[11px] text-slate-500">{preview.file.name}</p>
                        <Button
                          size="sm"
                          color="danger"
                          variant="flat"
                          fullWidth
                          onClick={() => removePendingEditFile(preview.file)}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                variant="bordered"
                label="Model Number"
                value={editForm.modelNo}
                onChange={(event) => {
                  updateEditField("modelNo", event.target.value);
                  updateEditField("modelId", null);
                }}
                classNames={editFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Quantity"
                value={editForm.quantity}
                onChange={(event) => updateEditField("quantity", event.target.value)}
                classNames={editFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Type"
                value={editForm.type}
                onChange={(event) => updateEditField("type", event.target.value)}
                classNames={editFieldClassNames}
              />
              <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Color</p>
                <select
                  value={editForm.colorId ? String(editForm.colorId) : ""}
                  onChange={(event) => {
                    const selectedId = Number.parseInt(event.target.value, 10);
                    if (!Number.isInteger(selectedId)) {
                      updateEditField("colorId", null);
                      updateEditField("color", "");
                      return;
                    }

                    const selectedColor = colorOptions.find((entry) => entry.id === selectedId);
                    if (!selectedColor) {
                      return;
                    }

                    updateEditField("colorId", selectedColor.id);
                    updateEditField("color", selectedColor.colorName);
                  }}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-400"
                >
                  <option value="">Select color</option>
                  {colorOptions.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.colorName}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1 rounded-xl border border-slate-200 bg-white p-2">
                <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">Caliber</p>
                <select
                  value={editForm.caliberId ? String(editForm.caliberId) : ""}
                  onChange={(event) => {
                    const selectedId = Number.parseInt(event.target.value, 10);
                    if (!Number.isInteger(selectedId)) {
                      updateEditField("caliberId", null);
                      updateEditField("caliber", "");
                      return;
                    }

                    const selectedCaliber = caliberOptions.find((entry) => entry.id === selectedId);
                    if (!selectedCaliber) {
                      return;
                    }

                    updateEditField("caliberId", selectedCaliber.id);
                    updateEditField("caliber", selectedCaliber.caliberName);
                  }}
                  className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm text-slate-800 outline-none focus:border-sky-400"
                >
                  <option value="">Select caliber</option>
                  {caliberOptions.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.caliberName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <Switch
                isSelected={autoEditInStock}
                isDisabled
              >
                Auto stock status (quantity 10 or less = out of stock)
              </Switch>
              <Switch
                isSelected={editForm.hasDial}
                onValueChange={(value) => updateEditField("hasDial", value)}
                color="secondary"
              >
                Dial Available
              </Switch>
            </div>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onClick={stopEdit}>
              Cancel
            </Button>
            <Button color="primary" onClick={submitEdit} isLoading={savingEdit}>
              Save Changes
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={previewCandidate !== null}
        onOpenChange={(open) => {
          if (!open) {
            setPreviewCandidate(null);
            setPreviewImageIndex(0);
          }
        }}
        size="5xl"
      >
        <ModalContent className="max-h-[90vh]">
          <ModalHeader className="flex items-center justify-between gap-2">
            <div>
              <p className="text-lg font-semibold">Image Preview</p>
              <p className="text-xs text-slate-500">
                {previewCandidate ? `${previewCandidate.modelNo} (${previewCandidate.images.length} image(s))` : ""}
              </p>
            </div>
          </ModalHeader>
          <ModalBody className="overflow-y-auto">
            {previewCandidate && previewCandidate.images.length > 0 && (
              <div className="space-y-4">
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={previewCandidate.images[previewImageIndex]?.imageUrl}
                    alt={`${previewCandidate.modelNo} image ${previewImageIndex + 1}`}
                    className="h-[360px] w-full object-contain bg-slate-50"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="flat"
                    isDisabled={previewImageIndex <= 0}
                    onClick={() => setPreviewImageIndex((current) => Math.max(current - 1, 0))}
                  >
                    Previous
                  </Button>
                  <Button
                    size="sm"
                    variant="flat"
                    isDisabled={previewImageIndex >= previewCandidate.images.length - 1}
                    onClick={() =>
                      setPreviewImageIndex((current) =>
                        Math.min(current + 1, previewCandidate.images.length - 1),
                      )
                    }
                  >
                    Next
                  </Button>
                  <Chip size="sm" variant="flat" color="primary">
                    {previewImageIndex + 1} / {previewCandidate.images.length}
                  </Chip>
                  <Button
                    size="sm"
                    color="secondary"
                    variant="flat"
                    startContent={<DownloadIcon />}
                    onClick={() => {
                      openDownloadModal(previewCandidate);
                    }}
                  >
                    Download
                  </Button>
                </div>

                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {previewCandidate.images.map((image, index) => (
                    <button
                      type="button"
                      key={image.id}
                      onClick={() => setPreviewImageIndex(index)}
                      className={`overflow-hidden rounded-lg border ${index === previewImageIndex
                          ? "border-sky-500 ring-2 ring-sky-200"
                          : "border-slate-200"
                        }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={image.imageUrl}
                        alt={`${previewCandidate.modelNo} thumbnail ${index + 1}`}
                        className="h-20 w-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="flat"
              onClick={() => {
                setPreviewCandidate(null);
                setPreviewImageIndex(0);
              }}
            >
              Close
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal
        isOpen={downloadCandidate !== null}
        onOpenChange={(open) => {
          if (!open && !downloadingImages) {
            setDownloadCandidate(null);
            setSelectedDownloadImageIds([]);
          }
        }}
        size="3xl"
      >
        <ModalContent className="max-h-[90vh]">
          <ModalHeader className="flex flex-col gap-1">
            <span className="text-lg font-semibold">Download Product Images</span>
            <span className="text-xs text-slate-500">
              {downloadCandidate
                ? `${downloadCandidate.modelNo} - Select images to download`
                : ""}
            </span>
          </ModalHeader>
          <ModalBody className="space-y-3 overflow-y-auto">
            {downloadCandidate && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <label className="inline-flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
                    <input
                      ref={selectAllDownloadCheckboxRef}
                      type="checkbox"
                      checked={allDownloadImagesSelected}
                      onChange={toggleAllDownloadImages}
                      className="h-4 w-4 rounded border-slate-300 text-sky-600 focus:ring-sky-500"
                    />
                    Select all
                  </label>
                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="flat"
                      onClick={() => setSelectedDownloadImageIds([])}
                    >
                      Clear
                    </Button>
                    <Chip size="sm" variant="flat" color="primary">
                      {selectedDownloadImages.length} selected
                    </Chip>
                  </div>
                </div>
                <p className="text-xs text-slate-500">
                  Downloads keep the same sequence as the image order shown here.
                </p>

                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {downloadCandidate.images.map((image, index) => {
                    const checked = selectedDownloadImageIds.includes(image.id);
                    return (
                      <label
                        key={image.id}
                        className={`cursor-pointer overflow-hidden rounded-lg border ${checked ? "border-sky-400 ring-2 ring-sky-100" : "border-slate-200"
                          }`}
                      >
                        <div className="relative">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={image.imageUrl}
                            alt={`${downloadCandidate.modelNo} download ${index + 1}`}
                            className="h-28 w-full object-cover"
                          />
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleDownloadImage(image.id)}
                            className="absolute left-2 top-2 h-4 w-4"
                          />
                        </div>
                        <div className="px-2 py-1 text-xs text-slate-600">Image {index + 1}</div>
                      </label>
                    );
                  })}
                </div>
              </>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="flat"
              isDisabled={downloadingImages}
              onClick={() => {
                setDownloadCandidate(null);
                setSelectedDownloadImageIds([]);
              }}
            >
              Cancel
            </Button>
            <Button
              color="secondary"
              isDisabled={!selectedDownloadImages.length}
              isLoading={downloadingImages}
              startContent={downloadingImages ? undefined : <DownloadIcon />}
              onClick={() => {
                void downloadSelectedImages();
              }}
            >
              {allDownloadImagesSelected ? "Download All" : "Download Selected"}
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>

      <Modal isOpen={deleteCandidate !== null} onOpenChange={(open) => !open && closeDeleteModal()} size="md">
        <ModalContent>
          <ModalHeader className="text-rose-700">Delete Product</ModalHeader>
          <ModalBody className="space-y-3">
            <p className="text-sm text-slate-700">
              This action will permanently delete this product from inventory.
            </p>
            {deleteCandidate && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
                <p className="text-sm font-semibold text-rose-900">
                  {deleteCandidate.quantity} ({deleteCandidate.modelNo})
                </p>
                <p className="text-xs text-rose-700">
                  Type {deleteCandidate.type} | Caliber {deleteCandidate.caliber} -{" "}
                  {deleteCandidate.inStock ? "In Stock" : "Out of Stock"} |{" "}
                  {deleteCandidate.hasDial ? "Dial" : "No Dial"}
                </p>
              </div>
            )}
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onClick={closeDeleteModal} isDisabled={deletingProduct}>
              Cancel
            </Button>
            <Button color="danger" onClick={confirmDelete} isLoading={deletingProduct}>
              Yes, Delete
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

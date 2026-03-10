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
  Textarea,
} from "@heroui/react";
import { IKContext, IKUpload } from "imagekitio-react";
import {
  addProductImage,
  createCaliberName,
  createColorName,
  createModelNumber,
  deleteCaliberName,
  deleteColorName,
  deleteModelNumber,
  deleteProduct,
  deleteProductImage,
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
import { appToast } from "@/lib/toast";
import { statusStripClassName, surfaceCardClassName } from "@/lib/ui-classes";

type ImageKitUploadResponse = {
  fileId: string;
  url: string;
};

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
  images: [],
};

const DEFAULT_PAGE_SIZE = 10;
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
    description: product.description ?? "",
    color: product.color,
    caliber: product.caliber,
    inStock: product.inStock,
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
  const [loadingEditDetails, setLoadingEditDetails] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);
  const [isImageModalOpen, setIsImageModalOpen] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [addingImageManually, setAddingImageManually] = useState(false);
  const [deletingImageId, setDeletingImageId] = useState<number | null>(null);
  const [manualImageUrl, setManualImageUrl] = useState("");
  const [manualFileId, setManualFileId] = useState("");

  const [deleteCandidate, setDeleteCandidate] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState(false);
  const editRequestRef = useRef(0);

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

  const imagekitPublicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY ?? "";
  const imagekitUrlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "";
  const isImagekitConfigured = Boolean(imagekitPublicKey && imagekitUrlEndpoint);

  const imageUploadHelperText = useMemo(() => {
    if (isImagekitConfigured) {
      return "Upload to ImageKit or add image URL/fileId manually.";
    }
    return "ImageKit env vars are missing. Use manual image URL + fileId entry.";
  }, [isImagekitConfigured]);

  const filterFieldClassNames = {
    inputWrapper:
      "min-h-12 bg-white px-2 shadow-none border-none ring-0 focus-within:ring-0 focus-within:shadow-none data-[focus=true]:border-none data-[focus=true]:ring-0",
    input: "outline-none focus:outline-none focus:ring-0 focus-visible:outline-none",
  };

  const editFieldClassNames = {
    inputWrapper: "min-h-12 bg-white px-3 shadow-none",
  };

  const stockTabSharedClassName =
    "h-10 min-w-[140px] border font-semibold transition-colors data-[focus-visible=true]:outline-none data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-sky-500/35";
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

      const [response, fetchedTypes, fetchedColors, fetchedCalibers] = await Promise.all([
        getProducts({
          q: query,
          type: typeFilter,
          color: colorFilter,
          caliber: caliberFilter,
          inStock: inStockFilter,
          quantityCompare: includeQuantityFilter && isQuantityValueValid ? quantityCompare : undefined,
          quantityValue: includeQuantityFilter && isQuantityValueValid ? parsedQuantityValue : undefined,
          page: currentPage,
          pageSize: DEFAULT_PAGE_SIZE,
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
  }, [caliberFilter, colorFilter, currentPage, inStockFilter, query, quantityCompare, quantityFilterValue, typeFilter]);

  const authenticator = useCallback(async () => {
    const response = await fetch("/api/imagekit/auth");

    if (!response.ok) {
      throw new Error("Image upload auth failed");
    }

    return response.json();
  }, []);

  useEffect(() => {
    loadProducts().catch((effectError) => {
      setError(effectError instanceof Error ? effectError.message : "Failed to load inventory");
    });
  }, [loadProducts]);

  async function startEdit(product: Product) {
    const requestId = ++editRequestRef.current;
    setEditingId(product.id);
    setEditingProduct(product);
    setEditingImages(product.images);
    setEditForm(toEditForm(product));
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
    setLoadingEditDetails(false);
    setSavingEdit(false);
    setIsImageModalOpen(false);
    setUploadingImage(false);
    setAddingImageManually(false);
    setDeletingImageId(null);
    setManualImageUrl("");
    setManualFileId("");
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
      await updateProduct(editingId, editForm);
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

  function openImageModal() {
    if (!editingId) {
      return;
    }
    setIsImageModalOpen(true);
  }

  function closeImageModal() {
    if (uploadingImage || addingImageManually || deletingImageId !== null) {
      return;
    }
    setIsImageModalOpen(false);
  }

  async function addImageToProduct(imageUrl: string, fileId: string) {
    if (!editingId) {
      throw new Error("No product selected");
    }

    const createdImage = await addProductImage(editingId, { imageUrl, fileId });
    setEditingImages((currentImages) => {
      const nextImages = [createdImage, ...currentImages];
      setEditingProduct((currentProduct) =>
        currentProduct ? { ...currentProduct, images: nextImages } : currentProduct,
      );
      setEditForm((currentForm) => ({
        ...currentForm,
        images: nextImages.map((image) => ({
          imageUrl: image.imageUrl,
          fileId: image.fileId,
        })),
      }));
      return nextImages;
    });
  }

  async function handleManualImageAdd() {
    const imageUrl = manualImageUrl.trim();
    const fileId = manualFileId.trim();

    if (!imageUrl || !fileId) {
      appToast("warning", {
        title: "Missing image fields",
        description: "Image URL and file ID are required.",
      });
      return;
    }

    setAddingImageManually(true);

    try {
      await addImageToProduct(imageUrl, fileId);
      setManualImageUrl("");
      setManualFileId("");
      appToast("success", {
        title: "Image added",
        description: "Image was linked to this product.",
      });
    } catch (imageError) {
      const message = imageError instanceof Error ? imageError.message : "Failed to add image";
      appToast("error", {
        title: "Image add failed",
        description: message,
      });
    } finally {
      setAddingImageManually(false);
    }
  }

  async function handleImageDelete(image: ProductImage) {
    setDeletingImageId(image.id);

    try {
      await deleteProductImage(image.id);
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
        description: "Image deleted from this product.",
      });
    } catch (imageError) {
      const message = imageError instanceof Error ? imageError.message : "Failed to delete image";
      appToast("error", {
        title: "Image delete failed",
        description: message,
      });
    } finally {
      setDeletingImageId(null);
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
      void loadLookupModels();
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
                Search by model/quantity text, filter by type/color/caliber, compare quantity, and check stock status.
              </p>
            </div>
            <Chip color="primary" variant="flat">
              {pagination.totalItems} Item(s)
            </Chip>
          </div>
          <p
            className={`${statusStripClassName} px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700`}
          >
            Filter by stock, type, color, and caliber to quickly edit or delete products.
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

            {/* QUANTITY AMOUNT */}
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

            {/* QUANTITY CONDITION */}
            <div className="space-y-1 rounded-xl border border-slate-200/80 bg-white/85 p-2">
              <p className="px-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-500">
                Quantity Condition
              </p>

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
                tabList: "gap-2 rounded-lg bg-transparent p-0",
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

          <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-50/60">
            <Table
              aria-label="Inventory products table"
              removeWrapper
              classNames={{
                table: "min-w-[980px] table-fixed",
              }}

            >
              <TableHeader className="mt-10">
                <TableColumn className="text-left">MODEL</TableColumn>
                <TableColumn className="text-left">TYPE</TableColumn>
                <TableColumn className="text-left">QUANTITY</TableColumn>
                <TableColumn className="text-left">CALIBER</TableColumn>
                <TableColumn className="text-left">COLOR</TableColumn>
                <TableColumn className="text-left">STOCK</TableColumn>
                <TableColumn className="text-left">IMAGE</TableColumn>
                <TableColumn className="text-left">UPDATED</TableColumn>
                <TableColumn className="text-left">ACTIONS</TableColumn>
              </TableHeader>
              <TableBody emptyContent={loading ? "Loading inventory..." : "No products found."}>
                {products.map((product) => (

                  <TableRow key={product.id} className="group hover:bg-slate-100/50">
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
                      <div className="flex gap-2">
                        <Button
                          size="sm"
                          color="primary"
                          variant="flat"
                          className="pointer-events-auto"
                          onClick={() => {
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
                          onClick={() => askDelete(product)}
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

      <Card className={`${surfaceCardClassName} border border-slate-200/80 from-slate-50 to-slate-100/45`}>
        <CardHeader>
          <h2 className="text-lg font-semibold text-slate-900">Lookup Manager</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          <Tabs selectedKey={lookupTab} onSelectionChange={handleLookupTabChange} variant="bordered">
            <Tab key="models" title="Models" />
            <Tab key="colors" title="Colors" />
            <Tab key="calibers" title="Calibers" />
          </Tabs>

          {lookupTab === "models" && (
            <>
              <div className="flex gap-2">
                <Input
                  variant="bordered"
                  label="Add New Model"
                  placeholder="e.g. 3135"
                  value={newModelInput}
                  onChange={(event) => setNewModelInput(event.target.value)}
                />
                <Button
                  color="primary"
                  className="h-12 self-end"
                  isLoading={creatingModel}
                  onClick={() => {
                    void handleCreateLookupModel();
                  }}
                >
                  Add
                </Button>
              </div>

              <Input
                variant="bordered"
                label="Search Models"
                placeholder="Type to filter..."
                value={lookupModelFilter}
                onFocus={() => {
                  void loadLookupModels();
                }}
                onChange={(event) => setLookupModelFilter(event.target.value)}
              />

              <div className="max-h-[320px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                {filteredLookupModels.length === 0 ? (
                  <p className="px-2 py-1 text-sm text-slate-500">
                    {loadingModels ? "Loading models..." : "No models found."}
                  </p>
                ) : (
                  filteredLookupModels.map((model) => (
                    <div key={model.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                      {editingModelId === model.id ? (
                        <div className="space-y-2">
                          <Input
                            variant="bordered"
                            size="sm"
                            value={editingModelNo}
                            onChange={(event) => setEditingModelNo(event.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              color="primary"
                              isLoading={savingModelId === model.id}
                              onClick={() => {
                                void saveLookupModelEdit(model.id);
                              }}
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingModelId(null);
                                setEditingModelNo("");
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{model.modelNo}</p>
                            <p className="text-xs text-slate-500">{model.productCount} product(s)</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingModelId(model.id);
                                setEditingModelNo(model.modelNo);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              color="danger"
                              variant="flat"
                              isLoading={deletingModelId === model.id}
                              onClick={() => {
                                void removeLookupModel(model);
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {lookupTab === "colors" && (
            <>
              <div className="flex gap-2">
                <Input
                  variant="bordered"
                  label="Add New Color"
                  placeholder="e.g. Gold"
                  value={newColorInput}
                  onChange={(event) => setNewColorInput(event.target.value)}
                />
                <Button
                  color="primary"
                  className="h-12 self-end"
                  isLoading={creatingColor}
                  onClick={() => {
                    void handleCreateLookupColor();
                  }}
                >
                  Add
                </Button>
              </div>

              <Input
                variant="bordered"
                label="Search Colors"
                placeholder="Type to filter..."
                value={lookupColorFilter}
                onFocus={() => {
                  void refreshLookupColors();
                }}
                onChange={(event) => setLookupColorFilter(event.target.value)}
              />

              <div className="max-h-[320px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                {filteredLookupColors.length === 0 ? (
                  <p className="px-2 py-1 text-sm text-slate-500">No colors found.</p>
                ) : (
                  filteredLookupColors.map((color) => (
                    <div key={color.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                      {editingColorId === color.id ? (
                        <div className="space-y-2">
                          <Input
                            variant="bordered"
                            size="sm"
                            value={editingColorName}
                            onChange={(event) => setEditingColorName(event.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              color="primary"
                              isLoading={savingColorId === color.id}
                              onClick={() => {
                                void saveLookupColorEdit(color.id);
                              }}
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingColorId(null);
                                setEditingColorName("");
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{color.colorName}</p>
                            <p className="text-xs text-slate-500">{color.productCount} product(s)</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingColorId(color.id);
                                setEditingColorName(color.colorName);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              color="danger"
                              variant="flat"
                              isLoading={deletingColorId === color.id}
                              onClick={() => {
                                void removeLookupColor(color);
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {lookupTab === "calibers" && (
            <>
              <div className="flex gap-2">
                <Input
                  variant="bordered"
                  label="Add New Caliber"
                  placeholder="e.g. 3135"
                  value={newCaliberInput}
                  onChange={(event) => setNewCaliberInput(event.target.value)}
                />
                <Button
                  color="primary"
                  className="h-12 self-end"
                  isLoading={creatingCaliber}
                  onClick={() => {
                    void handleCreateLookupCaliber();
                  }}
                >
                  Add
                </Button>
              </div>

              <Input
                variant="bordered"
                label="Search Calibers"
                placeholder="Type to filter..."
                value={lookupCaliberFilter}
                onFocus={() => {
                  void refreshLookupCalibers();
                }}
                onChange={(event) => setLookupCaliberFilter(event.target.value)}
              />

              <div className="max-h-[320px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                {filteredLookupCalibers.length === 0 ? (
                  <p className="px-2 py-1 text-sm text-slate-500">No calibers found.</p>
                ) : (
                  filteredLookupCalibers.map((caliber) => (
                    <div key={caliber.id} className="space-y-2 rounded-lg border border-slate-200 bg-white p-2">
                      {editingCaliberId === caliber.id ? (
                        <div className="space-y-2">
                          <Input
                            variant="bordered"
                            size="sm"
                            value={editingCaliberName}
                            onChange={(event) => setEditingCaliberName(event.target.value)}
                          />
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              color="primary"
                              isLoading={savingCaliberId === caliber.id}
                              onClick={() => {
                                void saveLookupCaliberEdit(caliber.id);
                              }}
                            >
                              Save
                            </Button>
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingCaliberId(null);
                                setEditingCaliberName("");
                              }}
                            >
                              Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-900">{caliber.caliberName}</p>
                            <p className="text-xs text-slate-500">{caliber.productCount} product(s)</p>
                          </div>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="flat"
                              onClick={() => {
                                setEditingCaliberId(caliber.id);
                                setEditingCaliberName(caliber.caliberName);
                              }}
                            >
                              Edit
                            </Button>
                            <Button
                              size="sm"
                              color="danger"
                              variant="flat"
                              isLoading={deletingCaliberId === caliber.id}
                              onClick={() => {
                                void removeLookupCaliber(caliber);
                              }}
                            >
                              Delete
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </CardBody>
      </Card>

      <Modal isOpen={editingId !== null} onOpenChange={(open) => !open && stopEdit()} size="4xl">
        <ModalContent>
          <ModalHeader className="flex flex-col gap-1">
            <span className="text-lg font-semibold">Edit Product Details</span>
            {editingProduct && (
              <span className="text-xs font-medium text-slate-500">
                #{editingProduct.id} - Updated {formatDate(editingProduct.updatedAt)}
              </span>
            )}
          </ModalHeader>
          <ModalBody className="space-y-4">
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
                  <p className="font-semibold text-slate-900">{editingImages.length}</p>
                </div>
              </div>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-slate-900">Product Images</p>
                <Button size="sm" variant="flat" color="primary" onClick={openImageModal}>
                  Manage Images
                </Button>
              </div>

              {editingImages.length > 0 ? (
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {editingImages.map((image) => (
                    <div key={image.id} className="overflow-hidden rounded-lg border border-slate-200">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={image.imageUrl} alt={editForm.modelNo} className="h-24 w-full object-cover" />
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-slate-500">No images attached to this product.</p>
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

            <Textarea
              variant="bordered"
              label="Description"
              minRows={3}
              value={editForm.description}
              onChange={(event) => updateEditField("description", event.target.value)}
              classNames={editFieldClassNames}
            />

            <Switch
              isSelected={editForm.inStock}
              onValueChange={(value) => updateEditField("inStock", value)}
            >
              In Stock
            </Switch>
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

      <Modal isOpen={isImageModalOpen} onOpenChange={(open) => !open && closeImageModal()} size="3xl">
        <ModalContent>
          <ModalHeader>Manage Images</ModalHeader>
          <ModalBody className="space-y-4">
            <p className="text-sm text-slate-600">{imageUploadHelperText}</p>

            {isImagekitConfigured && (
              <IKContext
                publicKey={imagekitPublicKey}
                urlEndpoint={imagekitUrlEndpoint}
                authenticator={authenticator}
              >
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                  <IKUpload
                    fileName={`inventory-model-${editingId ?? "unknown"}`}
                    folder="/stock-products"
                    useUniqueFileName
                    className="w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-slate-700 sm:w-auto"
                    onUploadStart={() => {
                      setUploadingImage(true);
                      appToast("info", {
                        title: "Upload started",
                        description: "Uploading image to ImageKit.",
                      });
                    }}
                    onSuccess={(response: ImageKitUploadResponse) => {
                      void (async () => {
                        try {
                          await addImageToProduct(response.url, response.fileId);
                          appToast("success", {
                            title: "Image uploaded",
                            description: "Image added to this product.",
                          });
                        } catch (uploadError) {
                          const message =
                            uploadError instanceof Error
                              ? uploadError.message
                              : "Failed to attach uploaded image";
                          appToast("error", {
                            title: "Upload attach failed",
                            description: message,
                          });
                        } finally {
                          setUploadingImage(false);
                        }
                      })();
                    }}
                    onError={(uploadError: unknown) => {
                      console.error(uploadError);
                      setUploadingImage(false);
                      appToast("error", {
                        title: "Upload failed",
                        description: "Please try uploading this image again.",
                      });
                    }}
                  />
                  <Chip color={uploadingImage ? "warning" : "success"} variant="flat" className="mt-3">
                    {uploadingImage ? "Uploading..." : "Ready"}
                  </Chip>
                </div>
              </IKContext>
            )}

            <div className="grid gap-3 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-[1fr_1fr_auto]">
              <Input
                variant="bordered"
                label="Image URL"
                placeholder="https://ik.imagekit.io/..."
                value={manualImageUrl}
                onChange={(event) => setManualImageUrl(event.target.value)}
              />
              <Input
                variant="bordered"
                label="File ID"
                placeholder="imagekit-file-id"
                value={manualFileId}
                onChange={(event) => setManualFileId(event.target.value)}
              />
              <Button
                color="primary"
                className="h-12 self-end"
                isLoading={addingImageManually}
                onClick={handleManualImageAdd}
              >
                Add Image
              </Button>
            </div>

            {editingImages.length > 0 ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {editingImages.map((image) => (
                  <div key={image.id} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.imageUrl} alt={editForm.modelNo} className="h-28 w-full object-cover" />
                    <div className="space-y-2 p-2">
                      <p className="truncate text-[11px] text-slate-500">{image.fileId}</p>
                      <Button
                        size="sm"
                        color="danger"
                        variant="flat"
                        fullWidth
                        isLoading={deletingImageId === image.id}
                        onClick={() => {
                          void handleImageDelete(image);
                        }}
                      >
                        Remove
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-slate-500">No images attached yet.</p>
            )}
          </ModalBody>
          <ModalFooter>
            <Button
              variant="flat"
              onClick={closeImageModal}
              isDisabled={uploadingImage || addingImageManually || deletingImageId !== null}
            >
              Done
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
                  {deleteCandidate.inStock ? "In Stock" : "Out of Stock"}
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

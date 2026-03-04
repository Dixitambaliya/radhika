"use client";

import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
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
  deleteProduct,
  deleteProductImage,
  getProductById,
  getProducts,
  updateProduct,
  type InStockFilter,
  type Product,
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
  modelNo: "",
  quantity: "",
  description: "",
  color: "",
  caliber: "",
  inStock: true,
  images: [],
};

function toEditForm(product: Product): ProductPayload {
  return {
    modelNo: product.modelNo,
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

export default function InventoryDashboard() {
  const [products, setProducts] = useState<Product[]>([]);
  const [query, setQuery] = useState("");
  const [caliberFilter, setCaliberFilter] = useState("");
  const [inStockFilter, setInStockFilter] = useState<InStockFilter>("all");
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
      "min-h-12 bg-white px-3 shadow-none border-none ring-0 focus-within:ring-0 focus-within:shadow-none data-[focus=true]:border-none data-[focus=true]:ring-0",
    input: "outline-none focus:outline-none focus:ring-0 focus-visible:outline-none",
  };

  const editFieldClassNames = {
    inputWrapper: "min-h-12 bg-white px-3 shadow-none",
  };

  const stockTabSharedClassName =
    "h-10 min-w-[140px] border font-semibold transition-colors data-[focus-visible=true]:outline-none data-[focus-visible=true]:ring-2 data-[focus-visible=true]:ring-sky-500/35";

  const productTypes = useMemo(() => {
    const values = new Set<string>();
    for (const product of products) {
      values.add(product.caliber);
    }
    return Array.from(values).sort((left, right) => left.localeCompare(right));
  }, [products]);

  const loadProducts = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const rows = await getProducts({
        q: query,
        caliber: caliberFilter,
        inStock: inStockFilter,
      });
      setProducts(rows);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Failed to load inventory");
    } finally {
      setLoading(false);
    }
  }, [caliberFilter, inStockFilter, query]);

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
                Search by model/quantity, filter by caliber, and check stock status.
              </p>
            </div>
            <Chip color="primary" variant="flat">
              {products.length} Item(s)
            </Chip>
          </div>
          <p
            className={`${statusStripClassName} px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700`}
          >
            Filter by stock and caliber to quickly edit or delete products.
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
            className="grid w-full items-end gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 xl:grid-cols-[minmax(320px,1.6fr)_minmax(240px,1fr)_140px_140px]"
            onSubmit={submitFilters}
          >
            <Input
              variant="flat"
              label="quantity / Model Search"
              placeholder="Search products..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              classNames={filterFieldClassNames}
            />
            <Input
              variant="flat"
              label="Caliber Filter"
              placeholder="e.g. 3135"
              value={caliberFilter}
              onChange={(event) => setCaliberFilter(event.target.value)}
              description={
                productTypes.length
                  ? `Available: ${productTypes.join(", ")}`
                  : undefined
              }
              classNames={filterFieldClassNames}
            />
            <Button
              type="submit"
              color="primary"
              className="h-12 w-full font-semibold shadow-sm"
              isDisabled={loading}
            >
              Apply
            </Button>
            <Button
              variant="flat"
              className="h-12 w-full bg-slate-200/70 font-semibold"
              onClick={() => {
                setQuery("");
                setCaliberFilter("");
                setInStockFilter("all");
                loadProducts().catch((refreshError) => {
                  setError(
                    refreshError instanceof Error
                      ? refreshError.message
                      : "Failed to refresh inventory",
                  );
                });
              }}
            >
              Reset
            </Button>
          </form>
        </CardHeader>
        <CardBody className="space-y-4 pt-3">
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2">
            <Tabs
              selectedKey={inStockFilter}
              onSelectionChange={(key) => setInStockFilter(String(key) as InStockFilter)}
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
                    <TableCell>{product.quantity}</TableCell>
                    <TableCell>{product.caliber}</TableCell>
                    <TableCell>{product.color}</TableCell>
                    <TableCell>
                      <Chip color={product.inStock ? "success" : "danger"} variant="flat" size="sm">
                        {product.inStock ? "In Stock" : "Out of Stock"}
                      </Chip>
                    </TableCell>
                    <TableCell>
                      {product.images[0]?.imageUrl ? (
                        <div className="flex items-center gap-2">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={product.images[0].imageUrl}
                            alt={product.quantity}
                            className="h-8 w-8 rounded-md object-cover"
                          />
                          <span className="text-xs text-slate-500">{product.images[0].imageUrl}</span>
                        </div>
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
                onChange={(event) => updateEditField("modelNo", event.target.value)}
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
                label="Color"
                value={editForm.color}
                onChange={(event) => updateEditField("color", event.target.value)}
                classNames={editFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Caliber"
                value={editForm.caliber}
                onChange={(event) => updateEditField("caliber", event.target.value)}
                classNames={editFieldClassNames}
              />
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
                  Caliber {deleteCandidate.caliber} - {deleteCandidate.inStock ? "In Stock" : "Out of Stock"}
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

"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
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
import {
  deleteProduct,
  getProducts,
  updateProduct,
  type InStockFilter,
  type Product,
  type ProductPayload,
} from "@/lib/api";

const EMPTY_EDIT_FORM: ProductPayload = {
  modelNo: "",
  quantity: "",
  description: "",
  color: "",
  caliber: "",
  inStock: true,
  images: [],
};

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
  const [editForm, setEditForm] = useState<ProductPayload>(EMPTY_EDIT_FORM);
  const [savingEdit, setSavingEdit] = useState(false);

  const filterFieldClassNames = {
    inputWrapper:
      "min-h-12 border-slate-300/90 bg-slate-50/75 px-2 data-[hover=true]:border-sky-400 group-data-[focus=true]:border-sky-500 group-data-[focus=true]:bg-white group-data-[focus=true]:ring-2 group-data-[focus=true]:ring-sky-500/15",
  };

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

  useEffect(() => {
    loadProducts().catch((effectError) => {
      setError(effectError instanceof Error ? effectError.message : "Failed to load inventory");
    });
  }, [loadProducts]);

  function startEdit(product: Product) {
    setEditingId(product.id);
    setEditForm({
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
    });
  }

  function stopEdit() {
    setEditingId(null);
    setEditForm(EMPTY_EDIT_FORM);
    setSavingEdit(false);
  }

  function updateEditField<K extends keyof ProductPayload>(
    field: K,
    value: ProductPayload[K],
  ) {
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
      stopEdit();
      await loadProducts();
    } catch (editError) {
      setError(editError instanceof Error ? editError.message : "Failed to update product");
      setSavingEdit(false);
    }
  }

  async function handleDelete(product: Product) {
    const shouldDelete = window.confirm(`Delete ${product.quantity} (${product.modelNo})?`);
    if (!shouldDelete) {
      return;
    }

    setError(null);
    setNotice(null);

    try {
      await deleteProduct(product.id);
      setNotice("Product deleted.");
      await loadProducts();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Failed to delete product");
    }
  }

  return (
    <div className="space-y-4">
      <Card className="surface-card border border-sky-200/70 bg-gradient-to-r from-slate-50 to-sky-50/30">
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
          <p className="status-strip px-3 py-2 text-xs font-semibold uppercase tracking-[0.1em] text-amber-700">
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

      <Card className="surface-card border border-slate-200/80 bg-gradient-to-b from-slate-50 to-slate-100/45">
        <CardHeader className="pb-1">
          <form
            className="grid w-full items-end gap-4 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 xl:grid-cols-[minmax(320px,1.6fr)_minmax(240px,1fr)_140px_140px]"
            onSubmit={submitFilters}
          >
            <Input
              variant="bordered"
              label="quantity / Model Search"
              placeholder="Search products..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              classNames={filterFieldClassNames}
            />
            <Input
              variant="bordered"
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
              onPress={() => {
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
              color="primary"
              variant="bordered"
            >
              <Tab key="all" title="All Stock" />
              <Tab key="true" title="In Stock" />
              <Tab key="false" title="Out of Stock" />
            </Tabs>
          </div>

          <div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-50/60">
            <Table
              aria-label="Inventory products table"
              removeWrapper
              classNames={{ table: "min-w-[980px]" }}
            >
              <TableHeader>
                <TableColumn>MODEL</TableColumn>
                <TableColumn>quantity</TableColumn>
                <TableColumn>CALIBER</TableColumn>
                <TableColumn>COLOR</TableColumn>
                <TableColumn>STOCK</TableColumn>
                <TableColumn>IMAGE</TableColumn>
                <TableColumn>UPDATED</TableColumn>
                <TableColumn>ACTIONS</TableColumn>
              </TableHeader>
              <TableBody emptyContent={loading ? "Loading inventory..." : "No products found."}>
                {products.map((product) => (
                  <TableRow key={product.id}>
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
                            src={product.images[0]?.imageUrl}
                            alt={product.quantity}
                            className="h-8 w-8 rounded-md object-cover"
                          />
                          <span className="text-xs text-slate-500">
                            {product.images[0]?.imageUrl}
                          </span>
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
                          onPress={() => startEdit(product)}
                        >
                          Edit
                        </Button>
                        <Button
                          size="sm"
                          color="danger"
                          variant="flat"
                          onPress={() => handleDelete(product)}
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

      <Modal isOpen={editingId !== null} onOpenChange={(open) => !open && stopEdit()} size="2xl">
        <ModalContent>
          <ModalHeader>Edit Product</ModalHeader>
          <ModalBody className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                variant="bordered"
                label="Model Number"
                value={editForm.modelNo}
                onChange={(event) => updateEditField("modelNo", event.target.value)}
                classNames={filterFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Quantity"
                value={editForm.quantity}
                onChange={(event) => updateEditField("quantity", event.target.value)}
                classNames={filterFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Color"
                value={editForm.color}
                onChange={(event) => updateEditField("color", event.target.value)}
                classNames={filterFieldClassNames}
              />
              <Input
                variant="bordered"
                label="Caliber"
                value={editForm.caliber}
                onChange={(event) => updateEditField("caliber", event.target.value)}
                classNames={filterFieldClassNames}
              />
            </div>

            <Textarea
              variant="bordered"
              label="Description"
              minRows={3}
              value={editForm.description}
              onChange={(event) => updateEditField("description", event.target.value)}
              classNames={filterFieldClassNames}
            />

            <Switch
              isSelected={editForm.inStock}
              onValueChange={(value) => updateEditField("inStock", value)}
            >
              Stock Toggle
            </Switch>
          </ModalBody>
          <ModalFooter>
            <Button variant="flat" onPress={stopEdit}>
              Cancel
            </Button>
            <Button color="primary" onPress={submitEdit} isLoading={savingEdit}>
              Save Changes
            </Button>
          </ModalFooter>
        </ModalContent>
      </Modal>
    </div>
  );
}

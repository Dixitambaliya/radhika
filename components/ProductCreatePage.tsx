"use client";

import { FormEvent, Key, useCallback, useEffect, useMemo, useState } from "react";
import {
  Autocomplete,
  AutocompleteItem,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  Input,
  Switch,
  Textarea,
} from "@heroui/react";
import ImageUploader from "@/components/ImageUploader";
import {
  createModelNumber,
  createProduct,
  deleteModelNumber,
  getModels,
  getProductTypes,
  updateModelNumber,
  type ProductModel,
  type ProductTypeOption,
  type ProductPayload,
  type UploadedImage,
} from "@/lib/api";
import { appToast } from "@/lib/toast";

const EMPTY_FORM: ProductPayload = {
  modelId: null,
  modelNo: "",
  type: "",
  quantity: "",
  description: "",
  color: "",
  caliber: "",
  inStock: true,
  images: [],
};

function normalizeModelText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeTypeText(value: string): string {
  return value.trim().toLowerCase();
}

function sortModels(rows: ProductModel[]): ProductModel[] {
  return [...rows].sort((left, right) => left.modelNo.localeCompare(right.modelNo));
}

export default function ProductCreatePage() {
  const [form, setForm] = useState<ProductPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [models, setModels] = useState<ProductModel[]>([]);
  const [typeOptions, setTypeOptions] = useState<ProductTypeOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(true);
  const [refreshingModels, setRefreshingModels] = useState(false);
  const [typeInputValue, setTypeInputValue] = useState("");
  const [modelInputValue, setModelInputValue] = useState("");

  const [newModelInput, setNewModelInput] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [creatingModel, setCreatingModel] = useState(false);
  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [editingModelNo, setEditingModelNo] = useState("");
  const [savingModelId, setSavingModelId] = useState<number | null>(null);
  const [deletingModelId, setDeletingModelId] = useState<number | null>(null);

  const inputStyles = {
    base: "w-full",
    label: "text-slate-700 font-medium",
    inputWrapper:
      "min-h-14 rounded-xl border border-slate-300 bg-white px-4 shadow-sm transition-all",
    input: "text-slate-900 placeholder:text-slate-400",
  };

  const reloadModels = useCallback(async () => {
    setRefreshingModels(true);
    try {
      const [rows, types] = await Promise.all([getModels(), getProductTypes()]);
      setModels(sortModels(rows));
      setTypeOptions(types);
    } catch (error) {
      appToast("error", {
        title: "Failed to load product metadata",
        description: error instanceof Error ? error.message : "Unable to fetch models or types.",
      });
    } finally {
      setRefreshingModels(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;

    void (async () => {
      try {
        const [rows, types] = await Promise.all([getModels(), getProductTypes()]);
        if (!mounted) {
          return;
        }
        setModels(sortModels(rows));
        setTypeOptions(types);
      } catch (error) {
        if (!mounted) {
          return;
        }
        appToast("error", {
          title: "Failed to load product metadata",
          description: error instanceof Error ? error.message : "Unable to fetch models or types.",
        });
      } finally {
        if (mounted) {
          setLoadingModels(false);
        }
      }
    })();

    return () => {
      mounted = false;
    };
  }, []);

  function upsertModel(model: ProductModel) {
    setModels((current) => {
      const withoutCurrent = current.filter((entry) => entry.id !== model.id);
      return sortModels([model, ...withoutCurrent]);
    });
  }

  async function ensureModelRecord(rawModelNo: string): Promise<ProductModel | null> {
    const modelNo = rawModelNo.trim();
    if (!modelNo) {
      appToast("warning", {
        title: "Model number required",
        description: "Please type or select a model number.",
      });
      return null;
    }

    const existing = models.find(
      (entry) => normalizeModelText(entry.modelNo) === normalizeModelText(modelNo),
    );
    if (existing) {
      return existing;
    }

    const response = await createModelNumber(modelNo);
    const createdModel: ProductModel = {
      id: response.model.id,
      modelNo: response.model.modelNo,
      productCount: 0,
    };

    upsertModel(createdModel);

    appToast(response.created ? "success" : "info", {
      title: response.created ? "Model created" : "Model already exists",
      description: response.model.modelNo,
    });

    return createdModel;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!form.modelNo || !form.type || !form.quantity || !form.color || !form.caliber) {
      appToast("warning", {
        title: "Missing required fields",
        description: "Model number, type, quantity, color, and caliber are required.",
      });
      return;
    }

    setSaving(true);

    try {
      const model = await ensureModelRecord(form.modelNo);
      if (!model) {
        setSaving(false);
        return;
      }

      const created = await createProduct({
        ...form,
        modelId: model.id,
        modelNo: model.modelNo,
        type: form.type.trim(),
        quantity: form.quantity.trim(),
        description: form.description.trim(),
        color: form.color.trim(),
        caliber: form.caliber.trim(),
      });

      appToast("success", {
        title: "Product saved",
        description: `${created.quantity} (${created.modelNo}) stored in database.`,
      });

      setForm(EMPTY_FORM);
      setTypeInputValue("");
      setModelInputValue("");
      await reloadModels();
    } catch (error) {
      appToast("error", {
        title: "Save failed",
        description: error instanceof Error ? error.message : "Failed to save product.",
      });
    } finally {
      setSaving(false);
    }
  }

  const modelOptions = useMemo(() => {
    const token = normalizeModelText(modelInputValue);
    if (!token) {
      return models;
    }

    return models.filter((model) => normalizeModelText(model.modelNo).includes(token));
  }, [modelInputValue, models]);

  const canCreateFromInput = useMemo(() => {
    const token = normalizeModelText(modelInputValue);
    if (!token) {
      return false;
    }

    return !models.some((model) => normalizeModelText(model.modelNo) === token);
  }, [modelInputValue, models]);

  const visibleTypes = useMemo(() => {
    const token = normalizeTypeText(typeInputValue);
    if (!token) {
      return typeOptions;
    }
    return typeOptions.filter((entry) => normalizeTypeText(entry.type).includes(token));
  }, [typeInputValue, typeOptions]);

  const canCreateTypeFromInput = useMemo(() => {
    const token = normalizeTypeText(typeInputValue);
    if (!token) {
      return false;
    }
    return !typeOptions.some((entry) => normalizeTypeText(entry.type) === token);
  }, [typeInputValue, typeOptions]);

  const modelAutocompleteItems = useMemo(() => {
    const items = modelOptions.map((model) => ({ key: String(model.id), label: model.modelNo }));
    if (canCreateFromInput) {
      items.unshift({ key: "__create__", label: `Add "${modelInputValue.trim()}"` });
    }
    return items;
  }, [canCreateFromInput, modelInputValue, modelOptions]);

  const typeAutocompleteItems = useMemo(() => {
    const items = visibleTypes.map((entry) => ({ key: entry.type, label: entry.type }));
    if (canCreateTypeFromInput) {
      items.unshift({ key: "__create_type__", label: `Add "${typeInputValue.trim()}"` });
    }
    return items;
  }, [canCreateTypeFromInput, typeInputValue, visibleTypes]);

  async function handleTypeSelection(key: Key | null) {
    if (key === null) {
      return;
    }

    const keyText = String(key);
    if (keyText === "__create_type__") {
      const customType = typeInputValue.trim();
      if (!customType) {
        return;
      }
      setForm((current) => ({ ...current, type: customType }));
      setTypeInputValue(customType);
      setTypeOptions((current) => {
        if (current.some((entry) => normalizeTypeText(entry.type) === normalizeTypeText(customType))) {
          return current;
        }
        return [{ type: customType, productCount: 0 }, ...current];
      });
      return;
    }

    setForm((current) => ({ ...current, type: keyText }));
    setTypeInputValue(keyText);
  }

  function handleTypeInputChange(value: string) {
    setTypeInputValue(value);
    setForm((current) => ({ ...current, type: value }));
  }

  async function handleModelSelection(key: Key | null) {
    if (key === null) {
      return;
    }

    const keyText = String(key);

    if (keyText === "__create__") {
      const model = await ensureModelRecord(modelInputValue);
      if (!model) {
        return;
      }

      setForm((current) => ({
        ...current,
        modelId: model.id,
        modelNo: model.modelNo,
      }));
      setModelInputValue(model.modelNo);
      return;
    }

    const selectedId = Number.parseInt(keyText, 10);
    if (!Number.isInteger(selectedId)) {
      return;
    }

    const model = models.find((entry) => entry.id === selectedId);
    if (!model) {
      return;
    }

    setForm((current) => ({
      ...current,
      modelId: model.id,
      modelNo: model.modelNo,
    }));
    setModelInputValue(model.modelNo);
  }

  function handleModelInputChange(value: string) {
    setModelInputValue(value);

    const token = normalizeModelText(value);
    if (!token) {
      setForm((current) => ({ ...current, modelId: null, modelNo: "" }));
      return;
    }

    const existing = models.find((entry) => normalizeModelText(entry.modelNo) === token);
    if (existing) {
      setForm((current) => ({
        ...current,
        modelId: existing.id,
        modelNo: existing.modelNo,
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      modelId: null,
      modelNo: value,
    }));
  }

  async function handleCreateModelFromManager() {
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
      const model = await ensureModelRecord(modelNo);
      if (model) {
        setNewModelInput("");
      }
    } catch (error) {
      appToast("error", {
        title: "Failed to create model",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setCreatingModel(false);
    }
  }

  const filteredManageModels = useMemo(() => {
    const token = normalizeModelText(modelFilter);
    if (!token) {
      return models;
    }

    return models.filter((model) => normalizeModelText(model.modelNo).includes(token));
  }, [modelFilter, models]);

  async function saveModelEdit(modelId: number) {
    const nextModelNo = editingModelNo.trim();
    if (!nextModelNo) {
      appToast("warning", {
        title: "Model required",
        description: "Model number cannot be empty.",
      });
      return;
    }

    setSavingModelId(modelId);
    try {
      const updated = await updateModelNumber(modelId, nextModelNo);
      setModels((current) =>
        sortModels(
          current.map((model) =>
            model.id === modelId ? { ...model, modelNo: updated.modelNo } : model,
          ),
        ),
      );

      if (form.modelId === modelId) {
        setForm((current) => ({
          ...current,
          modelNo: updated.modelNo,
        }));
        setModelInputValue(updated.modelNo);
      }

      setEditingModelId(null);
      setEditingModelNo("");
      appToast("success", {
        title: "Model updated",
        description: updated.modelNo,
      });
    } catch (error) {
      appToast("error", {
        title: "Model update failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSavingModelId(null);
    }
  }

  async function removeModel(model: ProductModel) {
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

      if (form.modelId === model.id) {
        setForm((current) => ({
          ...current,
          modelId: null,
          modelNo: "",
        }));
        setModelInputValue("");
      }

      appToast("success", {
        title: "Model deleted",
        description: model.modelNo,
      });
    } catch (error) {
      appToast("error", {
        title: "Model delete failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setDeletingModelId(null);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="border border-slate-200 bg-white shadow-sm">
        <CardBody className="space-y-3">
          <div className="flex items-start justify-between">
            <div>
              <h1 className="text-3xl font-semibold text-slate-900">Import / Add Product Model</h1>
              <p className="text-sm text-slate-600">Upload model images and store product details.</p>
            </div>
            <Chip variant="flat" color="primary">
              Product Workflow
            </Chip>
          </div>

          <div className="flex gap-2">
            <Chip color={form.inStock ? "success" : "danger"} variant="flat">
              {form.inStock ? "In Stock" : "Out of Stock"}
            </Chip>
            <Chip variant="flat">{form.images.length} image(s)</Chip>
            <Chip variant="flat" color={loadingModels || refreshingModels ? "warning" : "success"}>
              {loadingModels || refreshingModels ? "Refreshing models..." : `${models.length} model(s)`}
            </Chip>
          </div>
        </CardBody>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <Card className="border border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <h2 className="text-xl font-semibold text-slate-900">Product Details</h2>
          </CardHeader>

          <CardBody className="p-6">
            <form className="space-y-6" onSubmit={handleSubmit}>
              <div className="grid gap-5 sm:grid-cols-2">
                <Autocomplete
                  isRequired
                  allowsCustomValue
                  label="Type"
                  placeholder="Select type or enter new type"
                  inputValue={typeInputValue}
                  selectedKey={form.type ? form.type : null}
                  onInputChange={handleTypeInputChange}
                  onSelectionChange={(key) => {
                    void handleTypeSelection(key);
                  }}
                  listboxProps={{
                    emptyContent: typeInputValue.trim()
                      ? "No matching types. Select Add option."
                      : "No types available",
                  }}
                  classNames={inputStyles}
                  items={typeAutocompleteItems}
                >
                  {(item) => <AutocompleteItem key={item.key}>{item.label}</AutocompleteItem>}
                </Autocomplete>

                <Autocomplete
                  isRequired
                  allowsCustomValue
                  label="Model Number"
                  placeholder="Search model or type a new one"
                  inputValue={modelInputValue}
                  selectedKey={form.modelId ? String(form.modelId) : null}
                  onInputChange={handleModelInputChange}
                  onSelectionChange={(key) => {
                    void handleModelSelection(key);
                  }}
                  listboxProps={{
                    emptyContent: modelInputValue.trim()
                      ? "No matching models. Select Add option."
                      : "No models available",
                  }}
                  classNames={inputStyles}
                  items={modelAutocompleteItems}
                >
                  {(item) => <AutocompleteItem key={item.key}>{item.label}</AutocompleteItem>}
                </Autocomplete>

                <Input
                  isRequired
                  variant="bordered"
                  label="Quantity"
                  placeholder="e.g. 25"
                  value={form.quantity}
                  onChange={(event) => setForm((current) => ({ ...current, quantity: event.target.value }))}
                  classNames={inputStyles}
                />

                <Input
                  isRequired
                  variant="bordered"
                  label="Color"
                  placeholder="e.g. Gold"
                  value={form.color}
                  onChange={(event) => setForm((current) => ({ ...current, color: event.target.value }))}
                  classNames={inputStyles}
                />

                <Input
                  isRequired
                  variant="bordered"
                  label="Caliber"
                  placeholder="e.g. 3135"
                  value={form.caliber}
                  onChange={(event) => setForm((current) => ({ ...current, caliber: event.target.value }))}
                  classNames={inputStyles}
                />
              </div>

              <div className="flex items-center gap-3">
                <Switch
                  isSelected={form.inStock}
                  onValueChange={(value) => setForm((current) => ({ ...current, inStock: value }))}
                  size="md"
                  color="success"
                />
                <span className="text-sm font-medium text-slate-700">In Stock</span>
              </div>

              <Textarea
                variant="bordered"
                label="Description"
                minRows={4}
                placeholder="Add product notes..."
                value={form.description}
                onChange={(event) =>
                  setForm((current) => ({ ...current, description: event.target.value }))
                }
                classNames={inputStyles}
              />

              <ImageUploader
                images={form.images}
                onChange={(images: UploadedImage[]) =>
                  setForm((current) => ({
                    ...current,
                    images,
                  }))
                }
              />

              <div className="flex gap-4 pt-2">
                <Button color="primary" type="submit" isLoading={saving} className="px-8 font-semibold">
                  Save Product
                </Button>

                <Button
                  variant="flat"
                  className="bg-slate-200 px-8"
                  onClick={() => {
                    setForm(EMPTY_FORM);
                    setTypeInputValue("");
                    setModelInputValue("");
                  }}
                >
                  Reset
                </Button>
              </div>
            </form>
          </CardBody>
        </Card>

        <Card className="border border-slate-200 bg-white shadow-sm">
          <CardHeader>
            <h2 className="text-lg font-semibold text-slate-900">Model Manager</h2>
          </CardHeader>

          <CardBody className="space-y-3">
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
                  void handleCreateModelFromManager();
                }}
              >
                Add
              </Button>
            </div>

            <Input
              variant="bordered"
              label="Search Models"
              placeholder="Type to filter..."
              value={modelFilter}
              onChange={(event) => setModelFilter(event.target.value)}
            />

            <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
              {filteredManageModels.length === 0 ? (
                <p className="px-2 py-1 text-sm text-slate-500">No models found.</p>
              ) : (
                filteredManageModels.map((model) => (
                  <div
                    key={model.id}
                    className="space-y-2 rounded-lg border border-slate-200 bg-white p-2"
                  >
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
                              void saveModelEdit(model.id);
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
                              void removeModel(model);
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
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

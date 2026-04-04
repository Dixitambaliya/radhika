"use client";

import { FormEvent, Key, useCallback, useMemo, useState } from "react";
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
  Tab,
  Tabs,
} from "@heroui/react";
import ImageUploader from "@/components/ImageUploader";
import {
  createCaliberName,
  createColorName,
  createModelNumber,
  createProduct,
  deleteCaliberName,
  deleteColorName,
  deleteModelNumber,
  getCalibers,
  getColors,
  getModels,
  getProductTypes,
  updateCaliberName,
  updateColorName,
  updateModelNumber,
  type ProductCaliber,
  type ProductColor,
  type ProductModel,
  type ProductTypeOption,
  type ProductPayload,
  type UploadedImage,
} from "@/lib/api";
import { deriveInStockFromQuantity } from "@/lib/stock-status";
import { appToast } from "@/lib/toast";

const EMPTY_FORM: ProductPayload = {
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

function normalizeModelText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeTypeText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeColorText(value: string): string {
  return value.trim().toLowerCase();
}

function normalizeCaliberText(value: string): string {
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

export default function ProductCreatePage() {
  const [form, setForm] = useState<ProductPayload>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const [models, setModels] = useState<ProductModel[]>([]);
  const [colors, setColors] = useState<ProductColor[]>([]);
  const [calibers, setCalibers] = useState<ProductCaliber[]>([]);
  const [typeOptions, setTypeOptions] = useState<ProductTypeOption[]>([]);
  const [loadingModels, setLoadingModels] = useState(false);
  const [loadingTypes, setLoadingTypes] = useState(false);
  const [loadingColors, setLoadingColors] = useState(false);
  const [loadingCalibers, setLoadingCalibers] = useState(false);
  const [modelsLoaded, setModelsLoaded] = useState(false);
  const [typesLoaded, setTypesLoaded] = useState(false);
  const [colorsLoaded, setColorsLoaded] = useState(false);
  const [calibersLoaded, setCalibersLoaded] = useState(false);
  const [typeInputValue, setTypeInputValue] = useState("");
  const [modelInputValue, setModelInputValue] = useState("");
  const [colorInputValue, setColorInputValue] = useState("");
  const [caliberInputValue, setCaliberInputValue] = useState("");
  const [managerTab, setManagerTab] = useState<"models" | "colors" | "calibers">("models");

  const [newModelInput, setNewModelInput] = useState("");
  const [modelFilter, setModelFilter] = useState("");
  const [creatingModel, setCreatingModel] = useState(false);
  const [editingModelId, setEditingModelId] = useState<number | null>(null);
  const [editingModelNo, setEditingModelNo] = useState("");
  const [savingModelId, setSavingModelId] = useState<number | null>(null);
  const [deletingModelId, setDeletingModelId] = useState<number | null>(null);

  const [newColorInput, setNewColorInput] = useState("");
  const [colorFilter, setColorFilter] = useState("");
  const [creatingColor, setCreatingColor] = useState(false);
  const [editingColorId, setEditingColorId] = useState<number | null>(null);
  const [editingColorName, setEditingColorName] = useState("");
  const [savingColorId, setSavingColorId] = useState<number | null>(null);
  const [deletingColorId, setDeletingColorId] = useState<number | null>(null);

  const [newCaliberInput, setNewCaliberInput] = useState("");
  const [caliberFilter, setCaliberFilter] = useState("");
  const [creatingCaliber, setCreatingCaliber] = useState(false);
  const [editingCaliberId, setEditingCaliberId] = useState<number | null>(null);
  const [editingCaliberName, setEditingCaliberName] = useState("");
  const [savingCaliberId, setSavingCaliberId] = useState<number | null>(null);
  const [deletingCaliberId, setDeletingCaliberId] = useState<number | null>(null);
  const autoInStock = deriveInStockFromQuantity(form.quantity, form.inStock);

  const inputStyles = {
    base: "w-full",
    label: "text-slate-700 font-medium",
    inputWrapper:
      "min-h-14 rounded-xl border border-slate-300 bg-white px-4 shadow-sm transition-all",
    input: "text-slate-900 placeholder:text-slate-400",
  };

  const loadModels = useCallback(async (force = false) => {
    if (loadingModels || (!force && modelsLoaded)) {
      return;
    }

    setLoadingModels(true);
    try {
      const rows = await getModels();
      setModels(sortModels(rows));
      setModelsLoaded(true);
    } catch (error) {
      appToast("error", {
        title: "Failed to load models",
        description: error instanceof Error ? error.message : "Unable to fetch models.",
      });
    } finally {
      setLoadingModels(false);
    }
  }, [loadingModels, modelsLoaded]);

  const loadTypes = useCallback(async (force = false) => {
    if (loadingTypes || (!force && typesLoaded)) {
      return;
    }

    setLoadingTypes(true);
    try {
      const types = await getProductTypes();
      setTypeOptions(types);
      setTypesLoaded(true);
    } catch (error) {
      appToast("error", {
        title: "Failed to load types",
        description: error instanceof Error ? error.message : "Unable to fetch types.",
      });
    } finally {
      setLoadingTypes(false);
    }
  }, [loadingTypes, typesLoaded]);

  const loadColors = useCallback(async (force = false) => {
    if (loadingColors || (!force && colorsLoaded)) {
      return;
    }

    setLoadingColors(true);
    try {
      const colorRows = await getColors();
      setColors(sortColors(colorRows));
      setColorsLoaded(true);
    } catch (error) {
      appToast("error", {
        title: "Failed to load colors",
        description: error instanceof Error ? error.message : "Unable to fetch colors.",
      });
    } finally {
      setLoadingColors(false);
    }
  }, [colorsLoaded, loadingColors]);

  const loadCalibers = useCallback(async (force = false) => {
    if (loadingCalibers || (!force && calibersLoaded)) {
      return;
    }

    setLoadingCalibers(true);
    try {
      const caliberRows = await getCalibers();
      setCalibers(sortCalibers(caliberRows));
      setCalibersLoaded(true);
    } catch (error) {
      appToast("error", {
        title: "Failed to load calibers",
        description: error instanceof Error ? error.message : "Unable to fetch calibers.",
      });
    } finally {
      setLoadingCalibers(false);
    }
  }, [calibersLoaded, loadingCalibers]);

  const refreshLoadedMetadata = useCallback(async () => {
    const tasks: Promise<void>[] = [];
    if (modelsLoaded) {
      tasks.push(loadModels(true));
    }
    if (typesLoaded) {
      tasks.push(loadTypes(true));
    }
    if (colorsLoaded) {
      tasks.push(loadColors(true));
    }
    if (calibersLoaded) {
      tasks.push(loadCalibers(true));
    }

    if (tasks.length) {
      await Promise.all(tasks);
    }
  }, [
    calibersLoaded,
    colorsLoaded,
    loadCalibers,
    loadColors,
    loadModels,
    loadTypes,
    modelsLoaded,
    typesLoaded,
  ]);

  const isMetadataLoading = loadingModels || loadingTypes || loadingColors || loadingCalibers;

  function upsertModel(model: ProductModel) {
    setModels((current) => {
      const withoutCurrent = current.filter((entry) => entry.id !== model.id);
      return sortModels([model, ...withoutCurrent]);
    });
  }

  function upsertColor(color: ProductColor) {
    setColors((current) => {
      const withoutCurrent = current.filter((entry) => entry.id !== color.id);
      return sortColors([color, ...withoutCurrent]);
    });
  }

  function upsertCaliber(caliber: ProductCaliber) {
    setCalibers((current) => {
      const withoutCurrent = current.filter((entry) => entry.id !== caliber.id);
      return sortCalibers([caliber, ...withoutCurrent]);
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

  async function ensureColorRecord(rawColorName: string): Promise<ProductColor | null> {
    const colorName = rawColorName.trim();
    if (!colorName) {
      appToast("warning", {
        title: "Color required",
        description: "Please type or select a color.",
      });
      return null;
    }

    const existing = colors.find(
      (entry) => normalizeColorText(entry.colorName) === normalizeColorText(colorName),
    );
    if (existing) {
      return existing;
    }

    const response = await createColorName(colorName);
    const createdColor: ProductColor = {
      id: response.color.id,
      colorName: response.color.colorName,
      productCount: 0,
    };

    upsertColor(createdColor);

    appToast(response.created ? "success" : "info", {
      title: response.created ? "Color created" : "Color already exists",
      description: response.color.colorName,
    });

    return createdColor;
  }

  async function ensureCaliberRecord(rawCaliberName: string): Promise<ProductCaliber | null> {
    const caliberName = rawCaliberName.trim();
    if (!caliberName) {
      appToast("warning", {
        title: "Caliber required",
        description: "Please type or select a caliber.",
      });
      return null;
    }

    const existing = calibers.find(
      (entry) => normalizeCaliberText(entry.caliberName) === normalizeCaliberText(caliberName),
    );
    if (existing) {
      return existing;
    }

    const response = await createCaliberName(caliberName);
    const createdCaliber: ProductCaliber = {
      id: response.caliber.id,
      caliberName: response.caliber.caliberName,
      productCount: 0,
    };

    upsertCaliber(createdCaliber);

    appToast(response.created ? "success" : "info", {
      title: response.created ? "Caliber created" : "Caliber already exists",
      description: response.caliber.caliberName,
    });

    return createdCaliber;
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
      const [model, color, caliber] = await Promise.all([
        ensureModelRecord(form.modelNo),
        ensureColorRecord(form.color),
        ensureCaliberRecord(form.caliber),
      ]);

      if (!model || !color || !caliber) {
        setSaving(false);
        return;
      }

      const created = await createProduct({
        ...form,
        modelId: model.id,
        modelNo: model.modelNo,
        colorId: color.id,
        color: color.colorName,
        caliberId: caliber.id,
        caliber: caliber.caliberName,
        type: form.type.trim(),
        quantity: form.quantity.trim(),
        description: "",
        inStock: autoInStock,
      });

      appToast("success", {
        title: "Product saved",
        description: `${created.quantity} (${created.modelNo}) stored in database.`,
      });

      setForm(EMPTY_FORM);
      setTypeInputValue("");
      setModelInputValue("");
      setColorInputValue("");
      setCaliberInputValue("");
      await refreshLoadedMetadata();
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

  const colorOptions = useMemo(() => {
    const token = normalizeColorText(colorInputValue);
    if (!token) {
      return colors;
    }
    return colors.filter((entry) => normalizeColorText(entry.colorName).includes(token));
  }, [colorInputValue, colors]);

  const canCreateColorFromInput = useMemo(() => {
    const token = normalizeColorText(colorInputValue);
    if (!token) {
      return false;
    }
    return !colors.some((entry) => normalizeColorText(entry.colorName) === token);
  }, [colorInputValue, colors]);

  const caliberOptions = useMemo(() => {
    const token = normalizeCaliberText(caliberInputValue);
    if (!token) {
      return calibers;
    }
    return calibers.filter((entry) => normalizeCaliberText(entry.caliberName).includes(token));
  }, [caliberInputValue, calibers]);

  const canCreateCaliberFromInput = useMemo(() => {
    const token = normalizeCaliberText(caliberInputValue);
    if (!token) {
      return false;
    }
    return !calibers.some((entry) => normalizeCaliberText(entry.caliberName) === token);
  }, [caliberInputValue, calibers]);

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

  const colorAutocompleteItems = useMemo(() => {
    const items = colorOptions.map((entry) => ({ key: String(entry.id), label: entry.colorName }));
    if (canCreateColorFromInput) {
      items.unshift({ key: "__create_color__", label: `Add "${colorInputValue.trim()}"` });
    }
    return items;
  }, [canCreateColorFromInput, colorInputValue, colorOptions]);

  const caliberAutocompleteItems = useMemo(() => {
    const items = caliberOptions.map((entry) => ({ key: String(entry.id), label: entry.caliberName }));
    if (canCreateCaliberFromInput) {
      items.unshift({ key: "__create_caliber__", label: `Add "${caliberInputValue.trim()}"` });
    }
    return items;
  }, [caliberInputValue, caliberOptions, canCreateCaliberFromInput]);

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

  async function handleColorSelection(key: Key | null) {
    if (key === null) {
      return;
    }

    const keyText = String(key);

    if (keyText === "__create_color__") {
      const color = await ensureColorRecord(colorInputValue);
      if (!color) {
        return;
      }

      setForm((current) => ({
        ...current,
        colorId: color.id,
        color: color.colorName,
      }));
      setColorInputValue(color.colorName);
      return;
    }

    const selectedId = Number.parseInt(keyText, 10);
    if (!Number.isInteger(selectedId)) {
      return;
    }

    const color = colors.find((entry) => entry.id === selectedId);
    if (!color) {
      return;
    }

    setForm((current) => ({
      ...current,
      colorId: color.id,
      color: color.colorName,
    }));
    setColorInputValue(color.colorName);
  }

  function handleColorInputChange(value: string) {
    setColorInputValue(value);

    const token = normalizeColorText(value);
    if (!token) {
      setForm((current) => ({ ...current, colorId: null, color: "" }));
      return;
    }

    const existing = colors.find((entry) => normalizeColorText(entry.colorName) === token);
    if (existing) {
      setForm((current) => ({
        ...current,
        colorId: existing.id,
        color: existing.colorName,
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      colorId: null,
      color: value,
    }));
  }

  async function handleCaliberSelection(key: Key | null) {
    if (key === null) {
      return;
    }

    const keyText = String(key);

    if (keyText === "__create_caliber__") {
      const caliber = await ensureCaliberRecord(caliberInputValue);
      if (!caliber) {
        return;
      }

      setForm((current) => ({
        ...current,
        caliberId: caliber.id,
        caliber: caliber.caliberName,
      }));
      setCaliberInputValue(caliber.caliberName);
      return;
    }

    const selectedId = Number.parseInt(keyText, 10);
    if (!Number.isInteger(selectedId)) {
      return;
    }

    const caliber = calibers.find((entry) => entry.id === selectedId);
    if (!caliber) {
      return;
    }

    setForm((current) => ({
      ...current,
      caliberId: caliber.id,
      caliber: caliber.caliberName,
    }));
    setCaliberInputValue(caliber.caliberName);
  }

  function handleCaliberInputChange(value: string) {
    setCaliberInputValue(value);

    const token = normalizeCaliberText(value);
    if (!token) {
      setForm((current) => ({ ...current, caliberId: null, caliber: "" }));
      return;
    }

    const existing = calibers.find((entry) => normalizeCaliberText(entry.caliberName) === token);
    if (existing) {
      setForm((current) => ({
        ...current,
        caliberId: existing.id,
        caliber: existing.caliberName,
      }));
      return;
    }

    setForm((current) => ({
      ...current,
      caliberId: null,
      caliber: value,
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

  async function handleCreateColorFromManager() {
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
      const color = await ensureColorRecord(colorName);
      if (color) {
        setNewColorInput("");
      }
    } catch (error) {
      appToast("error", {
        title: "Failed to create color",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setCreatingColor(false);
    }
  }

  async function handleCreateCaliberFromManager() {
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
      const caliber = await ensureCaliberRecord(caliberName);
      if (caliber) {
        setNewCaliberInput("");
      }
    } catch (error) {
      appToast("error", {
        title: "Failed to create caliber",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setCreatingCaliber(false);
    }
  }

  const filteredManageColors = useMemo(() => {
    const token = normalizeColorText(colorFilter);
    if (!token) {
      return colors;
    }

    return colors.filter((color) => normalizeColorText(color.colorName).includes(token));
  }, [colorFilter, colors]);

  const filteredManageCalibers = useMemo(() => {
    const token = normalizeCaliberText(caliberFilter);
    if (!token) {
      return calibers;
    }

    return calibers.filter((caliber) => normalizeCaliberText(caliber.caliberName).includes(token));
  }, [caliberFilter, calibers]);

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

  async function saveColorEdit(colorId: number) {
    const nextColorName = editingColorName.trim();
    if (!nextColorName) {
      appToast("warning", {
        title: "Color required",
        description: "Color cannot be empty.",
      });
      return;
    }

    setSavingColorId(colorId);
    try {
      const updated = await updateColorName(colorId, nextColorName);
      setColors((current) =>
        sortColors(
          current.map((color) =>
            color.id === colorId ? { ...color, colorName: updated.colorName } : color,
          ),
        ),
      );

      if (form.colorId === colorId) {
        setForm((current) => ({
          ...current,
          color: updated.colorName,
        }));
        setColorInputValue(updated.colorName);
      }

      setEditingColorId(null);
      setEditingColorName("");
      appToast("success", {
        title: "Color updated",
        description: updated.colorName,
      });
    } catch (error) {
      appToast("error", {
        title: "Color update failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSavingColorId(null);
    }
  }

  async function saveCaliberEdit(caliberId: number) {
    const nextCaliberName = editingCaliberName.trim();
    if (!nextCaliberName) {
      appToast("warning", {
        title: "Caliber required",
        description: "Caliber cannot be empty.",
      });
      return;
    }

    setSavingCaliberId(caliberId);
    try {
      const updated = await updateCaliberName(caliberId, nextCaliberName);
      setCalibers((current) =>
        sortCalibers(
          current.map((caliber) =>
            caliber.id === caliberId ? { ...caliber, caliberName: updated.caliberName } : caliber,
          ),
        ),
      );

      if (form.caliberId === caliberId) {
        setForm((current) => ({
          ...current,
          caliber: updated.caliberName,
        }));
        setCaliberInputValue(updated.caliberName);
      }

      setEditingCaliberId(null);
      setEditingCaliberName("");
      appToast("success", {
        title: "Caliber updated",
        description: updated.caliberName,
      });
    } catch (error) {
      appToast("error", {
        title: "Caliber update failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setSavingCaliberId(null);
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

  async function removeColor(color: ProductColor) {
    const shouldDelete = window.confirm(
      `Delete color "${color.colorName}"? This will fail if products are still using it.`,
    );
    if (!shouldDelete) {
      return;
    }

    setDeletingColorId(color.id);
    try {
      await deleteColorName(color.id);
      setColors((current) => current.filter((entry) => entry.id !== color.id));

      if (form.colorId === color.id) {
        setForm((current) => ({
          ...current,
          colorId: null,
          color: "",
        }));
        setColorInputValue("");
      }

      appToast("success", {
        title: "Color deleted",
        description: color.colorName,
      });
    } catch (error) {
      appToast("error", {
        title: "Color delete failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setDeletingColorId(null);
    }
  }

  async function removeCaliber(caliber: ProductCaliber) {
    const shouldDelete = window.confirm(
      `Delete caliber "${caliber.caliberName}"? This will fail if products are still using it.`,
    );
    if (!shouldDelete) {
      return;
    }

    setDeletingCaliberId(caliber.id);
    try {
      await deleteCaliberName(caliber.id);
      setCalibers((current) => current.filter((entry) => entry.id !== caliber.id));

      if (form.caliberId === caliber.id) {
        setForm((current) => ({
          ...current,
          caliberId: null,
          caliber: "",
        }));
        setCaliberInputValue("");
      }

      appToast("success", {
        title: "Caliber deleted",
        description: caliber.caliberName,
      });
    } catch (error) {
      appToast("error", {
        title: "Caliber delete failed",
        description: error instanceof Error ? error.message : "Please try again.",
      });
    } finally {
      setDeletingCaliberId(null);
    }
  }

  function handleManagerTabChange(key: Key) {
    const nextTab = String(key) as "models" | "colors" | "calibers";
    setManagerTab(nextTab);

    if (nextTab === "models") {
      void loadModels();
      return;
    }

    if (nextTab === "colors") {
      void loadColors();
      return;
    }

    void loadCalibers();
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
            <Chip color={autoInStock ? "success" : "danger"} variant="flat">
              {autoInStock ? "In Stock" : "Out of Stock"}
            </Chip>
            <Chip color={form.hasDial ? "secondary" : "default"} variant="flat">
              {form.hasDial ? "Dial" : "No Dial"}
            </Chip>
            <Chip variant="flat">{form.images.length} image(s)</Chip>
            <Chip variant="flat" color={isMetadataLoading ? "warning" : "success"}>
              {isMetadataLoading
                ? "Loading metadata..."
                : `${models.length} model(s), ${colors.length} color(s), ${calibers.length} caliber(s)`}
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
                  onFocus={() => {
                    void loadTypes();
                  }}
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
                  onFocus={() => {
                    void loadModels();
                  }}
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

                <Autocomplete
                  isRequired
                  label="Color"
                  allowsCustomValue
                  placeholder="Select color or type a new one"
                  inputValue={colorInputValue}
                  selectedKey={form.colorId ? String(form.colorId) : null}
                  onFocus={() => {
                    void loadColors();
                  }}
                  onInputChange={handleColorInputChange}
                  onSelectionChange={(key) => {
                    void handleColorSelection(key);
                  }}
                  listboxProps={{
                    emptyContent: colorInputValue.trim()
                      ? "No matching colors. Select Add option."
                      : "No colors available",
                  }}
                  classNames={inputStyles}
                  items={colorAutocompleteItems}
                >
                  {(item) => <AutocompleteItem key={item.key}>{item.label}</AutocompleteItem>}
                </Autocomplete>

                <Autocomplete
                  isRequired
                  label="Caliber"
                  allowsCustomValue
                  placeholder="Select caliber or type a new one"
                  inputValue={caliberInputValue}
                  selectedKey={form.caliberId ? String(form.caliberId) : null}
                  onFocus={() => {
                    void loadCalibers();
                  }}
                  onInputChange={handleCaliberInputChange}
                  onSelectionChange={(key) => {
                    void handleCaliberSelection(key);
                  }}
                  listboxProps={{
                    emptyContent: caliberInputValue.trim()
                      ? "No matching calibers. Select Add option."
                      : "No calibers available",
                  }}
                  classNames={inputStyles}
                  items={caliberAutocompleteItems}
                >
                  {(item) => <AutocompleteItem key={item.key}>{item.label}</AutocompleteItem>}
                </Autocomplete>
              </div>

              <div className="flex flex-wrap items-center gap-6">
                <div className="flex items-center gap-3">
                  <Switch
                    isSelected={autoInStock}
                    isDisabled
                    size="md"
                    color="success"
                  />
                  <span className="text-sm font-medium text-slate-700">
                    Auto stock status (quantity 10 or less = out of stock)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <Switch
                    isSelected={form.hasDial}
                    onValueChange={(value) => setForm((current) => ({ ...current, hasDial: value }))}
                    size="md"
                    color="secondary"
                  />
                  <span className="text-sm font-medium text-slate-700">Dial Available</span>
                </div>
              </div>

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
                    setColorInputValue("");
                    setCaliberInputValue("");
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
            <h2 className="text-lg font-semibold text-slate-900">Lookup Manager</h2>
          </CardHeader>

          <CardBody className="space-y-3">
            <Tabs
              selectedKey={managerTab}
              onSelectionChange={handleManagerTabChange}
              variant="bordered"
            >
              <Tab key="models" title="Models" />
              <Tab key="colors" title="Colors" />
              <Tab key="calibers" title="Calibers" />
            </Tabs>

            {managerTab === "models" && (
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
                  onFocus={() => {
                    void loadModels();
                  }}
                  onChange={(event) => setModelFilter(event.target.value)}
                />

                <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {filteredManageModels.length === 0 ? (
                    <p className="px-2 py-1 text-sm text-slate-500">No models found.</p>
                  ) : (
                    filteredManageModels.map((model) => (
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
              </>
            )}

            {managerTab === "colors" && (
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
                      void handleCreateColorFromManager();
                    }}
                  >
                    Add
                  </Button>
                </div>

                <Input
                  variant="bordered"
                  label="Search Colors"
                  placeholder="Type to filter..."
                  value={colorFilter}
                  onFocus={() => {
                    void loadColors();
                  }}
                  onChange={(event) => setColorFilter(event.target.value)}
                />

                <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {filteredManageColors.length === 0 ? (
                    <p className="px-2 py-1 text-sm text-slate-500">No colors found.</p>
                  ) : (
                    filteredManageColors.map((color) => (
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
                                  void saveColorEdit(color.id);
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
                                  void removeColor(color);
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

            {managerTab === "calibers" && (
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
                      void handleCreateCaliberFromManager();
                    }}
                  >
                    Add
                  </Button>
                </div>

                <Input
                  variant="bordered"
                  label="Search Calibers"
                  placeholder="Type to filter..."
                  value={caliberFilter}
                  onFocus={() => {
                    void loadCalibers();
                  }}
                  onChange={(event) => setCaliberFilter(event.target.value)}
                />

                <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
                  {filteredManageCalibers.length === 0 ? (
                    <p className="px-2 py-1 text-sm text-slate-500">No calibers found.</p>
                  ) : (
                    filteredManageCalibers.map((caliber) => (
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
                                  void saveCaliberEdit(caliber.id);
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
                                  void removeCaliber(caliber);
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
      </div>
    </div>
  );
}

"use client";

import { FormEvent, useEffect, useState } from "react";
import {
    Button,
    Card,
    CardBody,
    CardHeader,
    Chip,
    Input,
    Switch,
    Textarea,
    Select,
    SelectItem,
} from "@heroui/react";
import ImageUploader from "@/components/ImageUploader";
import {
    createProduct,
    getModelNumbers,
    type ProductPayload,
    type UploadedImage,
} from "@/lib/api";
import { appToast } from "@/lib/toast";

const EMPTY_FORM: ProductPayload = {
    modelNo: "",
    quantity: "",
    description: "",
    color: "",
    caliber: "",
    inStock: true,
    images: [],
};

export default function ProductCreatePage() {
    const [form, setForm] = useState<ProductPayload>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);
    const [models, setModels] = useState<string[]>([]);
    const [loadingModels, setLoadingModels] = useState(true);

    const inputStyles = {
        base: "w-full",
        label: "text-slate-700 font-medium",
        inputWrapper:
            "min-h-14 rounded-xl border border-slate-300 bg-white px-4 shadow-sm transition-all",
        input: "text-slate-900 placeholder:text-slate-400",
    };

    // Load model numbers from API
    useEffect(() => {
        async function loadModels() {
            try {
                const rows = await getModelNumbers();
                setModels(rows);
            } catch (error) {
                appToast("error", {
                    title: "Failed to load models",
                    description:
                        error instanceof Error
                            ? error.message
                            : "Unable to fetch model numbers.",
                });
            } finally {
                setLoadingModels(false);
            }
        }

        loadModels();
    }, []);

    async function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (!form.modelNo || !form.quantity || !form.color || !form.caliber) {
            appToast("warning", {
                title: "Missing required fields",
                description:
                    "Model number, quantity, color, and caliber are required.",
            });
            return;
        }

        setSaving(true);

        try {
            const created = await createProduct({
                ...form,
                modelNo: form.modelNo.trim(),
                quantity: form.quantity.trim(),
                description: form.description.trim(),
                color: form.color.trim(),
                caliber: form.caliber.trim(),
                inStock: form.inStock,
            });

            appToast("success", {
                title: "Product saved",
                description: `${created.quantity} (${created.modelNo}) stored in database.`,
            });

            setForm(EMPTY_FORM);
        } catch (err) {
            appToast("error", {
                title: "Save failed",
                description:
                    err instanceof Error ? err.message : "Failed to save product.",
            });
        } finally {
            setSaving(false);
        }
    }

    return (
        <div className="space-y-6">
            <Card className="border border-slate-200 bg-white shadow-sm">
                <CardBody className="space-y-3">
                    <div className="flex justify-between items-start">
                        <div>
                            <h1 className="text-3xl font-semibold text-slate-900">
                                Import / Add Product Model
                            </h1>
                            <p className="text-sm text-slate-600">
                                Upload model images and store product details.
                            </p>
                        </div>
                        <Chip variant="flat" color="primary">
                            Product Workflow
                        </Chip>
                    </div>

                    <div className="flex gap-2">
                        <Chip
                            color={form.inStock ? "success" : "danger"}
                            variant="flat"
                        >
                            {form.inStock ? "In Stock" : "Out of Stock"}
                        </Chip>
                        <Chip variant="flat">
                            {form.images.length} image(s)
                        </Chip>
                    </div>
                </CardBody>
            </Card>

            <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
                <Card className="border border-slate-200 bg-white shadow-sm">
                    <CardHeader>
                        <h2 className="text-xl font-semibold text-slate-900">
                            Product Details
                        </h2>
                    </CardHeader>

                    <CardBody className="p-6">
                        <form className="space-y-6" onSubmit={handleSubmit}>
                            <div className="grid gap-5 sm:grid-cols-2">

                                {/* Model Dropdown */}
                                <div className="flex flex-col gap-1">
                                    <label className="text-sm font-medium text-slate-700">
                                        Model Number
                                    </label>

                                    <Select
                                        isRequired
                                        placeholder="Select model number"
                                        selectedKeys={form.modelNo ? [form.modelNo] : []}
                                        onSelectionChange={(keys) => {
                                            const selected = Array.from(keys)[0] as string;
                                            setForm((prev) => ({ ...prev, modelNo: selected }));
                                        }}
                                        popoverProps={{
                                            placement: "bottom-start",
                                            offset: 4,
                                        }}
                                        classNames={{
                                            trigger:
                                                "h-12 rounded-md border border-slate-400 bg-white px-4 pr-10 hover:border-slate-600 focus:border-blue-600 transition-all",
                                            popoverContent:
                                                "bg-white border border-slate-400 rounded-md shadow-md",
                                            listbox:
                                                "bg-white p-1 max-h-60 overflow-y-auto",
                                        }}
                                    >
                                        {models.map((model) => (
                                            <SelectItem
                                                key={model}
                                                className="rounded-sm px-3 py-2 hover:bg-slate-100 cursor-pointer"
                                            >
                                                {model}
                                            </SelectItem>
                                        ))}
                                    </Select>
                                </div>

                                <Input
                                    isRequired
                                    variant="bordered"
                                    label="Quantity"
                                    placeholder="e.g. 25"
                                    value={form.quantity}
                                    onChange={(e) =>
                                        setForm({ ...form, quantity: e.target.value })
                                    }
                                    classNames={inputStyles}
                                />

                                <Input
                                    isRequired
                                    variant="bordered"
                                    label="Color"
                                    placeholder="e.g. Gold"
                                    value={form.color}
                                    onChange={(e) =>
                                        setForm({ ...form, color: e.target.value })
                                    }
                                    classNames={inputStyles}
                                />

                                <Input
                                    isRequired
                                    variant="bordered"
                                    label="Caliber"
                                    placeholder="e.g. 3135"
                                    value={form.caliber}
                                    onChange={(e) =>
                                        setForm({ ...form, caliber: e.target.value })
                                    }
                                    classNames={inputStyles}
                                />
                            </div>

                            <div className="flex items-center gap-3">
                                <Switch
                                    isSelected={form.inStock}
                                    onValueChange={(value) =>
                                        setForm({ ...form, inStock: value })
                                    }
                                    size="md"
                                    color="success"
                                />
                                <span className="text-sm font-medium text-slate-700">
                                    In Stock
                                </span>
                            </div>

                            <Textarea
                                variant="bordered"
                                label="Description"
                                minRows={4}
                                placeholder="Add product notes..."
                                value={form.description}
                                onChange={(e) =>
                                    setForm({ ...form, description: e.target.value })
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
                                <Button
                                    color="primary"
                                    type="submit"
                                    isLoading={saving}
                                    className="px-8 font-semibold"
                                >
                                    Save Product
                                </Button>

                                <Button
                                    variant="flat"
                                    className="bg-slate-200 px-8"
                                    onClick={() => setForm(EMPTY_FORM)}
                                >
                                    Reset
                                </Button>
                            </div>
                        </form>
                    </CardBody>
                </Card>

                <Card className="border border-slate-200 bg-white shadow-sm">
                    <CardHeader>
                        <h2 className="text-lg font-semibold text-slate-900">
                            Quick Guide
                        </h2>
                    </CardHeader>

                    <CardBody className="space-y-2 text-sm text-slate-600">
                        <p>1. Select model from dropdown.</p>
                        <p>2. Fill required fields.</p>
                        <p>3. Upload product images.</p>
                        <p>4. Toggle stock status and save product.</p>
                    </CardBody>
                </Card>
            </div>
        </div>
    );
} 

"use client";

import { FormEvent, useState } from "react";
import {
    addToast,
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
import { createProduct, type ProductPayload, type UploadedImage } from "@/lib/api";

const EMPTY_FORM: ProductPayload = {
    modelNo: "",
    name: "",
    description: "",
    color: "",
    type: "",
    inStock: true,
    images: [],
};

export default function ProductCreatePage() {
    const [form, setForm] = useState<ProductPayload>(EMPTY_FORM);
    const [saving, setSaving] = useState(false);

    const inputStyles = {
        base: "w-full",
        label: "text-slate-700 font-medium",
        inputWrapper:
            "min-h-14 rounded-xl border border-slate-300 bg-white px-4 shadow-sm transition-all " +
            "data-[hover=true]:border-sky-400 " +
            "group-data-[focus=true]:border-sky-500 " +
            "focus-visible:ring-0",
        input: "text-slate-900 placeholder:text-slate-400 focus:outline-none",
    };

    async function handleSubmit(e: FormEvent<HTMLFormElement>) {
        e.preventDefault();

        if (!form.modelNo || !form.name || !form.color || !form.type) {
            addToast({
                title: "Missing required fields",
                description: "Model number, name, color, and type are required.",
                color: "warning",
            });
            return;
        }

        setSaving(true);

        try {
            const created = await createProduct({
                ...form,
                modelNo: form.modelNo.trim(),
                name: form.name.trim(),
                description: form.description.trim(),
                color: form.color.trim(),
                type: form.type.trim(),
            });

            addToast({
                title: "Product saved",
                description: `${created.name} (${created.modelNo}) stored in database.`,
                color: "success",
            });

            setForm(EMPTY_FORM);
        } catch (err) {
            addToast({
                title: "Save failed",
                description: err instanceof Error ? err.message : "Failed to save",
                color: "danger",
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
                        <Chip color={form.inStock ? "success" : "danger"} variant="flat">
                            {form.inStock ? "In Stock" : "Out of Stock"}
                        </Chip>
                        <Chip variant="flat">{form.images.length} image(s)</Chip>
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

                    <CardBody className="rounded-2xl bg-slate-50 p-6">
                        <form className="space-y-6" onSubmit={handleSubmit}>
                            <div className="grid gap-5 sm:grid-cols-2">
                                <Input
                                    isRequired
                                    variant="bordered"
                                    label="Model Number"
                                    placeholder="e.g. 90127"
                                    value={form.modelNo}
                                    onChange={(e) =>
                                        setForm({ ...form, modelNo: e.target.value })
                                    }
                                    classNames={inputStyles}
                                />

                                <Input
                                    isRequired
                                    variant="bordered"
                                    label="Product Name"
                                    placeholder="e.g. Date Master"
                                    value={form.name}
                                    onChange={(e) =>
                                        setForm({ ...form, name: e.target.value })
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
                                    label="Type"
                                    placeholder="e.g. Day & Date"
                                    value={form.type}
                                    onChange={(e) =>
                                        setForm({ ...form, type: e.target.value })
                                    }
                                    classNames={inputStyles}
                                />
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

                            {/* iOS style inline switch */}
                            <Switch
                                isSelected={form.inStock}
                                onValueChange={(value) =>
                                    setForm({ ...form, inStock: value })
                                }
                                size="md"
                                color="success"
                                classNames={{
                                    base: "inline-flex items-center gap-1 w-auto",
                                    label: "text-sm font-medium text-slate-700 whitespace-nowrap",
                                }}
                            >
                                Mark as in stock
                            </Switch>

                            <ImageUploader
                                images={form.images}
                                onChange={(images: UploadedImage[]) =>
                                    setForm({ ...form, images })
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
                                    onPress={() => setForm(EMPTY_FORM)}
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
                        <p>1. Fill required fields.</p>
                        <p>2. Upload product images.</p>
                        <p>3. Toggle stock status.</p>
                        <p>4. Save product.</p>
                    </CardBody>
                </Card>
            </div>
        </div>
    );
}

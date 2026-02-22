"use client";

import { useMemo, useState } from "react";
import { addToast, Button, Card, CardBody, Chip } from "@heroui/react";
import { IKContext, IKUpload } from "imagekitio-react";
import type { UploadedImage } from "@/lib/api";

type ImageKitUploadResponse = {
  fileId: string;
  url: string;
};

interface ImageUploaderProps {
  images: UploadedImage[];
  onChange: (images: UploadedImage[]) => void;
}

export default function ImageUploader({ images, onChange }: ImageUploaderProps) {
  const [uploading, setUploading] = useState(false);
  const [uploadCount, setUploadCount] = useState(1);

  const publicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY ?? "";
  const urlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT ?? "";
  const isConfigured = Boolean(publicKey && urlEndpoint);

  const helperText = useMemo(() => {
    if (isConfigured) {
      return "Upload one image at a time. You can add multiple images.";
    }

    return "Set NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY and NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT to enable upload.";
  }, [isConfigured]);

  const authenticator = async () => {
    const response = await fetch("/api/imagekit/auth");
    if (!response.ok) {
      addToast({
        title: "Auth failed",
        description: "Image upload authorization failed.",
        color: "danger",
      });
      throw new Error("Image upload auth failed");
    }

    return response.json();
  };

  return (
    <Card className="surface-card border border-slate-200/80 shadow-none">
      <CardBody className="space-y-3">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.12em] text-slate-800">Model Images</p>
          <p className="text-xs text-slate-500">{helperText}</p>
        </div>

        {isConfigured && (
          <IKContext
            publicKey={publicKey}
            urlEndpoint={urlEndpoint}
            authenticator={authenticator}
          >
            <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <IKUpload
                fileName={`stock-model-${uploadCount}`}
                folder="/stock-products"
                useUniqueFileName
                className="w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-slate-700 sm:w-auto"
                onUploadStart={() => {
                  setUploading(true);
                  addToast({
                    title: "Upload started",
                    description: "Your image is being uploaded.",
                    color: "primary",
                  });
                }}
                onSuccess={(response: ImageKitUploadResponse) => {
                  onChange([
                    ...images,
                    {
                      imageUrl: response.url,
                      fileId: response.fileId,
                    },
                  ]);
                  setUploadCount((current) => current + 1);
                  setUploading(false);
                  addToast({
                    title: "Image uploaded",
                    description: "Image added to this product draft.",
                    color: "success",
                  });
                }}
                onError={(error: unknown) => {
                  console.error(error);
                  setUploading(false);
                  addToast({
                    title: "Upload failed",
                    description: "Please try uploading this image again.",
                    color: "danger",
                  });
                }}
              />
              <Chip color={uploading ? "warning" : "success"} variant="flat">
                {uploading ? "Uploading..." : "Ready"}
              </Chip>
            </div>
          </IKContext>
        )}

        {images.length > 0 && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((image) => (
              <div
                key={image.fileId}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={image.imageUrl}
                  alt="Product upload"
                  className="h-24 w-full object-cover"
                />
                <div className="p-2">
                  <Button
                    size="sm"
                    color="danger"
                    variant="flat"
                    fullWidth
                    onPress={() => {
                      onChange(images.filter((entry) => entry.fileId !== image.fileId));
                      addToast({
                        title: "Image removed",
                        description: "Removed from product import list.",
                        color: "warning",
                      });
                    }}
                  >
                    Remove
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardBody>
    </Card>
  );
}

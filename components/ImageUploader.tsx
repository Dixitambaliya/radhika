"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { Button, Card, CardBody, Chip } from "@heroui/react";
import { IKContext, IKUpload } from "imagekitio-react";
import type { UploadedImage } from "@/lib/api";
import { getStoredAuthToken } from "@/lib/client-auth";
import { appToast } from "@/lib/toast";
import { surfaceCardClassName } from "@/lib/ui-classes";

type ImageKitUploadResponse = {
  fileId: string;
  url: string;
};

type AuthParams = {
  token: string;
  expire: number;
  signature: string;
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
      return "Upload one or more images. You can add multiple images.";
    }

    return "Set NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY and NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT to enable upload.";
  }, [isConfigured]);

  // Cache auth params for the lifetime of this component mount so we don't
  // make a round-trip to /api/imagekit/auth for every single image file.
  // ImageKit tokens expire in ~30 minutes; we refresh 60 s before expiry.
  const authCacheRef = useRef<(AuthParams & { fetchedAt: number }) | null>(null);

  const authenticator = useCallback(async (): Promise<AuthParams> => {
    const now = Math.floor(Date.now() / 1000);
    const cached = authCacheRef.current;

    // Reuse the cached token if it won't expire within the next 60 seconds.
    if (cached && cached.expire - now > 60) {
      return { token: cached.token, expire: cached.expire, signature: cached.signature };
    }

    const token = getStoredAuthToken();
    const response = await fetch("/api/imagekit/auth", {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });

    if (!response.ok) {
      appToast("error", {
        title: "Auth failed",
        description: "Image upload authorization failed.",
      });
      throw new Error("Image upload auth failed");
    }

    const data = (await response.json()) as AuthParams;
    authCacheRef.current = { ...data, fetchedAt: now };
    return data;
  }, []);

  return (
    <Card className={`${surfaceCardClassName} border border-slate-200/80 shadow-none`}>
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
                multiple
                fileName={`stock-model-${uploadCount}`}
                folder="/stock-products"
                useUniqueFileName
                className="w-full text-sm text-slate-700 file:mr-3 file:rounded-lg file:border-0 file:bg-slate-900 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-white hover:file:bg-slate-700 sm:w-auto"
                onUploadStart={() => {
                  setUploading(true);
                  appToast("info", {
                    title: "Upload started",
                    description: "Your image is being uploaded.",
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
                  appToast("success", {
                    title: "Image uploaded",
                    description: "Image added to this product draft.",
                  });
                }}
                onError={(error: unknown) => {
                  console.error(error);
                  setUploading(false);
                  appToast("error", {
                    title: "Upload failed",
                    description: "Please try uploading this image again.",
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
                    onClick={() => {
                      onChange(images.filter((entry) => entry.fileId !== image.fileId));
                      appToast("warning", {
                        title: "Image removed",
                        description: "Removed from product import list.",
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

"use client";

import { IKContext, IKUpload } from "imagekitio-react";
import { useState } from "react";
import { Button } from "@heroui/react";

const publicKey = process.env.NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY!;
const urlEndpoint = process.env.NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT!;

interface ImageKitUploadResponse {
    fileId: string;
    name: string;
    url: string;
    thumbnailUrl?: string;
    height?: number;
    width?: number;
    size?: number;
    filePath?: string;
}

export default function ImageUploader({
    watchId,
    onUploaded,
}: {
    watchId: number;
    onUploaded: () => void;
}) {
    const [uploading, setUploading] = useState(false);

    const authenticator = async () => {
        const res = await fetch("/api/imagekit/auth");
        if (!res.ok) throw new Error("ImageKit auth failed");
        return res.json();
    };

    return (
        <IKContext
            publicKey={publicKey}
            urlEndpoint={urlEndpoint}
            authenticator={authenticator}
        >
            <IKUpload
                fileName={`watch_${watchId}_${Date.now()}`}
                folder="/watches"
                onUploadStart={() => setUploading(true)}
                onSuccess={async (res: ImageKitUploadResponse) => {
                    await fetch(`/api/watches/${watchId}/images`, {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({
                            imageUrl: res.url,
                            fileId: res.fileId,
                        }),
                    });

                    setUploading(false);
                    onUploaded();
                }}
                onError={(err: unknown) => {
                    console.error(err);
                    setUploading(false);
                }}
            />

            <Button isDisabled={uploading} className="mt-2">
                {uploading ? "Uploading..." : "Upload Image"}
            </Button>
        </IKContext>
    );
}

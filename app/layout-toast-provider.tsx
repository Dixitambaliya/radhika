"use client";

import { ToastProvider } from "@heroui/react";

export default function LayoutToastProvider() {
  return (
    <ToastProvider
      placement="top-right"
      maxVisibleToasts={4}
      toastProps={{
        radius: "md",
        variant: "bordered",
        timeout: 3000,
        shouldShowTimeoutProgress: true,
      }}
    />
  );
}

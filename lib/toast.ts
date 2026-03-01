"use client";

import { toast, type ToastOptions } from "react-toastify";

type ToastType = "success" | "error" | "warning" | "info";

interface AppToastMessage {
  title: string;
  description?: string;
}

function formatMessage({ title, description }: AppToastMessage) {
  return description ? `${title}\n${description}` : title;
}

export function appToast(
  type: ToastType,
  message: AppToastMessage,
  options?: ToastOptions
) {
  const text = formatMessage(message);

  if (type === "success") {
    toast.success(text, options);
    return;
  }

  if (type === "error") {
    toast.error(text, options);
    return;
  }

  if (type === "warning") {
    toast.warning(text, options);
    return;
  }

  toast.info(text, options);
}

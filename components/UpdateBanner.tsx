"use client";

import { useEffect, useState } from "react";

type UpdateState =
  | { status: "idle" }
  | { status: "available"; version: string }
  | { status: "downloading"; percent: number }
  | { status: "ready"; version: string };

/**
 * UpdateBanner
 *
 * Shows a slim banner at the top of the app when a new Electron update is
 * detected. This is purely cosmetic — the native dialog in electron-main.js
 * also fires, but this gives a softer in-app indicator.
 *
 * Only renders inside the packaged Electron app (window.electron is defined).
 * In the browser / Next.js dev server it is a no-op.
 */
export default function UpdateBanner() {
  const [update, setUpdate] = useState<UpdateState>({ status: "idle" });
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    const electron = (window as any).electron;
    if (!electron) return; // running in browser, not Electron

    electron.onUpdateAvailable?.((version: string) => {
      setUpdate({ status: "available", version });
      setDismissed(false);
    });

    electron.onUpdateProgress?.((percent: number) => {
      setUpdate({ status: "downloading", percent });
    });

    electron.onUpdateDownloaded?.((version: string) => {
      setUpdate({ status: "ready", version });
      setDismissed(false);
    });

    return () => {
      electron.removeUpdateListeners?.();
    };
  }, []);

  if (dismissed || update.status === "idle") return null;

  const handleInstall = () => {
    (window as any).electron?.installUpdate?.();
  };

  return (
    <div
      style={{
        position: "fixed",
        top: 0,
        left: 0,
        right: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        padding: "10px 20px",
        background:
          update.status === "ready"
            ? "linear-gradient(90deg, #16a34a, #15803d)"
            : "linear-gradient(90deg, #2563eb, #1d4ed8)",
        color: "#fff",
        fontSize: "14px",
        fontFamily: "Inter, system-ui, sans-serif",
        boxShadow: "0 2px 8px rgba(0,0,0,0.25)",
        gap: "12px",
      }}
    >
      <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
        {update.status === "available" && (
          <>
            <span>🔔</span>
            <span>
              Update <strong>v{update.version}</strong> is downloading in the
              background…
            </span>
          </>
        )}
        {update.status === "downloading" && (
          <>
            <span>⬇️</span>
            <span>Downloading update… {update.percent}%</span>
            <span
              style={{
                display: "inline-block",
                width: "160px",
                height: "6px",
                background: "rgba(255,255,255,0.3)",
                borderRadius: "4px",
                overflow: "hidden",
              }}
            >
              <span
                style={{
                  display: "block",
                  height: "100%",
                  width: `${update.percent}%`,
                  background: "#fff",
                  borderRadius: "4px",
                  transition: "width 0.3s ease",
                }}
              />
            </span>
          </>
        )}
        {update.status === "ready" && (
          <>
            <span>✅</span>
            <span>
              Version <strong>v{update.version}</strong> is ready to install.
            </span>
          </>
        )}
      </span>

      <span style={{ display: "flex", gap: "8px", flexShrink: 0 }}>
        {update.status === "ready" && (
          <button
            onClick={handleInstall}
            style={{
              padding: "4px 14px",
              borderRadius: "6px",
              border: "none",
              background: "#fff",
              color: "#15803d",
              fontWeight: 600,
              cursor: "pointer",
              fontSize: "13px",
            }}
          >
            Restart & Install
          </button>
        )}
        <button
          onClick={() => setDismissed(true)}
          aria-label="Dismiss update notification"
          style={{
            background: "transparent",
            border: "none",
            color: "rgba(255,255,255,0.8)",
            cursor: "pointer",
            fontSize: "18px",
            lineHeight: 1,
            padding: "0 4px",
          }}
        >
          ×
        </button>
      </span>
    </div>
  );
}

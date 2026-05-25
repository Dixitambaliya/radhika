const { contextBridge, ipcRenderer } = require("electron");

// Expose protected APIs to the renderer process
contextBridge.exposeInMainWorld("electron", {
  // ── Auto-updater ──────────────────────────────────────────────────────────
  // Call from any React component to trigger a manual update check
  checkForUpdate: () => ipcRenderer.invoke("check-for-update"),

  // Call to quit and install the already-downloaded update immediately
  installUpdate: () => ipcRenderer.invoke("install-update"),

  // Subscribe to update lifecycle events pushed from the main process
  onUpdateAvailable: (callback) => {
    ipcRenderer.on("update-available", (_event, version) => callback(version));
  },
  onUpdateProgress: (callback) => {
    ipcRenderer.on("update-download-progress", (_event, percent) => callback(percent));
  },
  onUpdateDownloaded: (callback) => {
    ipcRenderer.on("update-downloaded", (_event, version) => callback(version));
  },

  // Clean up a specific listener (call on component unmount)
  removeUpdateListeners: () => {
    ipcRenderer.removeAllListeners("update-available");
    ipcRenderer.removeAllListeners("update-download-progress");
    ipcRenderer.removeAllListeners("update-downloaded");
  },
});

const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const { fork } = require("child_process");
const net = require("net");
const fs = require("fs");

const isDev = !app.isPackaged;

let mainWindow;
let nextProcess;

// ─── Auto-Updater ────────────────────────────────────────────────────────────
// Only initialise the updater in production. In dev mode there is no packaged
// app to update, and electron-updater will just print warnings.
let autoUpdater;
if (!isDev) {
  autoUpdater = require("electron-updater").autoUpdater;

  // Log updater activity to the same log file used by the rest of the app
  // (configured after userDataPath is set up below)
}

function setupAutoUpdater(logPath, errorLogPath) {
  if (!autoUpdater) return;

  // Feed the updater our existing log helpers
  autoUpdater.logger = {
    info: (msg) => appendToLog(logPath, `[updater] ${msg}`),
    warn: (msg) => appendToLog(logPath, `[updater WARN] ${msg}`),
    error: (msg) => appendToLog(errorLogPath, `[updater ERROR] ${msg}`),
    debug: () => {},
  };

  // Don't auto-install on quit – let the user decide
  autoUpdater.autoInstallOnAppQuit = false;
  autoUpdater.autoDownload = true; // download silently, then ask user

  autoUpdater.on("checking-for-update", () => {
    appendToLog(logPath, "Checking for update...");
  });

  autoUpdater.on("update-available", (info) => {
    appendToLog(logPath, `Update available: v${info.version}`);
    // Optionally tell the renderer so it can show a subtle banner
    if (mainWindow) {
      mainWindow.webContents.send("update-available", info.version);
    }
  });

  autoUpdater.on("update-not-available", () => {
    appendToLog(logPath, "App is up-to-date.");
  });

  autoUpdater.on("download-progress", (progress) => {
    const pct = Math.round(progress.percent);
    appendToLog(logPath, `Downloading update... ${pct}%`);
    if (mainWindow) {
      mainWindow.webContents.send("update-download-progress", pct);
    }
  });

  autoUpdater.on("update-downloaded", (info) => {
    appendToLog(logPath, `Update downloaded: v${info.version}. Prompting user.`);
    if (mainWindow) {
      mainWindow.webContents.send("update-downloaded", info.version);
    }

    // Show a native dialog asking the user to restart
    dialog
      .showMessageBox(mainWindow, {
        type: "info",
        title: "Update Ready",
        message: `Version ${info.version} has been downloaded.`,
        detail: "Restart the app now to apply the update.",
        buttons: ["Restart Now", "Later"],
        defaultId: 0,
        cancelId: 1,
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall(false, true);
        }
      });
  });

  autoUpdater.on("error", (err) => {
    appendToLog(
      errorLogPath,
      `Auto-updater error: ${err ? err.message : "unknown"}`
    );
    // Never crash the app because of an update failure
  });
}

// ─── Existing helpers ─────────────────────────────────────────────────────────

function getProductionStandaloneDir() {
  const candidates = [
    path.join(process.resourcesPath, "app.asar.unpacked", ".next", "standalone"),
    path.join(__dirname, ".next", "standalone"),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(path.join(candidate, "server.js"))) {
      return candidate;
    }
  }

  return null;
}

function getStockProductCount(databasePath) {
  if (!databasePath || !fs.existsSync(databasePath)) {
    return 0;
  }

  try {
    const Database = require("better-sqlite3");
    const database = new Database(databasePath, {
      readonly: true,
      fileMustExist: true,
    });

    try {
      const row = database.prepare("SELECT COUNT(*) AS count FROM stock_products").get();
      return Number(row?.count ?? 0);
    } finally {
      database.close();
    }
  } catch (error) {
    console.warn(`Unable to inspect database at ${databasePath}:`, error);
    return 0;
  }
}

// This is where we want to store the working database in production
const userDataPath = app.getPath("userData");
const productionDbPath = path.join(userDataPath, "radhika.db");

// Ensure the user data directory exists before any file operations
try {
  fs.mkdirSync(userDataPath, { recursive: true });
} catch (err) {
  console.error(`Failed to create user data directory: ${userDataPath}`, err);
}

// Log file paths
const backendLogPath = path.join(userDataPath, "backend-out.log");
const backendErrorLogPath = path.join(userDataPath, "backend-err.log");

function appendToLog(logPath, message) {
  const timestamp = new Date().toISOString();
  try {
    fs.appendFileSync(logPath, `[${timestamp}] ${message}\n`);
  } catch (err) {
    console.error(`Failed to write to log file: ${logPath}`, err);
  }
}

// Handle database initialization for production
if (!isDev) {
  const standaloneDir = getProductionStandaloneDir();

  appendToLog(backendLogPath, "Starting Radhika Inventory Management...");
  appendToLog(backendLogPath, `Standalone directory: ${standaloneDir}`);
  appendToLog(backendLogPath, `User Data path: ${userDataPath}`);
  appendToLog(backendLogPath, `Production DB path: ${productionDbPath}`);

  // Seed or repair the working database from the bundled copy when the local file is missing or empty.
  if (standaloneDir) {
    const bundledDbPath = path.join(standaloneDir, "radhika.db");
    const bundledDbCount = getStockProductCount(bundledDbPath);
    const productionDbCount = getStockProductCount(productionDbPath);

    appendToLog(backendLogPath, `Bundled DB path: ${bundledDbPath}`);
    appendToLog(backendLogPath, `Bundled DB exists: ${fs.existsSync(bundledDbPath)}`);
    appendToLog(backendLogPath, `Bundled DB product count: ${bundledDbCount}`);
    appendToLog(backendLogPath, `Production DB product count: ${productionDbCount}`);

    const shouldCopyBundledDb =
      fs.existsSync(bundledDbPath) &&
      bundledDbCount > 0 &&
      bundledDbCount > productionDbCount;

    appendToLog(backendLogPath, `Should copy bundled DB: ${shouldCopyBundledDb} (bundled=${bundledDbCount}, production=${productionDbCount})`);

    if (shouldCopyBundledDb) {
      console.log("Copying bundled database to user data directory...");
      appendToLog(backendLogPath, "Copying bundled database to user data directory...");
      try {
        fs.copyFileSync(bundledDbPath, productionDbPath);
        appendToLog(backendLogPath, "Successfully copied bundled database.");
      } catch (copyErr) {
        console.error("Failed to copy bundled database:", copyErr);
        appendToLog(backendErrorLogPath, `Failed to copy bundled database: ${copyErr.message}`);
      }
    }

  } else {
    appendToLog(backendErrorLogPath, "WARNING: Could not find standalone directory. Bundled DB cannot be seeded.");
  }
}

function findPort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, () => {
      const port = server.address().port;
      server.close(() => {
        resolve(port);
      });
    });
  });
}

function loadEnv(envPath) {
  if (!fs.existsSync(envPath)) return {};
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    const env = {};
    content.split('\n').forEach(line => {
      const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?(\s*)$/);
      if (match) {
        let value = match[2] || '';
        if (value.startsWith('"') && value.endsWith('"')) value = value.slice(1, -1);
        if (value.startsWith("'") && value.endsWith("'")) value = value.slice(1, -1);
        env[match[1]] = value;
      }
    });
    return env;
  } catch (e) {
    console.error("Failed to load .env.local:", e);
    appendToLog(backendErrorLogPath, `Failed to load .env.local: ${e.message}`);
    return {};
  }
}

async function isPortActive(port) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    const onError = () => {
      socket.destroy();
      resolve(false);
    };
    socket.setTimeout(500);
    socket.on('error', onError);
    socket.on('timeout', onError);
    socket.connect(port, '127.0.0.1', () => {
      socket.destroy();
      resolve(true);
    });
  });
}

async function createWindow() {
  let url = "http://localhost:3000";

  if (!isDev) {
    const port = await findPort();
    url = `http://127.0.0.1:${port}`;

    const standaloneDir = getProductionStandaloneDir();
    const serverPath = standaloneDir ? path.join(standaloneDir, "server.js") : null;

    if (!serverPath) {
      const errorMsg = "Could not find server.js in any expected location: " + JSON.stringify([
          path.join(process.resourcesPath, "app.asar.unpacked", ".next", "standalone", "server.js"),
          path.join(__dirname, ".next", "standalone", "server.js"),
      ]);
      console.error(errorMsg);
      appendToLog(backendErrorLogPath, errorMsg);
      app.quit();
      return;
    }

    const envLocalPath = path.join(standaloneDir, ".env.local");
    const extraEnv = loadEnv(envLocalPath);
    
    console.log(`Starting Next.js on port ${port} from ${serverPath}`);
    appendToLog(backendLogPath, `Starting Next.js on port ${port} from ${serverPath}`);
    
    const roamingPath = path.dirname(userDataPath);

    // Using spawn instead of fork can be more reliable in some packaged Electron environments
    nextProcess = require("child_process").spawn(process.execPath, [serverPath], {
      cwd: standaloneDir,
      env: {
        ...process.env,
        ...extraEnv,
        PORT: port.toString(),
        HOSTNAME: '127.0.0.1',
        NODE_ENV: "production",
        ELECTRON_RUN_AS_NODE: "1",
        APPDATA: roamingPath,
        DB_PATH: productionDbPath
      },
      stdio: ['ignore', 'pipe', 'pipe', 'ipc']
    });

    // When using spawn + ELECTRON_RUN_AS_NODE, we still get stdout/stderr
    nextProcess.stdout.on('data', (data) => {
      const message = data.toString().trim();
      console.log(`[Next.js]: ${message}`);
      appendToLog(backendLogPath, `[Next.js]: ${message}`);
    });

    nextProcess.stderr.on('data', (data) => {
      const message = data.toString().trim();
      console.error(`[Next.js Error]: ${message}`);
      appendToLog(backendErrorLogPath, `[Next.js Error]: ${message}`);
    });
    
    // Poll the port until it's active
    console.log("Waiting for server to become active...");
    appendToLog(backendLogPath, "Waiting for server to become active...");
    let serverReady = false;
    for (let i = 0; i < 30; i++) {
      if (await isPortActive(port)) {
        serverReady = true;
        console.log(`Server is ready on port ${port}`);
        appendToLog(backendLogPath, `Server is ready on port ${port}`);
        break;
      }
      await new Promise(resolve => setTimeout(resolve, 1000));
    }

    if (!serverReady) {
      const errorMsg = "Server failed to start within 30 seconds";
      console.error(errorMsg);
      appendToLog(backendErrorLogPath, errorMsg);
    }
  }

  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    title: "Radhika Inventory Management",
    webPreferences: {
      nodeIntegration: false,
      contextIsolation: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });

  mainWindow.loadURL(url);

  mainWindow.webContents.on('did-fail-load', (event, errorCode, errorDescription) => {
    console.error(`Failed to load URL: ${url}, Error: ${errorDescription} (${errorCode})`);
    if (!isDev) {
      mainWindow.loadURL(`data:text/html,<h1>Failed to load server</h1><p>${errorDescription}</p><p>URL: ${url}</p><p>Please check the terminal for logs.</p>`);
    }
  });

  if (isDev) {
    mainWindow.webContents.openDevTools();
  }

  mainWindow.on("closed", () => {
    mainWindow = null;
  });

  // ── Start update check after window is ready ──────────────────────────────
  if (!isDev) {
    setupAutoUpdater(backendLogPath, backendErrorLogPath);
    // Delay the first check by 5 seconds so the app fully loads first
    setTimeout(() => {
      appendToLog(backendLogPath, "Triggering update check...");
      autoUpdater.checkForUpdatesAndNotify().catch((err) => {
        appendToLog(backendErrorLogPath, `checkForUpdatesAndNotify failed: ${err.message}`);
      });
    }, 5000);
  }
}

// ─── IPC: renderer-triggered manual update check ──────────────────────────
ipcMain.handle("check-for-update", async () => {
  if (!autoUpdater) return { available: false, reason: "dev-mode" };
  try {
    const result = await autoUpdater.checkForUpdates();
    return { available: !!result };
  } catch (err) {
    return { available: false, error: err.message };
  }
});

ipcMain.handle("install-update", () => {
  if (autoUpdater) {
    autoUpdater.quitAndInstall(false, true);
  }
});

// ─── App lifecycle ────────────────────────────────────────────────────────────

app.on("ready", createWindow);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("activate", () => {
  if (mainWindow === null) {
    createWindow();
  }
});

app.on("before-quit", () => {
  if (nextProcess) {
    nextProcess.kill();
  }
});

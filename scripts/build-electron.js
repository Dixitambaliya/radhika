const fs = require('fs-extra');
const path = require('path');
const { execSync } = require('child_process');

// Pass --publish to upload to GitHub Releases (used by `npm run release-electron`)
const shouldPublish = process.argv.includes('--publish');

async function findStandaloneBetterSqliteDirs(rootDir) {
  const matches = [];

  async function walk(currentDir) {
    const entries = await fs.readdir(currentDir, { withFileTypes: true });

    for (const entry of entries) {
      if (!entry.isDirectory()) {
        continue;
      }

      const fullPath = path.join(currentDir, entry.name);
      const isBetterSqliteDir =
        entry.name === 'better-sqlite3' || /^better-sqlite3-[a-f0-9]+$/i.test(entry.name);

      if (isBetterSqliteDir) {
        matches.push(fullPath);
        continue;
      }

      await walk(fullPath);
    }
  }

  if (await fs.pathExists(rootDir)) {
    await walk(rootDir);
  }

  return matches;
}

async function syncElectronNativeModules(projectRoot, standaloneDir) {
  const rebuiltBetterSqliteDir = path.join(projectRoot, 'node_modules', 'better-sqlite3');

  if (!(await fs.pathExists(rebuiltBetterSqliteDir))) {
    throw new Error(`Rebuilt better-sqlite3 package not found at ${rebuiltBetterSqliteDir}`);
  }

  const standaloneBetterSqliteDirs = await findStandaloneBetterSqliteDirs(standaloneDir);

  if (standaloneBetterSqliteDirs.length === 0) {
    console.warn('No standalone better-sqlite3 copies found to sync.');
    return;
  }

  for (const targetDir of standaloneBetterSqliteDirs) {
    console.log(`Syncing Electron-compatible better-sqlite3 into ${path.relative(projectRoot, targetDir)}...`);
    await fs.remove(targetDir);
    await fs.ensureDir(path.dirname(targetDir));
    await fs.copy(rebuiltBetterSqliteDir, targetDir);
  }
}

// After electron-builder finishes, the .node file is sometimes still locked
// by the Electron process for a few seconds. Retry up to 5 times with a 3-second
// gap so that `npm run dev` works immediately after a build without a manual rebuild.
async function rebuildBetterSqlite3ForHostNode(projectRoot, retries = 5, delayMs = 3000) {
  console.log("Rebuilding better-sqlite3 for local Node.js...");
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      execSync("npm rebuild better-sqlite3", {
        stdio: 'inherit',
        cwd: projectRoot,
      });
      return; // success
    } catch (error) {
      const isLocked = error.message && (
        error.message.includes('EBUSY') ||
        error.message.includes('EPERM') ||
        error.message.includes('locked')
      );
      if (isLocked && attempt < retries) {
        console.warn(`better-sqlite3 file is locked (attempt ${attempt}/${retries}). Retrying in ${delayMs / 1000}s...`);
        await new Promise(r => setTimeout(r, delayMs));
      } else {
        console.warn(`WARNING: Failed to rebuild better-sqlite3 for Host Node after ${attempt} attempt(s). Run 'npm rebuild' manually if dev mode shows ERR_DLOPEN_FAILED.`);
        return;
      }
    }
  }
}

function rebuildBetterSqlite3ForElectron(projectRoot, electronVersion) {
  const electronRebuildPath = path.join(projectRoot, 'node_modules', '.bin', 'electron-rebuild.cmd');
  console.log("Running electron-rebuild for better-sqlite3...");
  try {
    execSync(`${electronRebuildPath} -v ${electronVersion} -f -o better-sqlite3`, {
      stdio: 'inherit',
      cwd: projectRoot,
    });
  } catch (error) {
    const isLocked = error.message && (
      error.message.includes('EPERM') ||
      error.message.includes('EBUSY') ||
      error.message.includes('operation not permitted') ||
      error.message.includes('resource busy')
    );
    if (isLocked) {
      console.error("\n=================================================================================");
      console.error("❌ BUILD FAILED: better-sqlite3 file is locked!");
      console.error("This happens because the Development Server ('npm run dev') or the Electron app");
      console.error("is currently running and locking the native database binary.");
      console.error("\n👉 TO FIX THIS: Close your active 'npm run dev' terminal or close the running");
      console.error("   application, then run the release command again.");
      console.error("=================================================================================\n");
    } else {
      console.error("ERROR: Failed to rebuild better-sqlite3 for Electron. This is required for the app to run.", error.message);
    }
    throw error;
  }
}

async function build() {
  const projectRoot = path.join(__dirname, '..');
  let electronRebuildCompleted = false;
  const sqlDumpPath = path.join(projectRoot, 'radhika (1).sql');
  const dbFile = path.join(projectRoot, 'radhika.db');
  const electronOutputDir = path.join(projectRoot, 'dist-electron');

  try {
    console.log("Cleaning previous Electron output...");
    await fs.remove(electronOutputDir);

    if (await fs.pathExists(sqlDumpPath)) {
      console.log("Refreshing bundled SQLite DB from SQL dump...");
      execSync(`node "${path.join(projectRoot, 'scripts', 'import-from-sql.js')}" "${sqlDumpPath}" "${dbFile}"`, {
        stdio: 'inherit',
        cwd: projectRoot,
      });
    } else {
      console.log("No SQL dump found. Using existing radhika.db as-is.");
    }

    rebuildBetterSqlite3ForHostNode(projectRoot);

    console.log("Building Next.js...");
    execSync("npm run build", { stdio: 'inherit' });

    console.log("Rebuilding native modules for Electron...");
    const electronVersion = require(path.join(projectRoot, 'node_modules', 'electron', 'package.json')).version;
    console.log(`Electron version: ${electronVersion}`);

    // Rebuild the root package for Electron, then sync every traced standalone copy.
    rebuildBetterSqlite3ForElectron(projectRoot, electronVersion);
    electronRebuildCompleted = true;

    const standaloneDir = path.join(__dirname, '..', '.next', 'standalone');
    await fs.remove(path.join(standaloneDir, 'dist-electron'));
    await syncElectronNativeModules(projectRoot, standaloneDir);

    console.log("Copying standalone files...");

    const publicDir = path.join(__dirname, '..', 'public');
    const staticDir = path.join(__dirname, '..', '.next', 'static');
    
    const standalonePublic = path.join(standaloneDir, 'public');
    const standaloneStatic = path.join(standaloneDir, '.next', 'static');

    if (fs.existsSync(publicDir)) {
      await fs.copy(publicDir, standalonePublic);
    }
    
    if (fs.existsSync(staticDir)) {
      await fs.copy(staticDir, standaloneStatic);
    }

    // Copy the SQLite database so it's bundled inside the app
    if (fs.existsSync(dbFile)) {
      console.log("Bundling radhika.db...");
      await fs.copy(dbFile, path.join(standaloneDir, 'radhika.db'));
    }

    // Copy .env.local if it exists (for non-DB secrets like ImageKit)
    const envLocal = path.join(__dirname, '..', '.env.local');
    if (fs.existsSync(envLocal)) {
      await fs.copy(envLocal, path.join(standaloneDir, '.env.local'));
    }

    console.log("Building Electron app...");
    // Build for Windows, skipping code signing to avoid certain permission issues
    // Use '--publish always' when invoked via `npm run release-electron` to upload to GitHub Releases
    const publishFlag = shouldPublish ? '--publish always' : '--publish never';
    execSync(`npx electron-builder --win ${publishFlag}`, { 
      stdio: 'inherit',
      env: { ...process.env, CSC_SKIP_SIGNING: 'true' }
    });
    
    if (shouldPublish) {
      console.log("Done! Installer uploaded to GitHub Releases.");
    } else {
      console.log("Done! You can find the .exe in the 'dist-electron' folder.");
      console.log("Tip: run `npm run release-electron` to build AND publish to GitHub Releases.");
    }
  } finally {
    if (electronRebuildCompleted) {
      await rebuildBetterSqlite3ForHostNode(projectRoot);
    }
  }
}

build().catch(console.error);

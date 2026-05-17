const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const JSZip = require("jszip");
const Database = require("better-sqlite3");
const mysql = require("mysql2/promise");
const ImageKit = require("imagekit");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DEFAULT_XLSX_PATH = path.join(PROJECT_ROOT, "Watch_Stock_SHARED.xlsx");
const DEFAULT_PROJECT_SQLITE_PATH = path.join(PROJECT_ROOT, "radhika.db");
const DEFAULT_WATCH_PHOTOS_PATH = "C:\\Users\\dixit\\Downloads\\WATCH_PHOTOS";
const DEFAULT_UPLOAD_CACHE_PATH = path.join(__dirname, ".imagekit-upload-cache.json");
const DEFAULT_ELECTRON_SQLITE_PATH = path.join(
  process.env.APPDATA || path.join(process.env.USERPROFILE || PROJECT_ROOT, "AppData", "Roaming"),
  "RadhikaInventory",
  "radhika.db",
);

const PRODUCTS_TABLE = "stock_products";
const MODELS_TABLE = "stock_models";
const COLORS_TABLE = "stock_colors";
const CALIBERS_TABLE = "stock_calibers";
const PRODUCT_IMAGES_TABLE = "stock_product_images";
const INVENTORY_IMAGES_TABLE = "inventory_images";
const ACTIVITY_LOGS_TABLE = "activity_logs";
const OUT_OF_STOCK_QUANTITY_THRESHOLD = 8;
const IMAGEKIT_IMPORT_FOLDER = "/stock-products/excel-import";

function decodeXml(value) {
  return String(value ?? "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, "\"")
    .replace(/&apos;/g, "'");
}

function parseAttributes(tag) {
  const attributes = {};
  const attributePattern = /([A-Za-z_:][\w:.-]*)="([^"]*)"/g;
  let match;

  while ((match = attributePattern.exec(tag))) {
    attributes[match[1]] = match[2];
  }

  return attributes;
}

function getColumnIndex(cellRef) {
  const letters = String(cellRef ?? "").match(/^[A-Z]+/i)?.[0] ?? "";
  let columnNumber = 0;

  for (const letter of letters.toUpperCase()) {
    columnNumber = columnNumber * 26 + letter.charCodeAt(0) - 64;
  }

  return columnNumber - 1;
}

function sanitizeText(value, maxLength = 5000) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

function isYesNo(value) {
  const token = sanitizeText(value, 16).toLowerCase();
  return token === "yes" || token === "no";
}

function parseBoolean(value, fallback = false) {
  const token = sanitizeText(value, 16).toLowerCase();

  if (!token) {
    return fallback;
  }

  return token === "yes" || token === "true" || token === "1" || token === "in stock";
}

function parseQuantity(value) {
  const quantity = sanitizeText(value, 255);
  return /^-?\d+(\.\d+)?$/.test(quantity) ? quantity : "";
}

function deriveInStock(quantity, fallback) {
  if (!quantity) {
    return fallback;
  }

  const parsed = Number.parseFloat(quantity);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return parsed > OUT_OF_STOCK_QUANTITY_THRESHOLD;
}

function normalizeImagePath(value) {
  const imagePath = sanitizeText(value, 2048);
  if (!imagePath || imagePath.toUpperCase() === "OPEN PHOTO") {
    return "";
  }

  return imagePath;
}

function buildImageFileId(imageUrl) {
  return `excel-${crypto.createHash("sha1").update(imageUrl).digest("hex")}`;
}

function toPortablePath(value) {
  return String(value ?? "").replace(/[\\/]+/g, "/");
}

function normalizeLookupKey(value) {
  return toPortablePath(value).toLowerCase();
}

function getExcelWatchPhotoRelativePath(value) {
  const portablePath = toPortablePath(value);
  const marker = "/watch_photos/";
  const markerIndex = portablePath.toLowerCase().indexOf(marker);

  if (markerIndex < 0) {
    return "";
  }

  return portablePath.slice(markerIndex + marker.length);
}

function resolveImagePath(rawImagePath, watchPhotosRoot) {
  const relativeImagePath = getExcelWatchPhotoRelativePath(rawImagePath);
  if (!relativeImagePath) {
    return "";
  }

  return path.join(watchPhotosRoot, ...relativeImagePath.split("/"));
}

function loadUploadCache(cachePath) {
  if (!fs.existsSync(cachePath)) {
    return {};
  }

  try {
    return JSON.parse(fs.readFileSync(cachePath, "utf8"));
  } catch {
    return {};
  }
}

function saveUploadCache(cachePath, cache) {
  fs.writeFileSync(cachePath, `${JSON.stringify(cache, null, 2)}\n`);
}

function parseSharedStrings(xml) {
  const sharedStrings = [];
  const sharedStringPattern = /<si[\s\S]*?<\/si>/g;
  let match;

  while ((match = sharedStringPattern.exec(xml))) {
    const textParts = [...match[0].matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
      .map((part) => decodeXml(part[1]));
    sharedStrings.push(textParts.join(""));
  }

  return sharedStrings;
}

function parseSheetRows(xml, sharedStrings) {
  const rows = [];
  const rowPattern = /<row\b[\s\S]*?<\/row>/g;
  let rowMatch;

  while ((rowMatch = rowPattern.exec(xml))) {
    const values = [];
    const cellPattern = /<c\b([^>]*)>([\s\S]*?)<\/c>|<c\b([^>]*)\/>/g;
    let cellMatch;

    while ((cellMatch = cellPattern.exec(rowMatch[0]))) {
      const attributes = parseAttributes(cellMatch[1] || cellMatch[3] || "");
      const columnIndex = getColumnIndex(attributes.r);
      const cellXml = cellMatch[2] || "";
      let value = "";

      if (attributes.t === "inlineStr") {
        value = [...cellXml.matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)]
          .map((part) => decodeXml(part[1]))
          .join("");
      } else {
        const valueMatch = cellXml.match(/<v>([\s\S]*?)<\/v>/);
        if (valueMatch) {
          value = decodeXml(valueMatch[1]);
          if (attributes.t === "s") {
            value = sharedStrings[Number(value)] ?? value;
          }
        }
      }

      values[columnIndex >= 0 ? columnIndex : values.length] = value;
    }

    rows.push(values.map((value) => value ?? ""));
  }

  return rows;
}

function normalizeWorkbookRow(sheetName, row) {
  const caliber = sanitizeText(row[0], 120);
  const modelNo = sanitizeText(row[1], 120);
  const color = sanitizeText(row[2], 120);

  if (!caliber || !modelNo || !color || /^caliber$/i.test(caliber)) {
    return null;
  }

  let quantity = sanitizeText(row[3], 255);
  let remarks = sanitizeText(row[4], 5000);
  let inStockText = sanitizeText(row[5], 16);
  let imageUrl = normalizeImagePath(row[6]);

  if (!isYesNo(inStockText) && isYesNo(remarks)) {
    inStockText = remarks;
    remarks = "";
  }

  if (!parseQuantity(quantity)) {
    if (isYesNo(quantity) && !inStockText) {
      inStockText = quantity;
    }
    quantity = "";
  }

  const explicitInStock = isYesNo(inStockText) ? parseBoolean(inStockText, false) : false;
  const inStock = deriveInStock(quantity, explicitInStock);

  return {
    modelNo,
    productType: decodeXml(sheetName),
    quantity,
    description: remarks || null,
    color,
    caliber,
    inStock: inStock ? 1 : 0,
    hasDial: 0,
    sortOrder: 0,
    rawImagePath: imageUrl,
    localImagePath: "",
    imageUrl: "",
    imagekitFileId: "",
  };
}

async function readWorkbookRows(xlsxPath, watchPhotosRoot) {
  if (!fs.existsSync(xlsxPath)) {
    throw new Error(`Workbook not found at ${xlsxPath}`);
  }

  const zip = await JSZip.loadAsync(fs.readFileSync(xlsxPath));
  const workbookXml = await zip.file("xl/workbook.xml").async("string");
  const workbookRelsXml = await zip.file("xl/_rels/workbook.xml.rels").async("string");
  const sharedStringsFile = zip.file("xl/sharedStrings.xml");
  const sharedStrings = sharedStringsFile
    ? parseSharedStrings(await sharedStringsFile.async("string"))
    : [];
  const relationTargets = {};

  for (const match of workbookRelsXml.matchAll(/<Relationship\b([^>]*)\/>/g)) {
    const attributes = parseAttributes(match[1]);
    relationTargets[attributes.Id] = `xl/${attributes.Target.replace(/^\//, "")}`;
  }

  const rows = [];
  const seenKeys = new Set();

  for (const match of workbookXml.matchAll(/<sheet\b([^>]*)\/>/g)) {
    const attributes = parseAttributes(match[1]);
    const target = relationTargets[attributes["r:id"]];
    if (!target || !zip.file(target)) {
      continue;
    }

    const sheetXml = await zip.file(target).async("string");
    const sheetRows = parseSheetRows(sheetXml, sharedStrings);

    for (const row of sheetRows.slice(1)) {
      const normalized = normalizeWorkbookRow(attributes.name, row);
      if (!normalized) {
        continue;
      }

      const key = [
        normalized.productType,
        normalized.modelNo,
        normalized.color,
        normalized.caliber,
      ].join("\u0000");

      if (seenKeys.has(key)) {
        continue;
      }

      seenKeys.add(key);
      normalized.sortOrder = rows.length + 1;
      normalized.localImagePath = resolveImagePath(normalized.rawImagePath, watchPhotosRoot);
      rows.push(normalized);
    }
  }

  return rows;
}

function readEnvFile(envPath) {
  if (!fs.existsSync(envPath)) {
    return {};
  }

  const env = {};
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!match) {
      continue;
    }

    env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }

  return env;
}

function readRequiredEnv(env, ...names) {
  for (const name of names) {
    const value = env[name];
    if (value && String(value).trim()) {
      return String(value).trim();
    }
  }

  throw new Error(`Missing required ImageKit env: ${names.join(" or ")}`);
}

function getImagekitClient(env) {
  return new ImageKit({
    publicKey: readRequiredEnv(env, "NEXT_PUBLIC_IMAGEKIT_PUBLIC_KEY", "NEXT_IMAGEKIT_PUBLIC_KEY", "IMAGEKIT_PUBLIC_KEY"),
    privateKey: readRequiredEnv(env, "NEXT_IMAGEKIT_PRIVATE_KEY", "IMAGEKIT_PRIVATE_KEY"),
    urlEndpoint: readRequiredEnv(env, "NEXT_PUBLIC_IMAGEKIT_URL_ENDPOINT", "IMAGEKIT_URL_ENDPOINT"),
  });
}

function buildUploadCacheKey(filePath) {
  const stats = fs.statSync(filePath);
  return `${normalizeLookupKey(filePath)}|${stats.size}|${Math.floor(stats.mtimeMs)}`;
}

function normalizeUploadFilename(row, filePath) {
  const extension = path.extname(filePath) || ".jpg";
  const baseName = [
    row.sortOrder,
    row.productType,
    row.modelNo,
    row.caliber,
    row.color,
  ]
    .join("-")
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "");

  return `${baseName || path.basename(filePath, extension)}${extension.toLowerCase()}`;
}

async function uploadFileToImagekit(imagekit, row, filePath) {
  const result = await imagekit.upload({
    file: fs.readFileSync(filePath),
    fileName: normalizeUploadFilename(row, filePath),
    folder: IMAGEKIT_IMPORT_FOLDER,
    useUniqueFileName: true,
  });

  return {
    imageUrl: sanitizeText(result.url, 2048),
    fileId: sanitizeText(result.fileId, 255),
  };
}

async function uploadWorkbookImages(rows, watchPhotosRoot, cachePath) {
  if (!fs.existsSync(watchPhotosRoot)) {
    throw new Error(`WATCH_PHOTOS folder not found at ${watchPhotosRoot}`);
  }

  const env = { ...readEnvFile(path.join(PROJECT_ROOT, ".env.local")), ...process.env };
  const imagekit = getImagekitClient(env);
  const cache = loadUploadCache(cachePath);
  const uploadByLocalPath = new Map();
  const rowsWithMissingImages = [];

  for (const row of rows) {
    if (!row.localImagePath) {
      continue;
    }

    if (!fs.existsSync(row.localImagePath)) {
      rowsWithMissingImages.push({
        sortOrder: row.sortOrder,
        modelNo: row.modelNo,
        caliber: row.caliber,
        color: row.color,
        localImagePath: row.localImagePath,
      });
      continue;
    }

    const localPathKey = normalizeLookupKey(row.localImagePath);
    if (!uploadByLocalPath.has(localPathKey)) {
      uploadByLocalPath.set(localPathKey, {
        row,
        filePath: row.localImagePath,
      });
    }
  }

  if (rowsWithMissingImages.length) {
    throw new Error(
      `Missing ${rowsWithMissingImages.length} image files. First missing: ${JSON.stringify(rowsWithMissingImages[0])}`,
    );
  }

  const uploads = new Map();
  const uploadItems = [...uploadByLocalPath.entries()];
  let uploaded = 0;
  let reused = 0;

  console.log(`Uploading/reusing ${uploadItems.length} unique image files from ${watchPhotosRoot}`);

  for (const [localPathKey, item] of uploadItems) {
    const cacheKey = buildUploadCacheKey(item.filePath);
    const cached = cache[cacheKey];

    if (cached?.imageUrl && cached?.fileId) {
      uploads.set(localPathKey, cached);
      reused += 1;
      continue;
    }

    const upload = await uploadFileToImagekit(imagekit, item.row, item.filePath);
    if (!upload.imageUrl || !upload.fileId) {
      throw new Error(`ImageKit upload did not return url/fileId for ${item.filePath}`);
    }

    cache[cacheKey] = upload;
    uploads.set(localPathKey, upload);
    uploaded += 1;

    if (uploaded % 25 === 0) {
      console.log(`Uploaded ${uploaded} new images...`);
      saveUploadCache(cachePath, cache);
    }
  }

  for (const row of rows) {
    if (!row.localImagePath) {
      continue;
    }

    const upload = uploads.get(normalizeLookupKey(row.localImagePath));
    if (upload) {
      row.imageUrl = upload.imageUrl;
      row.imagekitFileId = upload.fileId;
    }
  }

  saveUploadCache(cachePath, cache);

  return {
    uniqueFiles: uploadItems.length,
    uploaded,
    reused,
    rowsWithImages: rows.filter((row) => row.imageUrl).length,
  };
}

function quoteSqliteIdentifier(identifier) {
  return `"${identifier.replace(/"/g, "\"\"")}"`;
}

function createSqliteSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ${MODELS_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_no TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ${COLORS_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      color_name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ${CALIBERS_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      caliber_name TEXT NOT NULL UNIQUE,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS ${PRODUCTS_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_no TEXT NOT NULL,
      model_id INTEGER NULL,
      product_type TEXT NOT NULL DEFAULT '',
      quantity TEXT NOT NULL,
      description TEXT NULL,
      color TEXT NOT NULL,
      color_id INTEGER NULL,
      caliber TEXT NOT NULL,
      caliber_id INTEGER NULL,
      in_stock INTEGER NOT NULL DEFAULT 1,
      has_dial INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_${PRODUCTS_TABLE}_model_no ON ${PRODUCTS_TABLE} (model_no);
    CREATE INDEX IF NOT EXISTS idx_${PRODUCTS_TABLE}_model_id ON ${PRODUCTS_TABLE} (model_id);
    CREATE INDEX IF NOT EXISTS idx_${PRODUCTS_TABLE}_color_id ON ${PRODUCTS_TABLE} (color_id);
    CREATE INDEX IF NOT EXISTS idx_${PRODUCTS_TABLE}_caliber_id ON ${PRODUCTS_TABLE} (caliber_id);

    CREATE TABLE IF NOT EXISTS ${PRODUCT_IMAGES_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      image_url TEXT NOT NULL,
      imagekit_file_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_${PRODUCT_IMAGES_TABLE}_product_id ON ${PRODUCT_IMAGES_TABLE} (product_id);

    CREATE TABLE IF NOT EXISTS ${INVENTORY_IMAGES_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      model_no TEXT NOT NULL,
      image_url TEXT NOT NULL,
      storage_type TEXT NOT NULL DEFAULT 'url',
      mime_type TEXT NULL,
      original_file_name TEXT NULL,
      image_blob BLOB NULL,
      checksum_sha256 TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_${INVENTORY_IMAGES_TABLE}_product_id ON ${INVENTORY_IMAGES_TABLE} (product_id);

    CREATE TABLE IF NOT EXISTS ${ACTIVITY_LOGS_TABLE} (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      product_id INTEGER NOT NULL,
      action TEXT NOT NULL,
      field TEXT NULL,
      old_value TEXT NULL,
      new_value TEXT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_${ACTIVITY_LOGS_TABLE}_product_id ON ${ACTIVITY_LOGS_TABLE} (product_id);
  `);
}

function sqliteColumnExists(db, tableName, columnName) {
  return db.prepare(`PRAGMA table_info(${quoteSqliteIdentifier(tableName)})`).all()
    .some((column) => column.name === columnName);
}

function ensureSqliteColumn(db, tableName, columnName, definition) {
  if (!sqliteColumnExists(db, tableName, columnName)) {
    db.prepare(`ALTER TABLE ${tableName} ADD COLUMN ${definition}`).run();
  }
}

function ensureSqliteSchema(db) {
  createSqliteSchema(db);
  ensureSqliteColumn(db, PRODUCTS_TABLE, "model_id", "model_id INTEGER NULL");
  ensureSqliteColumn(db, PRODUCTS_TABLE, "product_type", "product_type TEXT NOT NULL DEFAULT ''");
  ensureSqliteColumn(db, PRODUCTS_TABLE, "color_id", "color_id INTEGER NULL");
  ensureSqliteColumn(db, PRODUCTS_TABLE, "caliber_id", "caliber_id INTEGER NULL");
  ensureSqliteColumn(db, PRODUCTS_TABLE, "has_dial", "has_dial INTEGER NOT NULL DEFAULT 0");
  ensureSqliteColumn(db, PRODUCTS_TABLE, "sort_order", "sort_order INTEGER NULL");
  db.prepare(`CREATE INDEX IF NOT EXISTS idx_${PRODUCTS_TABLE}_sort_order ON ${PRODUCTS_TABLE} (sort_order)`).run();
  ensureSqliteColumn(db, INVENTORY_IMAGES_TABLE, "storage_type", "storage_type TEXT NOT NULL DEFAULT 'url'");
  ensureSqliteColumn(db, INVENTORY_IMAGES_TABLE, "mime_type", "mime_type TEXT NULL");
  ensureSqliteColumn(db, INVENTORY_IMAGES_TABLE, "original_file_name", "original_file_name TEXT NULL");
  ensureSqliteColumn(db, INVENTORY_IMAGES_TABLE, "image_blob", "image_blob BLOB NULL");
  ensureSqliteColumn(db, INVENTORY_IMAGES_TABLE, "checksum_sha256", "checksum_sha256 TEXT NULL");
}

function resetSqliteStockData(db) {
  for (const tableName of [
    PRODUCT_IMAGES_TABLE,
    INVENTORY_IMAGES_TABLE,
    ACTIVITY_LOGS_TABLE,
    PRODUCTS_TABLE,
    MODELS_TABLE,
    COLORS_TABLE,
    CALIBERS_TABLE,
  ]) {
    db.prepare(`DELETE FROM ${tableName}`).run();
  }

  const sequenceTableExists = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'")
    .all()
    .length > 0;

  if (sequenceTableExists) {
    const resetSequence = db.prepare("DELETE FROM sqlite_sequence WHERE name = ?");
    for (const tableName of [
      PRODUCT_IMAGES_TABLE,
      INVENTORY_IMAGES_TABLE,
      ACTIVITY_LOGS_TABLE,
      PRODUCTS_TABLE,
      MODELS_TABLE,
      COLORS_TABLE,
      CALIBERS_TABLE,
    ]) {
      resetSequence.run(tableName);
    }
  }
}

function importRowsToSqlite(sqlitePath, rows) {
  fs.mkdirSync(path.dirname(sqlitePath), { recursive: true });
  const db = new Database(sqlitePath);
  db.pragma("journal_mode = WAL");
  ensureSqliteSchema(db);
  resetSqliteStockData(db);

  const insertModel = db.prepare(`INSERT OR IGNORE INTO ${MODELS_TABLE} (model_no) VALUES (?)`);
  const selectModel = db.prepare(`SELECT id FROM ${MODELS_TABLE} WHERE model_no = ?`);
  const insertColor = db.prepare(`INSERT OR IGNORE INTO ${COLORS_TABLE} (color_name) VALUES (?)`);
  const selectColor = db.prepare(`SELECT id FROM ${COLORS_TABLE} WHERE color_name = ?`);
  const insertCaliber = db.prepare(`INSERT OR IGNORE INTO ${CALIBERS_TABLE} (caliber_name) VALUES (?)`);
  const selectCaliber = db.prepare(`SELECT id FROM ${CALIBERS_TABLE} WHERE caliber_name = ?`);
  const selectProduct = db.prepare(`
    SELECT id FROM ${PRODUCTS_TABLE}
    WHERE model_no = ? AND product_type = ? AND color = ? AND caliber = ?
    LIMIT 1
  `);
  const insertProduct = db.prepare(`
    INSERT INTO ${PRODUCTS_TABLE} (
      model_id, model_no, color_id, color, caliber_id, caliber, product_type,
      quantity, description, in_stock, has_dial, sort_order, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
  `);
  const updateProduct = db.prepare(`
    UPDATE ${PRODUCTS_TABLE}
    SET model_id = ?,
        color_id = ?,
        caliber_id = ?,
        quantity = ?,
        description = ?,
        in_stock = ?,
        has_dial = ?,
        sort_order = ?,
        updated_at = CURRENT_TIMESTAMP
    WHERE id = ?
  `);
  const deleteProductImages = db.prepare(`DELETE FROM ${PRODUCT_IMAGES_TABLE} WHERE product_id = ?`);
  const insertProductImage = db.prepare(`
    INSERT INTO ${PRODUCT_IMAGES_TABLE} (product_id, image_url, imagekit_file_id)
    VALUES (?, ?, ?)
  `);
  const deleteInventoryImages = db.prepare(`DELETE FROM ${INVENTORY_IMAGES_TABLE} WHERE product_id = ?`);
  const insertInventoryImage = db.prepare(`
    INSERT INTO ${INVENTORY_IMAGES_TABLE} (
      product_id, model_no, image_url, storage_type, original_file_name
    ) VALUES (?, ?, ?, 'url', ?)
  `);
  const selectActivityLog = db.prepare(`
    SELECT id FROM ${ACTIVITY_LOGS_TABLE}
    WHERE product_id = ? AND action = 'created'
    LIMIT 1
  `);
  const insertActivityLog = db.prepare(`
    INSERT INTO ${ACTIVITY_LOGS_TABLE} (product_id, action, new_value)
    VALUES (?, 'created', ?)
  `);

  let inserted = 0;
  let updated = 0;
  let imageRows = 0;

  const transaction = db.transaction(() => {
    for (const row of rows) {
      insertModel.run(row.modelNo);
      insertColor.run(row.color);
      insertCaliber.run(row.caliber);

      const modelId = selectModel.get(row.modelNo).id;
      const colorId = selectColor.get(row.color).id;
      const caliberId = selectCaliber.get(row.caliber).id;
      const existingProduct = selectProduct.get(row.modelNo, row.productType, row.color, row.caliber);
      let productId;

      if (existingProduct) {
        productId = existingProduct.id;
        updateProduct.run(
          modelId,
          colorId,
          caliberId,
          row.quantity,
          row.description,
          row.inStock,
          row.hasDial,
          row.sortOrder,
          productId,
        );
        updated += 1;
      } else {
        const result = insertProduct.run(
          modelId,
          row.modelNo,
          colorId,
          row.color,
          caliberId,
          row.caliber,
          row.productType,
          row.quantity,
          row.description,
          row.inStock,
          row.hasDial,
          row.sortOrder,
        );
        productId = Number(result.lastInsertRowid);
        inserted += 1;
      }

      deleteProductImages.run(productId);
      deleteInventoryImages.run(productId);

      if (row.imageUrl) {
        insertProductImage.run(productId, row.imageUrl, row.imagekitFileId || buildImageFileId(row.imageUrl));
        insertInventoryImage.run(productId, row.modelNo, row.imageUrl, path.basename(row.localImagePath || row.imageUrl));
        imageRows += 1;
      }

      if (!selectActivityLog.get(productId)) {
        insertActivityLog.run(productId, row.quantity);
      }
    }
  });

  transaction();

  const counts = getSqliteCounts(db);
  db.close();

  return { target: sqlitePath, inserted, updated, imageRows, counts };
}

function getSqliteCounts(db) {
  const counts = {};
  for (const tableName of [
    MODELS_TABLE,
    COLORS_TABLE,
    CALIBERS_TABLE,
    PRODUCTS_TABLE,
    PRODUCT_IMAGES_TABLE,
    INVENTORY_IMAGES_TABLE,
    ACTIVITY_LOGS_TABLE,
  ]) {
    counts[tableName] = db.prepare(`SELECT COUNT(*) AS count FROM ${tableName}`).get().count;
  }

  return counts;
}

async function ensureMysqlSchema(connection) {
  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${MODELS_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      model_no VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${MODELS_TABLE}_model_no (model_no)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${COLORS_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      color_name VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${COLORS_TABLE}_color_name (color_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${CALIBERS_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      caliber_name VARCHAR(120) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_${CALIBERS_TABLE}_caliber_name (caliber_name)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${PRODUCTS_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      model_no VARCHAR(120) NOT NULL,
      model_id BIGINT UNSIGNED NULL,
      product_type VARCHAR(120) NOT NULL DEFAULT '',
      quantity VARCHAR(255) NOT NULL,
      description TEXT NULL,
      color VARCHAR(120) NOT NULL,
      color_id BIGINT UNSIGNED NULL,
      caliber VARCHAR(120) NOT NULL,
      caliber_id BIGINT UNSIGNED NULL,
      in_stock TINYINT(1) NOT NULL DEFAULT 1,
      has_dial TINYINT(1) NOT NULL DEFAULT 0,
      sort_order BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${PRODUCTS_TABLE}_model_no (model_no),
      KEY idx_${PRODUCTS_TABLE}_model_id (model_id),
      KEY idx_${PRODUCTS_TABLE}_color_id (color_id),
      KEY idx_${PRODUCTS_TABLE}_caliber_id (caliber_id),
      KEY idx_${PRODUCTS_TABLE}_sort_order (sort_order)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${PRODUCT_IMAGES_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id BIGINT UNSIGNED NOT NULL,
      image_url TEXT NOT NULL,
      imagekit_file_id VARCHAR(255) NOT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${PRODUCT_IMAGES_TABLE}_product_id (product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${INVENTORY_IMAGES_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id BIGINT NOT NULL,
      model_no VARCHAR(120) NOT NULL,
      image_url TEXT NOT NULL,
      storage_type VARCHAR(16) NOT NULL DEFAULT 'url',
      mime_type VARCHAR(64) NULL,
      original_file_name VARCHAR(255) NULL,
      image_blob LONGBLOB NULL,
      checksum_sha256 CHAR(64) NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${INVENTORY_IMAGES_TABLE}_product_id (product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  await connection.query(`
    CREATE TABLE IF NOT EXISTS ${ACTIVITY_LOGS_TABLE} (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      product_id INT UNSIGNED NOT NULL,
      action VARCHAR(50) NOT NULL,
      field VARCHAR(50) NULL,
      old_value TEXT NULL,
      new_value TEXT NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      KEY idx_${ACTIVITY_LOGS_TABLE}_product_id (product_id),
      KEY idx_${ACTIVITY_LOGS_TABLE}_created_at (created_at)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);

  const [sortOrderColumns] = await connection.query(
    `
      SELECT COUNT(*) AS count
      FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE()
        AND TABLE_NAME = ?
        AND COLUMN_NAME = 'sort_order'
    `,
    [PRODUCTS_TABLE],
  );
  if (Number(sortOrderColumns[0]?.count ?? 0) === 0) {
    await connection.query(`ALTER TABLE ${PRODUCTS_TABLE} ADD COLUMN sort_order BIGINT UNSIGNED NULL AFTER has_dial`);
  }

  const [sortOrderIndexes] = await connection.query(
    `SHOW INDEX FROM ${PRODUCTS_TABLE} WHERE Column_name = 'sort_order'`,
  );
  if (!sortOrderIndexes.length) {
    await connection.query(`ALTER TABLE ${PRODUCTS_TABLE} ADD INDEX idx_${PRODUCTS_TABLE}_sort_order (sort_order)`);
  }
}

async function resetMysqlStockData(connection) {
  await connection.query("SET FOREIGN_KEY_CHECKS = 0");

  try {
    for (const tableName of [
      PRODUCT_IMAGES_TABLE,
      INVENTORY_IMAGES_TABLE,
      ACTIVITY_LOGS_TABLE,
      PRODUCTS_TABLE,
      MODELS_TABLE,
      COLORS_TABLE,
      CALIBERS_TABLE,
    ]) {
      await connection.query(`DELETE FROM ${tableName}`);
      await connection.query(`ALTER TABLE ${tableName} AUTO_INCREMENT = 1`);
    }
  } finally {
    await connection.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

async function importRowsToMysql(rows) {
  const env = { ...readEnvFile(path.join(PROJECT_ROOT, ".env.local")), ...process.env };
  const connection = await mysql.createConnection({
    host: env.DB_HOST || "localhost",
    user: env.DB_USER || "root",
    password: env.DB_PASSWORD || "",
    database: env.DB_NAME || "radhika",
    multipleStatements: false,
  });

  await ensureMysqlSchema(connection);
  await resetMysqlStockData(connection);

  let inserted = 0;
  let updated = 0;
  let imageRows = 0;

  await connection.beginTransaction();

  try {
    for (const row of rows) {
      await connection.query(`INSERT IGNORE INTO ${MODELS_TABLE} (model_no) VALUES (?)`, [row.modelNo]);
      await connection.query(`INSERT IGNORE INTO ${COLORS_TABLE} (color_name) VALUES (?)`, [row.color]);
      await connection.query(`INSERT IGNORE INTO ${CALIBERS_TABLE} (caliber_name) VALUES (?)`, [row.caliber]);

      const [[model]] = await connection.query(`SELECT id FROM ${MODELS_TABLE} WHERE model_no = ?`, [row.modelNo]);
      const [[color]] = await connection.query(`SELECT id FROM ${COLORS_TABLE} WHERE color_name = ?`, [row.color]);
      const [[caliber]] = await connection.query(`SELECT id FROM ${CALIBERS_TABLE} WHERE caliber_name = ?`, [row.caliber]);
      const [products] = await connection.query(
        `
          SELECT id FROM ${PRODUCTS_TABLE}
          WHERE model_no = ? AND product_type = ? AND color = ? AND caliber = ?
          LIMIT 1
        `,
        [row.modelNo, row.productType, row.color, row.caliber],
      );

      let productId;
      if (products.length) {
        productId = products[0].id;
        await connection.query(
          `
            UPDATE ${PRODUCTS_TABLE}
            SET model_id = ?,
                color_id = ?,
                caliber_id = ?,
                quantity = ?,
                description = ?,
                in_stock = ?,
                has_dial = ?,
                sort_order = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `,
          [
            model.id,
            color.id,
            caliber.id,
            row.quantity,
            row.description,
            row.inStock,
            row.hasDial,
            row.sortOrder,
            productId,
          ],
        );
        updated += 1;
      } else {
        const [result] = await connection.query(
          `
            INSERT INTO ${PRODUCTS_TABLE} (
              model_id, model_no, color_id, color, caliber_id, caliber, product_type,
              quantity, description, in_stock, has_dial, sort_order, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
          `,
          [
            model.id,
            row.modelNo,
            color.id,
            row.color,
            caliber.id,
            row.caliber,
            row.productType,
            row.quantity,
            row.description,
            row.inStock,
            row.hasDial,
            row.sortOrder,
          ],
        );
        productId = result.insertId;
        inserted += 1;
      }

      await connection.query(`DELETE FROM ${PRODUCT_IMAGES_TABLE} WHERE product_id = ?`, [productId]);
      await connection.query(`DELETE FROM ${INVENTORY_IMAGES_TABLE} WHERE product_id = ?`, [productId]);

      if (row.imageUrl) {
        await connection.query(
          `INSERT INTO ${PRODUCT_IMAGES_TABLE} (product_id, image_url, imagekit_file_id) VALUES (?, ?, ?)`,
          [productId, row.imageUrl, row.imagekitFileId || buildImageFileId(row.imageUrl)],
        );
        await connection.query(
          `
            INSERT INTO ${INVENTORY_IMAGES_TABLE} (
              product_id, model_no, image_url, storage_type, original_file_name
            ) VALUES (?, ?, ?, 'url', ?)
          `,
          [productId, row.modelNo, row.imageUrl, path.basename(row.localImagePath || row.imageUrl)],
        );
        imageRows += 1;
      }

      const [activityRows] = await connection.query(
        `SELECT id FROM ${ACTIVITY_LOGS_TABLE} WHERE product_id = ? AND action = 'created' LIMIT 1`,
        [productId],
      );

      if (!activityRows.length) {
        await connection.query(
          `INSERT INTO ${ACTIVITY_LOGS_TABLE} (product_id, action, new_value) VALUES (?, 'created', ?)`,
          [productId, row.quantity],
        );
      }
    }

    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  }

  const counts = {};
  for (const tableName of [
    MODELS_TABLE,
    COLORS_TABLE,
    CALIBERS_TABLE,
    PRODUCTS_TABLE,
    PRODUCT_IMAGES_TABLE,
    INVENTORY_IMAGES_TABLE,
    ACTIVITY_LOGS_TABLE,
  ]) {
    const [[row]] = await connection.query(`SELECT COUNT(*) AS count FROM ${tableName}`);
    counts[tableName] = row.count;
  }

  await connection.end();

  return {
    target: `${env.DB_HOST || "localhost"}/${env.DB_NAME || "radhika"}`,
    inserted,
    updated,
    imageRows,
    counts,
  };
}

async function main() {
  const xlsxPath = path.resolve(process.argv[2] || DEFAULT_XLSX_PATH);
  const photosArgIndex = process.argv.indexOf("--photos");
  const watchPhotosRoot = path.resolve(
    photosArgIndex >= 0 && process.argv[photosArgIndex + 1]
      ? process.argv[photosArgIndex + 1]
      : DEFAULT_WATCH_PHOTOS_PATH,
  );
  const cacheArgIndex = process.argv.indexOf("--cache");
  const cachePath = path.resolve(
    cacheArgIndex >= 0 && process.argv[cacheArgIndex + 1]
      ? process.argv[cacheArgIndex + 1]
      : DEFAULT_UPLOAD_CACHE_PATH,
  );
  const rows = await readWorkbookRows(xlsxPath, watchPhotosRoot);

  if (!rows.length) {
    throw new Error("No watch stock rows were found in the workbook.");
  }

  console.log(`Parsed ${rows.length} watch stock rows from ${xlsxPath}`);
  const uploadSummary = await uploadWorkbookImages(rows, watchPhotosRoot, cachePath);
  console.log(`ImageKit upload summary: ${JSON.stringify(uploadSummary)}`);

  const results = [];
  results.push(await importRowsToMysql(rows));
  results.push(importRowsToSqlite(DEFAULT_ELECTRON_SQLITE_PATH, rows));

  if (process.argv.includes("--project-sqlite")) {
    results.push(importRowsToSqlite(DEFAULT_PROJECT_SQLITE_PATH, rows));
  }

  console.log(JSON.stringify(results, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});

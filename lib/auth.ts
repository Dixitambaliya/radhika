const TOKEN_TTL_SECONDS = 60 * 60 * 24;

type JwtPayload = {
  sub: string;
  username: string;
  iat: number;
  exp: number;
};

type VerifyResult =
  | { ok: true; payload: JwtPayload }
  | { ok: false; reason: "missing" | "malformed" | "invalid-signature" | "expired" | "invalid-payload" };

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getSubtleCrypto(): SubtleCrypto {
  if (!globalThis.crypto?.subtle) {
    throw new Error("Web Crypto API is not available.");
  }

  return globalThis.crypto.subtle;
}

function normalizeBase64Url(value: string): string {
  return value.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function encodeBase64UrlBytes(bytes: Uint8Array): string {
  if (typeof btoa === "function") {
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return normalizeBase64Url(btoa(binary));
  }

  return normalizeBase64Url(Buffer.from(bytes).toString("base64"));
}

function encodeBase64UrlText(value: string): string {
  return encodeBase64UrlBytes(textEncoder.encode(value));
}

function decodeBase64UrlText(value: string): string {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  const padded = normalized + "=".repeat(paddingLength);

  if (typeof atob === "function") {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    return textDecoder.decode(bytes);
  }

  return Buffer.from(padded, "base64").toString("utf8");
}

function safeEqual(left: string, right: string): boolean {
  if (left.length !== right.length) {
    return false;
  }

  let mismatch = 0;
  for (let index = 0; index < left.length; index += 1) {
    mismatch |= left.charCodeAt(index) ^ right.charCodeAt(index);
  }

  return mismatch === 0;
}

async function signHmacSha256(input: string, secret: string): Promise<string> {
  const subtle = getSubtleCrypto();
  const key = await subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const signature = await subtle.sign("HMAC", key, textEncoder.encode(input));
  return encodeBase64UrlBytes(new Uint8Array(signature));
}

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim() ?? "";
  if (!secret) {
    throw new Error("JWT_SECRET is not configured.");
  }
  return secret;
}

export function getAuthTokenTtlSeconds(): number {
  return TOKEN_TTL_SECONDS;
}

export function getConfiguredAdminCredentials():
  | { ok: true; username: string; password: string }
  | { ok: false } {
  const username = process.env.ADMIN_USERNAME?.trim() ?? "";
  const password = process.env.ADMIN_PASSWORD ?? "";

  if (!username || !password) {
    return { ok: false };
  }

  return { ok: true, username, password };
}

export function getBearerTokenFromAuthorizationHeader(
  authorizationHeader: string | null,
): string | undefined {
  if (!authorizationHeader) {
    return undefined;
  }

  const [scheme, token, ...rest] = authorizationHeader.trim().split(/\s+/);
  if (scheme?.toLowerCase() !== "bearer" || !token || rest.length > 0) {
    return undefined;
  }

  return token;
}

export function isValidLogin(username: string, password: string): boolean {
  const configured = getConfiguredAdminCredentials();
  if (!configured.ok) {
    return false;
  }

  return safeEqual(configured.username, username.trim()) && safeEqual(configured.password, password);
}

export async function issueAuthToken(username: string): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = {
    sub: "admin",
    username,
    iat: now,
    exp: now + TOKEN_TTL_SECONDS,
  };

  const headerSegment = encodeBase64UrlText(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payloadSegment = encodeBase64UrlText(JSON.stringify(payload));
  const signatureSegment = await signHmacSha256(
    `${headerSegment}.${payloadSegment}`,
    getJwtSecret(),
  );

  return `${headerSegment}.${payloadSegment}.${signatureSegment}`;
}
export async function verifyAuthToken(token: string | undefined | null): Promise<VerifyResult> {
  if (!token) {
    return { ok: false, reason: "missing" };
  }

  const segments = token.split(".");
  if (segments.length !== 3 || segments.some((segment) => segment.length === 0)) {
    return { ok: false, reason: "malformed" };
  }

  const [headerSegment, payloadSegment, signatureSegment] = segments;
  const expectedSignature = await signHmacSha256(
    `${headerSegment}.${payloadSegment}`,
    getJwtSecret(),
  );
  if (!safeEqual(signatureSegment, expectedSignature)) {
    return { ok: false, reason: "invalid-signature" };
  }

  try {
    const payloadRaw = decodeBase64UrlText(payloadSegment);
    const payload = JSON.parse(payloadRaw) as Partial<JwtPayload>;
    const now = Math.floor(Date.now() / 1000);

    if (
      typeof payload.sub !== "string" ||
      typeof payload.username !== "string" ||
      typeof payload.iat !== "number" ||
      typeof payload.exp !== "number"
    ) {
      return { ok: false, reason: "invalid-payload" };
    }

    if (!Number.isFinite(payload.exp) || payload.exp <= now) {
      return { ok: false, reason: "expired" };
    }

    return { ok: true, payload: payload as JwtPayload };
  } catch {
    return { ok: false, reason: "invalid-payload" };
  }
}

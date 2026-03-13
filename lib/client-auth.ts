const AUTH_STORAGE_KEY = "radhika.auth.jwt";
const AUTH_STATE_CHANGE_EVENT = "radhika:auth-state-change";

type JwtPayload = {
  username?: unknown;
  exp?: unknown;
};

function canUseBrowserStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

function decodeJwtPayload(token: string): JwtPayload | null {
  const segments = token.split(".");
  if (segments.length !== 3) {
    return null;
  }

  try {
    const normalized = segments[1].replace(/-/g, "+").replace(/_/g, "/");
    const padding = "=".repeat((4 - (normalized.length % 4)) % 4);
    const decoded = atob(`${normalized}${padding}`);
    return JSON.parse(decoded) as JwtPayload;
  } catch {
    return null;
  }
}

export function getStoredAuthSession(token: string): { username: string; expiresAt: number | null } | null {
  const payload = decodeJwtPayload(token);
  if (!payload || typeof payload.username !== "string") {
    return null;
  }

  const expiresAt =
    typeof payload.exp === "number" && Number.isFinite(payload.exp)
      ? payload.exp * 1000
      : null;

  return {
    username: payload.username,
    expiresAt,
  };
}

function notifyAuthStateChanged(): void {
  if (typeof window === "undefined") {
    return;
  }

  window.dispatchEvent(new Event(AUTH_STATE_CHANGE_EVENT));
}

export function isSafeNextPath(path: string | null | undefined): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//");
}

export function buildLoginHref(nextPath?: string | null): string {
  if (!isSafeNextPath(nextPath) || nextPath === "/login") {
    return "/login";
  }

  const params = new URLSearchParams({ next: nextPath });
  return `/login?${params.toString()}`;
}

export function getStoredAuthToken(): string | null {
  if (!canUseBrowserStorage()) {
    return null;
  }

  return window.localStorage.getItem(AUTH_STORAGE_KEY);
}

export function setStoredAuthToken(token: string): void {
  if (!canUseBrowserStorage()) {
    return;
  }

  window.localStorage.setItem(AUTH_STORAGE_KEY, token);
  notifyAuthStateChanged();
}

export function clearStoredAuthToken(): void {
  if (!canUseBrowserStorage()) {
    return;
  }

  window.localStorage.removeItem(AUTH_STORAGE_KEY);
  notifyAuthStateChanged();
}

export function getTokenExpiryTime(token: string): number | null {
  return getStoredAuthSession(token)?.expiresAt ?? null;
}

export function isStoredAuthTokenExpired(token: string): boolean {
  const expiry = getTokenExpiryTime(token);
  return expiry !== null && expiry <= Date.now();
}

export function subscribeToAuthStateChanges(callback: () => void): () => void {
  if (typeof window === "undefined") {
    return () => undefined;
  }

  const handleStorage = (event: StorageEvent) => {
    if (event.key === AUTH_STORAGE_KEY) {
      callback();
    }
  };

  window.addEventListener("storage", handleStorage);
  window.addEventListener(AUTH_STATE_CHANGE_EVENT, callback);

  return () => {
    window.removeEventListener("storage", handleStorage);
    window.removeEventListener(AUTH_STATE_CHANGE_EVENT, callback);
  };
}

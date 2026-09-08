export {
  getAuthTokenTtlSeconds,
  getBearerTokenFromAuthorizationHeader,
  issueAuthToken,
  verifyAuthToken,
} from "./jwt";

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

export async function isAuthConfigured(): Promise<boolean> {
  const staticEnv = getConfiguredAdminCredentials();
  if (staticEnv.ok) return true;

  try {
    const { ensureAdminsTableExist } = await import("@/db/queries/admins");
    await ensureAdminsTableExist();
    return true;
  } catch {
    return false;
  }
}

export async function isValidLogin(username: string, password: string): Promise<boolean> {
  const cleanUser = username.trim();
  if (!cleanUser || !password) return false;

  try {
    const { findAdminByUsername, verifyPassword } = await import("@/db/queries/admins");
    const admin = await findAdminByUsername(cleanUser);
    if (admin) {
      if (verifyPassword(password, admin.password_hash)) {
        return true;
      }
    }
  } catch (err) {
    console.warn("Database admin check failed, falling back to static env credentials:", err);
  }

  const configured = getConfiguredAdminCredentials();
  if (!configured.ok) {
    return false;
  }

  return safeEqual(configured.username, cleanUser) && safeEqual(configured.password, password);
}

"use client";

import {
  createContext,
  useContext,
  useEffect,
  useEffectEvent,
  useState,
  type ReactNode,
} from "react";
import { Spinner } from "@heroui/react";
import { usePathname, useRouter } from "next/navigation";
import { login as loginRequest, logout as logoutRequest } from "@/lib/api";
import {
  buildLoginHref,
  clearStoredAuthToken,
  getStoredAuthSession,
  getStoredAuthToken,
  isSafeNextPath,
  isStoredAuthTokenExpired,
  setStoredAuthToken,
  subscribeToAuthStateChanges,
} from "@/lib/client-auth";

type AuthStatus = "checking" | "authenticated" | "unauthenticated";

type AuthContextValue = {
  status: AuthStatus;
  isAuthenticated: boolean;
  username: string | null;
  login: (username: string, password: string, nextPath?: string) => Promise<void>;
  logout: () => Promise<void>;
};

const PUBLIC_PATHS = new Set<string>(["/login"]);

const AuthContext = createContext<AuthContextValue | null>(null);

function resolveNextPath(nextPath: string | null | undefined): string {
  if (isSafeNextPath(nextPath) && nextPath !== "/login") {
    return nextPath;
  }

  return "/dashboard";
}

export default function AuthProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isPublicPath = PUBLIC_PATHS.has(pathname);
  const [status, setStatus] = useState<AuthStatus>("checking");
  const [username, setUsername] = useState<string | null>(null);

  const redirectToLogin = useEffectEvent((nextPath: string) => {
    router.replace(buildLoginHref(nextPath));
  });

  function replaceLocation(nextPath: string) {
    if (typeof window !== "undefined") {
      window.location.replace(nextPath);
      return;
    }

    router.replace(nextPath);
  }

  const syncSession = useEffectEvent(() => {
    const token = getStoredAuthToken();

    if (!token || isStoredAuthTokenExpired(token)) {
      clearStoredAuthToken();
      setUsername(null);
      setStatus("unauthenticated");
      if (!isPublicPath) {
        redirectToLogin(pathname);
      }
      return;
    }

    const session = getStoredAuthSession(token);
    if (!session) {
      clearStoredAuthToken();
      setUsername(null);
      setStatus("unauthenticated");
      if (!isPublicPath) {
        redirectToLogin(pathname);
      }
      return;
    }

    setUsername(session.username);
    setStatus("authenticated");

    if (pathname === "/login") {
      const nextParam =
        typeof window === "undefined"
          ? null
          : new URLSearchParams(window.location.search).get("next");
      replaceLocation(resolveNextPath(nextParam));
    }
  });

  useEffect(() => {
    void syncSession();
  }, [isPublicPath, pathname]);

  useEffect(
    () =>
      subscribeToAuthStateChanges(() => {
        void syncSession();
      }),
    [],
  );

  async function login(nextUsername: string, password: string, nextPath?: string) {
    const response = await loginRequest(nextUsername, password);
    setStoredAuthToken(response.token);
    setUsername(response.user.username);
    setStatus("authenticated");
    replaceLocation(resolveNextPath(nextPath));
  }

  async function logout() {
    try {
      await logoutRequest();
    } finally {
      clearStoredAuthToken();
      setUsername(null);
      setStatus("unauthenticated");
      router.replace("/login");
    }
  }

  const value: AuthContextValue = {
    status,
    isAuthenticated: status === "authenticated",
    username,
    login,
    logout,
  };

  const shouldShowLoader =
    status === "checking" ||
    (!isPublicPath && status !== "authenticated");

  return (
    <AuthContext.Provider value={value}>
      {shouldShowLoader ? (
        <div className="flex min-h-screen items-center justify-center">
          <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
            <Spinner size="sm" />
            <span className="text-sm font-medium text-slate-700">Checking session...</span>
          </div>
        </div>
      ) : (
        children
      )}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);

  if (!context) {
    throw new Error("useAuth must be used within AuthProvider.");
  }

  return context;
}

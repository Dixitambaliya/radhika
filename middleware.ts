import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getAuthCookieName, verifyAuthToken } from "@/lib/auth";

const PUBLIC_API_PATHS = new Set<string>(["/api/auth/login"]);

function clearAuthCookie(response: NextResponse): void {
  response.cookies.set(getAuthCookieName(), "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/") && PUBLIC_API_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const token = request.cookies.get(getAuthCookieName())?.value;
  const verification = await verifyAuthToken(token);

  if (verification.ok) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    const response = NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    clearAuthCookie(response);
    return response;
  }

  const redirectUrl = new URL("/login", request.url);
  redirectUrl.searchParams.set("next", pathname);
  const response = NextResponse.redirect(redirectUrl);
  clearAuthCookie(response);
  return response;
}

export const config = {
  matcher: [
    "/api/:path*",
    "/dashboard/:path*",
    "/inventory/:path*",
    "/lookup-manager/:path*",
    "/notes/:path*",
  ],
};


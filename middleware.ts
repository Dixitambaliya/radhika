import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { getBearerTokenFromAuthorizationHeader, verifyAuthToken } from "@/lib/auth";

const PUBLIC_API_PATHS = new Set<string>(["/api/auth/login"]);

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (PUBLIC_API_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  const token = getBearerTokenFromAuthorizationHeader(request.headers.get("authorization"));
  const verification = await verifyAuthToken(token);

  if (verification.ok) {
    return NextResponse.next();
  }

  return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
}

export const config = {
  matcher: ["/api/:path*"],
};

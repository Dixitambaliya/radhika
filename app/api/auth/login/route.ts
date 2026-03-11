import { NextResponse } from "next/server";
import {
  getAuthCookieMaxAgeSeconds,
  getAuthCookieName,
  getConfiguredAdminCredentials,
  isValidLogin,
  issueAuthToken,
  shouldUseSecureCookies,
} from "@/lib/auth";

type LoginBody = {
  username?: unknown;
  password?: unknown;
};

function sanitizeInput(value: unknown): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim();
}

export async function POST(request: Request) {
  try {
    const configured = getConfiguredAdminCredentials();
    if (!configured.ok) {
      return NextResponse.json(
        { error: "Authentication is not configured." },
        { status: 500 },
      );
    }

    const body = (await request.json()) as LoginBody;
    const username = sanitizeInput(body.username);
    const password = String(body.password ?? "");

    if (!username || !password) {
      return NextResponse.json({ error: "Username and password are required." }, { status: 400 });
    }

    if (username.length > 64 || password.length > 256) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 400 });
    }

    if (!isValidLogin(username, password)) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    const token = await issueAuthToken(username);

    const response = NextResponse.json({ success: true });
    response.cookies.set(getAuthCookieName(), token, {
      httpOnly: true,
      secure: shouldUseSecureCookies(),
      sameSite: "lax",
      path: "/",
      maxAge: getAuthCookieMaxAgeSeconds(),
    });

    return response;
  } catch (error) {
    console.error("Login failed", error);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}


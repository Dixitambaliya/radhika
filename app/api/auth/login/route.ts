import { NextResponse } from "next/server";
import {
  getAuthTokenTtlSeconds,
  isAuthConfigured,
  isValidLogin,
  issueAuthToken,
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
    const configured = await isAuthConfigured();
    if (!configured) {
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

    const valid = await isValidLogin(username, password);
    if (!valid) {
      return NextResponse.json({ error: "Invalid username or password." }, { status: 401 });
    }

    const token = await issueAuthToken(username);

    return NextResponse.json({
      success: true,
      token,
      expiresIn: getAuthTokenTtlSeconds(),
      user: {
        username,
      },
    });
  } catch (error) {
    console.error("Login failed", error);
    return NextResponse.json({ error: "Login failed." }, { status: 500 });
  }
}

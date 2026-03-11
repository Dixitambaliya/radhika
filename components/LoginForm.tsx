"use client";

import { FormEvent, useState } from "react";
import { Button, Card, CardBody, CardHeader, Input } from "@heroui/react";
import { useRouter } from "next/navigation";
import { login } from "@/lib/api";

interface LoginFormProps {
  nextPath: string;
}

export default function LoginForm({ nextPath }: LoginFormProps) {
  const router = useRouter();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const cleanedUsername = username.trim();
    if (!cleanedUsername || !password) {
      setError("Username and password are required.");
      return;
    }

    setLoading(true);
    try {
      await login(cleanedUsername, password);
      router.replace(nextPath || "/dashboard");
      router.refresh();
    } catch (loginError) {
      setError(loginError instanceof Error ? loginError.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="mx-auto max-w-md py-8">
      <Card className="border border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-slate-900">Admin Login</h1>
            <p className="text-sm text-slate-600">Sign in to access the protected admin panel.</p>
          </div>
        </CardHeader>
        <CardBody>
          <form className="space-y-4" onSubmit={handleSubmit}>
            <Input
              type="text"
              label="Username"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              isDisabled={loading}
            />

            <Input
              type="password"
              label="Password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              isDisabled={loading}
            />

            {error && (
              <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                {error}
              </p>
            )}

            <Button type="submit" color="primary" isLoading={loading} fullWidth>
              Login
            </Button>
          </form>
        </CardBody>
      </Card>
    </div>
  );
}


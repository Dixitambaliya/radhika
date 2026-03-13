"use client";

import { Avatar, Button, Card, CardBody } from "@heroui/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/components/AuthProvider";
import { surfaceCardClassName } from "@/lib/ui-classes";

const navLinks = [
  { href: "/dashboard", label: "Dashboard" },
  { href: "/products/new", label: "Add Product" },
  { href: "/inventory", label: "Inventory" },
  { href: "/notes", label: "Notes" },
];

export default function AppNavbar() {
  const pathname = usePathname();
  const { isAuthenticated, logout, status, username } = useAuth();

  if (pathname === "/login" || status !== "authenticated" || !isAuthenticated) {
    return null;
  }

  const initials = username
    ?.split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((segment) => segment[0]?.toUpperCase() ?? "")
    .join("") || "AD";

  return (
    <>
      <Card
        className={`${surfaceCardClassName} border border-sky-600/30 bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 text-slate-100 lg:hidden`}
      >
        <CardBody className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300/80">
                Projectus
              </p>
              <p className="text-sm font-semibold text-white">{username ?? "Radhika Stock"}</p>
            </div>
            <Button
              size="sm"
              variant="flat"
              className="border border-white/20 bg-sky-500/20 text-sky-100"
              onClick={() => {
                void logout();
              }}
            >
              Logout
            </Button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              return (
                <Button
                  key={item.href}
                  as={Link}
                  href={item.href}
                  size="sm"
                  variant={active ? "solid" : "flat"}
                  className={
                    active
                      ? "bg-gradient-to-r from-cyan-300 to-sky-200 text-slate-950"
                      : "border border-slate-300 bg-white/90 text-slate-900 hover:bg-slate-100"
                  }
                >
                  {item.label}
                </Button>
              );
            })}
          </div>
        </CardBody>
      </Card>

      <aside className="hidden w-full space-y-4 lg:sticky lg:top-6 lg:flex lg:h-[calc(100vh-3rem)] lg:w-[300px] lg:flex-shrink-0">
        <Card
          className={`${surfaceCardClassName} border border-sky-700/25 bg-gradient-to-b from-slate-950 via-slate-900 to-cyan-950 text-slate-100 lg:h-full`}
        >
          <CardBody className="gap-4 p-4 lg:p-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300/80">
                Projectus
              </p>
              <div className="flex items-center gap-3 rounded-xl border border-sky-400/25 bg-white/5 p-3">
                <Avatar
                  size="sm"
                  name={initials}
                  className="bg-gradient-to-br from-amber-300 to-rose-300 text-black"
                />
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-white">{username ?? "Administrator"}</p>
                  <p className="text-xs text-slate-400">Authenticated session</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-sky-400/25 bg-white/5 p-3">
              <div>
                <p className="text-2xl font-semibold text-white">372</p>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Completed</p>
              </div>
              <div>
                <Button
                  size="sm"
                  variant="flat"
                  className="mt-1 border border-white/15 bg-white/10 text-white hover:bg-white/15"
                  onClick={() => {
                    void logout();
                  }}
                >
                  Logout
                </Button>
                <p className="mt-2 text-[11px] uppercase tracking-wide text-slate-400">Session</p>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-200/55">
                Menu
              </p>
              {navLinks.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link key={item.href} href={item.href}>
                    <div
                      className={`rounded-xl border px-3 py-2 text-sm transition ${
                        active
                          ? "border-cyan-200/70 bg-gradient-to-r from-cyan-300 to-sky-200 text-slate-950 shadow"
                          : "border-slate-300 bg-white/90 text-slate-900 hover:border-sky-300/35 hover:bg-slate-100 hover:text-slate-950"
                      }`}
                    >
                      {item.label}
                    </div>
                  </Link>
                );
              })}
            </div>
          </CardBody>
        </Card>
      </aside>
    </>
  );
}

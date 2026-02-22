"use client";

import { Avatar, Button, Card, CardBody, Chip, Divider } from "@heroui/react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/products/new", label: "Add Product" },
  { href: "/inventory", label: "Inventory" },
];

export default function AppNavbar() {
  const pathname = usePathname();

  return (
    <>
      <Card className="surface-card border border-sky-600/30 bg-gradient-to-br from-slate-950 via-slate-900 to-cyan-950 text-slate-100 lg:hidden">
        <CardBody className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300/80">
                Projectus
              </p>
              <p className="text-sm font-semibold text-white">Radhika Stock</p>
            </div>
            <Chip
              size="sm"
              variant="flat"
              classNames={{ base: "border border-white/20 bg-sky-500/20 text-sky-100" }}
            >
              372 Tasks
            </Chip>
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
        <Card className="surface-card border border-sky-700/25 bg-gradient-to-b from-slate-950 via-slate-900 to-cyan-950 text-slate-100 lg:h-full">
          <CardBody className="gap-4 p-4 lg:p-5">
            <div className="space-y-1">
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-sky-300/80">
                Projectus
              </p>
              <div className="flex items-center gap-3 rounded-xl border border-sky-400/25 bg-white/5 p-3">
                <Avatar
                  size="sm"
                  name="ES"
                  className="bg-gradient-to-br from-amber-300 to-rose-300 text-black"
                />
                <div className="leading-tight">
                  <p className="text-sm font-semibold text-white">Emilie Simchenko</p>
                  <p className="text-xs text-slate-400">Product Owner</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-xl border border-sky-400/25 bg-white/5 p-3">
              <div>
                <p className="text-2xl font-semibold text-white">372</p>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Completed</p>
              </div>
              <div>
                <p className="text-2xl font-semibold text-white">11</p>
                <p className="text-[11px] uppercase tracking-wide text-slate-400">Open</p>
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

            <Divider className="bg-white/10" />

            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-sky-200/55">
                Team
              </p>
              <div className="flex items-center justify-between rounded-xl border border-sky-400/25 bg-white/5 px-3 py-2">
                <span className="text-sm text-slate-200">Designers</span>
                <Chip
                  size="sm"
                  variant="flat"
                  classNames={{ base: "border border-white/15 bg-sky-500/20 text-sky-100" }}
                >
                  4
                </Chip>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-sky-400/25 bg-white/5 px-3 py-2">
                <span className="text-sm text-slate-200">Backend</span>
                <Chip
                  size="sm"
                  variant="flat"
                  classNames={{ base: "border border-white/15 bg-sky-500/20 text-sky-100" }}
                >
                  3
                </Chip>
              </div>
              <div className="flex items-center justify-between rounded-xl border border-sky-400/25 bg-white/5 px-3 py-2">
                <span className="text-sm text-slate-200">Frontend</span>
                <Chip
                  size="sm"
                  variant="flat"
                  classNames={{ base: "border border-white/15 bg-sky-500/20 text-sky-100" }}
                >
                  5
                </Chip>
              </div>
            </div>

            <div className="mt-auto rounded-xl border border-sky-300/25 bg-gradient-to-br from-sky-500/20 to-cyan-500/20 p-3">
              <p className="text-xs text-slate-300">Invite your team and start collaborating.</p>
              <Button
                size="sm"
                color="primary"
                className="mt-3 w-full bg-gradient-to-r from-cyan-400 to-sky-400 font-semibold text-slate-950"
              >
                Invite Team
              </Button>
            </div>
          </CardBody>
        </Card>
      </aside>
    </>
  );
}

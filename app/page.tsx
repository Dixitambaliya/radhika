"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  CircularProgress,
  Spinner,
} from "@heroui/react";
import { statusStripClassName, surfaceCardClassName } from "@/lib/ui-classes";
import { getActivityLogs, type ActivityLog } from "@/lib/api";

export default function HomePage() {
  const [activityLogs, setActivityLogs] = useState<ActivityLog[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    async function fetchActivityLogs() {
      try {
        const data = await getActivityLogs(7);
        setActivityLogs(data);
      } catch (error) {
        console.error("Failed to fetch activity logs:", error);
      } finally {
        setIsLoading(false);
      }
    }

    fetchActivityLogs();
  }, []);

  const formatRelativeTime = (dateStr: string) => {
    const date = new Date(dateStr);
    const now = new Date();
    const diffInSeconds = Math.floor((now.getTime() - date.getTime()) / 1000);
    
    if (diffInSeconds < 60) return "Just now";
    if (diffInSeconds < 3600) return `${Math.floor(diffInSeconds / 60)}m ago`;
    if (diffInSeconds < 86400) return `${Math.floor(diffInSeconds / 3600)}h ago`;
    return `${Math.floor(diffInSeconds / 86400)}d ago`;
  };

  return (
    <div className="space-y-4 lg:space-y-5">
      <Card className={`${surfaceCardClassName} border-none`}>
        <CardBody className="flex flex-row items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">Home</h1>
            <Chip size="sm" variant="flat">
              Live
            </Chip>
          </div>
          <Button
            as={Link}
            href="/products/new"
            color="success"
            radius="full"
            className="font-semibold"
          >
            + Add
          </Button>
        </CardBody>
      </Card>

      <div className={`${statusStripClassName} flex items-center justify-between px-4 py-2`}>
        <p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-700">
          Confirm your email address: emilie.simchenko@company.co
        </p>
        <span className="text-sm text-amber-700">x</span>
      </div>

      <div className="grid gap-4 xl:grid-cols-[2fr_1fr]">
        <div className="space-y-4">
          <Card className={`${surfaceCardClassName} border-none`}>
            <CardHeader className="pb-0">
              <div className="space-y-2">
                <p className="text-2xl font-semibold text-slate-900">Completed Tasks</p>
                <p className="text-6xl font-black leading-none text-slate-900">372</p>
              </div>
            </CardHeader>
            <CardBody>
              <svg
                viewBox="0 0 400 120"
                className="h-[110px] w-full rounded-xl bg-[#f8fbf6] p-2"
                role="img"
                aria-label="task trend line chart"
              >
                <path
                  d="M20 90 C60 20, 90 110, 130 50 C170 10, 200 100, 240 70 C280 40, 300 95, 330 55 C350 30, 380 70, 390 92"
                  stroke="#81c784"
                  strokeWidth="4"
                  fill="none"
                  strokeLinecap="round"
                />
              </svg>
            </CardBody>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className={`${surfaceCardClassName} border-none`}>
              <CardBody className="items-center gap-3 py-6">
                <p className="text-2xl font-semibold text-slate-800">Working Rate</p>
                <CircularProgress
                  value={62}
                  size="lg"
                  color="success"
                  aria-label="working rate 62 percent"
                  classNames={{
                    svg: "h-[124px] w-[124px]",
                    value: "text-3xl font-bold text-[#73b574]",
                  }}
                  showValueLabel
                />
              </CardBody>
            </Card>

            <Card className={`${surfaceCardClassName} border-none`}>
              <CardBody className="items-center gap-3 py-6">
                <p className="text-2xl font-semibold text-slate-800">Performance</p>
                <CircularProgress
                  value={47}
                  size="lg"
                  color="secondary"
                  aria-label="performance 47 percent"
                  classNames={{
                    svg: "h-[124px] w-[124px]",
                    value: "text-3xl font-bold text-violet-500",
                  }}
                  showValueLabel
                />
              </CardBody>
            </Card>
          </div>

          <Card className={`${surfaceCardClassName} border-none`}>
            <CardHeader className="flex items-center justify-between">
              <h2 className="text-2xl font-semibold text-slate-900">Today Tasks</h2>
              <Button
                as={Link}
                href="/inventory"
                size="sm"
                radius="full"
                variant="flat"
                color="success"
              >
                + Add Task
              </Button>
            </CardHeader>
            <CardBody className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-800">
                  E-mail after registration so that I can confirm my address
                </p>
                <Chip size="sm" color="warning" variant="flat" className="mt-2">
                  DEVELOPMENT
                </Chip>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="font-semibold text-slate-800">
                  Find top 5 customers and get reviews from them
                </p>
                <Chip size="sm" color="secondary" variant="flat" className="mt-2">
                  MARKETING
                </Chip>
              </div>
            </CardBody>
          </Card>
        </div>

        <Card className={`${surfaceCardClassName} border-none`}>
          <CardHeader>
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">Recent Changes</h2>
          </CardHeader>
          <CardBody className="space-y-3">
            <div className="max-h-[400px] overflow-y-auto pr-2 space-y-3 custom-scrollbar">
              {isLoading ? (
                <div className="flex justify-center py-4">
                  <Spinner color="success" size="sm" />
                </div>
              ) : activityLogs.length === 0 ? (
                <p className="text-center text-sm text-slate-500 py-4">No recent changes in the last 7 days.</p>
              ) : (
                activityLogs.map((log) => (
                  <div key={log.id} className="flex items-start gap-3">
                    <div
                      className={`mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full ${
                        log.action === "created" ? "bg-emerald-400" : "bg-amber-400"
                      }`}
                    />
                    <div className="space-y-1 overflow-hidden">
                      <p className="text-sm font-medium leading-snug text-slate-700 truncate">
                        Product <span className="font-bold">{log.modelNo}</span> ({log.type}){" "}
                        {log.action === "created" ? (
                          <span className="text-emerald-600 font-semibold">created</span>
                        ) : (
                          <>
                            updated{" "}
                            {log.field === "quantity" && (
                              <span className="text-slate-500">
                                {log.oldValue} <span className="mx-1 text-slate-400">=&gt;</span>{" "}
                                <span className="text-amber-600 font-bold">{log.newValue}</span>
                              </span>
                            )}
                          </>
                        )}
                      </p>
                      <div className="flex items-center gap-2">
                        <p className="text-xs text-slate-500">{formatRelativeTime(log.createdAt)}</p>
                        {log.action === "created" && (
                          <Chip size="sm" variant="flat" className="h-4 text-[10px]">
                            {log.newValue}
                          </Chip>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 mt-4">
              <p className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
                Recent Contributors
              </p>
              <div className="flex items-center">
                <Avatar name="DS" size="sm" className="-mr-2 border-2 border-white bg-emerald-200" />
                <Avatar name="ES" size="sm" className="-mr-2 border-2 border-white bg-amber-200" />
                <Avatar name="AK" size="sm" className="-mr-2 border-2 border-white bg-sky-200" />
                <Avatar name="TT" size="sm" className="-mr-2 border-2 border-white bg-rose-200" />
              </div>
            </div>
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

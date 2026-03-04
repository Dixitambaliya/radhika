"use client";

import Link from "next/link";
import {
  Avatar,
  Button,
  Card,
  CardBody,
  CardHeader,
  Chip,
  CircularProgress,
} from "@heroui/react";
import { statusStripClassName, surfaceCardClassName } from "@/lib/ui-classes";

export default function HomePage() {
  const activities = [
    {
      id: "a1",
      title: "Darika Samak marked Listing on Product Hunt as done",
      time: "8:40 PM",
      tone: "success",
    },
    {
      id: "a2",
      title: "Emilie Simchenko commented on account edits",
      time: "7:32 PM",
      tone: "warning",
    },
    {
      id: "a3",
      title: "Darika Samak uploaded 4 files for current projects",
      time: "6:02 PM",
      tone: "default",
    },
    {
      id: "a4",
      title: "Darika Samak uploaded 4 files to search dashboard",
      time: "6:02 PM",
      tone: "default",
    },
    {
      id: "a5",
      title: "Darika Samak marked Listing on Product Hunt so we can reach users",
      time: "5:49 PM",
      tone: "success",
    },
  ] as const;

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
            <h2 className="text-3xl font-bold tracking-tight text-slate-900">Activity</h2>
          </CardHeader>
          <CardBody className="space-y-3">
            {activities.map((activity) => (
              <div key={activity.id} className="flex items-start gap-3">
                <div
                  className={`mt-1 h-2.5 w-2.5 rounded-full ${
                    activity.tone === "success"
                      ? "bg-emerald-400"
                      : activity.tone === "warning"
                        ? "bg-amber-400"
                        : "bg-slate-300"
                  }`}
                />
                <div className="space-y-1">
                  <p className="text-sm font-medium leading-snug text-slate-700">
                    {activity.title}
                  </p>
                  <p className="text-xs text-slate-500">{activity.time}</p>
                </div>
              </div>
            ))}

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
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

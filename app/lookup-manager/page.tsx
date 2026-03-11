"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button, Card, CardBody, CardHeader, Chip, Spinner } from "@heroui/react";
import { getLookupDataset, type LookupDataset, type LookupDatasetItem } from "@/lib/api";
import { appToast } from "@/lib/toast";

const DATASETS: Array<{ key: LookupDataset; label: string }> = [
  { key: "models", label: "Models" },
  { key: "colors", label: "Colors" },
  { key: "calibers", label: "Calibers" },
];

type LookupCache = Partial<Record<LookupDataset, LookupDatasetItem[]>>;

export default function LookupManagerPage() {
  const [activeDataset, setActiveDataset] = useState<LookupDataset>("models");
  const [cache, setCache] = useState<LookupCache>({});
  const [loadingDataset, setLoadingDataset] = useState<LookupDataset | null>(null);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const rows = useMemo(() => cache[activeDataset] ?? [], [activeDataset, cache]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  async function loadDataset(dataset: LookupDataset) {
    setActiveDataset(dataset);
    setError(null);

    if (cache[dataset]) {
      return;
    }

    if (loadingDataset === dataset) {
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setLoadingDataset(dataset);

    try {
      const response = await getLookupDataset(dataset, controller.signal);
      setCache((current) => ({
        ...current,
        [dataset]: response,
      }));
    } catch (loadError) {
      if (loadError instanceof Error && loadError.name === "AbortError") {
        return;
      }

      const message = loadError instanceof Error ? loadError.message : "Failed to load lookup data.";
      setError(message);
      appToast("error", {
        title: "Lookup load failed",
        description: message,
      });
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setLoadingDataset(null);
      }
    }
  }

  return (
    <div className="space-y-4">
      <Card className="border border-slate-200 bg-white shadow-sm">
        <CardHeader>
          <div className="space-y-1">
            <h1 className="text-2xl font-semibold text-slate-900">Lookup Manager</h1>
            <p className="text-sm text-slate-600">
              Data is fetched lazily by button click and cached after first load.
            </p>
          </div>
        </CardHeader>
        <CardBody className="space-y-3">
          <div className="flex flex-wrap gap-2">
            {DATASETS.map((dataset) => {
              const isActive = dataset.key === activeDataset;
              const isLoading = dataset.key === loadingDataset;
              return (
                <Button
                  key={dataset.key}
                  color={isActive ? "primary" : "default"}
                  variant={isActive ? "solid" : "flat"}
                  isDisabled={isLoading}
                  onClick={() => {
                    void loadDataset(dataset.key);
                  }}
                >
                  {isLoading ? `Loading ${dataset.label}...` : dataset.label}
                </Button>
              );
            })}
          </div>

          {loadingDataset && (
            <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-700">
              <Spinner size="sm" />
              <span>Fetching {loadingDataset}...</span>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
              {error}
            </p>
          )}

          <div className="max-h-[420px] space-y-2 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-2">
            {!rows.length ? (
              <p className="px-2 py-2 text-sm text-slate-500">
                Click a button above to fetch data for that lookup dataset.
              </p>
            ) : (
              rows.map((row) => (
                <div
                  key={`${activeDataset}-${row.id}`}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-3 py-2"
                >
                  <p className="text-sm font-semibold text-slate-900">{row.label}</p>
                  <Chip size="sm" variant="flat">
                    {row.productCount} item(s)
                  </Chip>
                </div>
              ))
            )}
          </div>
        </CardBody>
      </Card>
    </div>
  );
}


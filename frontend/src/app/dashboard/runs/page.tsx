"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Eye,
  Play,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  ArrowLeft,
  AlertTriangle,
} from "lucide-react";
import { triggerRun, listRuns, type RunSummary } from "@/lib/api";

function StatusBadge({ status }: { status: string }) {
  switch (status) {
    case "running":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
          <Loader2 className="h-3 w-3 animate-spin" />
          Running
        </span>
      );
    case "completed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
          <CheckCircle2 className="h-3 w-3" />
          Completed
        </span>
      );
    case "failed":
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
          <XCircle className="h-3 w-3" />
          Failed
        </span>
      );
    default:
      return (
        <span className="rounded-full bg-gray-50 px-2.5 py-0.5 text-xs font-medium text-gray-700">
          {status}
        </span>
      );
  }
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

const subscribe = () => () => {};
const getBusinessId = () =>
  typeof window !== "undefined"
    ? localStorage.getItem("market_eye_business_id")
    : null;
const getServerBusinessId = () => null;

export default function RunsPage() {
  const businessId = useSyncExternalStore(
    subscribe,
    getBusinessId,
    getServerBusinessId
  );
  const [runs, setRuns] = useState<RunSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchRuns = useCallback(async (bizId: string) => {
    try {
      const data = await listRuns(bizId);
      setRuns(data.runs);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load runs");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!businessId) {
      queueMicrotask(() => setLoading(false));
      return;
    }
    queueMicrotask(() => fetchRuns(businessId));
  }, [businessId, fetchRuns]);

  // Poll for running status
  useEffect(() => {
    if (!businessId) return;
    const hasRunning = runs.some((r) => r.status === "running");
    if (!hasRunning) return;

    const interval = setInterval(() => fetchRuns(businessId), 3000);
    return () => clearInterval(interval);
  }, [runs, businessId, fetchRuns]);

  async function handleTriggerRun() {
    if (!businessId) return;
    setTriggering(true);
    setError(null);
    try {
      await triggerRun(businessId);
      await fetchRuns(businessId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trigger run");
    } finally {
      setTriggering(false);
    }
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm text-gray-500">Research Runs</span>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <Link
                href="/dashboard"
                className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Dashboard
              </Link>
              <h1 className="text-xl font-bold text-gray-900">
                Research Runs
              </h1>
            </div>
            <button
              onClick={handleTriggerRun}
              disabled={triggering || !businessId}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              {triggering ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Play className="h-4 w-4" />
              )}
              {triggering ? "Starting..." : "Run Now"}
            </button>
          </div>

          {error && (
            <div className="mb-6 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : runs.length === 0 ? (
            <div className="rounded-lg border bg-white py-16 text-center">
              <Clock className="mx-auto mb-3 h-8 w-8 text-gray-300" />
              <p className="text-sm text-gray-500">
                No runs yet. Click &ldquo;Run Now&rdquo; to start your first
                research scan.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {runs.map((run) => (
                <Link
                  key={run.id}
                  href={`/dashboard/runs/${run.id}`}
                  className="block rounded-lg border bg-white px-5 py-4 hover:border-blue-200 hover:shadow-sm transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <StatusBadge status={run.status} />
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {formatTime(run.started_at)}
                        </p>
                        {run.finished_at && (
                          <p className="text-xs text-gray-500">
                            Finished {formatTime(run.finished_at)}
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-center">
                        <p className="font-semibold text-gray-900">
                          {run.changes_found}
                        </p>
                        <p className="text-xs text-gray-500">changes</p>
                      </div>
                      <div className="text-center">
                        <p className="font-semibold text-green-600">
                          {run.sources_ok}
                        </p>
                        <p className="text-xs text-gray-500">ok</p>
                      </div>
                      {run.sources_failed > 0 && (
                        <div className="text-center">
                          <p className="font-semibold text-red-600">
                            {run.sources_failed}
                          </p>
                          <p className="text-xs text-gray-500">failed</p>
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

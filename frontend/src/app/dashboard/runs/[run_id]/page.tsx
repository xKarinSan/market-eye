"use client";

import { useEffect, useState, use } from "react";
import Link from "next/link";
import {
  Eye,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  XCircle,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertTriangle,
} from "lucide-react";
import { getRunDetail, type RunDetail, type CandidateChange } from "@/lib/api";

const SIGNAL_COLORS: Record<string, string> = {
  pricing: "bg-green-50 text-green-700",
  product_launch: "bg-blue-50 text-blue-700",
  messaging: "bg-purple-50 text-purple-700",
};

function SignalBadge({ type }: { type: string }) {
  const color = SIGNAL_COLORS[type] || "bg-gray-50 text-gray-700";
  return (
    <span
      className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${color}`}
    >
      {type.replace("_", " ")}
    </span>
  );
}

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
      return null;
  }
}

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

function ChangeCard({ change }: { change: CandidateChange }) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div className="rounded-lg border bg-white">
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-start justify-between px-5 py-4 text-left"
      >
        <div className="flex-1">
          <div className="mb-1 flex items-center gap-2">
            <span className="font-medium text-gray-900">
              {change.competitor_name}
            </span>
            <SignalBadge type={change.signal_type} />
            <SignalBadge type={change.change_type} />
          </div>
          {change.diff_summary && (
            <p className="text-sm text-gray-600">{change.diff_summary}</p>
          )}
          <p className="mt-1 text-xs text-gray-400">
            Detected {formatTime(change.detected_at)}
          </p>
        </div>
        <div className="ml-4 shrink-0 pt-1 text-gray-400">
          {expanded ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </div>
      </button>

      {expanded && (
        <div className="border-t px-5 py-4">
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                Previous
              </h4>
              <pre className="max-h-64 overflow-auto rounded-md bg-red-50 p-3 text-xs text-gray-700 whitespace-pre-wrap">
                {change.previous_text || "(no previous content)"}
              </pre>
            </div>
            <div>
              <h4 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-500">
                Current
              </h4>
              <pre className="max-h-64 overflow-auto rounded-md bg-green-50 p-3 text-xs text-gray-700 whitespace-pre-wrap">
                {change.current_text || "(no content)"}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RunDetailPage({
  params,
}: {
  params: Promise<{ run_id: string }>;
}) {
  const { run_id } = use(params);
  const [run, setRun] = useState<RunDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        const data = await getRunDetail(run_id);
        if (!cancelled) setRun(data);
      } catch (err) {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Failed to load run details"
          );
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [run_id]);

  // Poll while running
  useEffect(() => {
    if (!run || run.status !== "running") return;

    const interval = setInterval(async () => {
      try {
        const data = await getRunDetail(run_id);
        setRun(data);
      } catch {
        // ignore polling errors
      }
    }, 3000);

    return () => clearInterval(interval);
  }, [run, run_id]);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm text-gray-500">Run Detail</span>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <Link
            href="/dashboard/runs"
            className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Runs
          </Link>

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
          ) : run ? (
            <>
              {/* Run metadata */}
              <div className="mb-6 rounded-lg border bg-white px-5 py-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <h1 className="text-lg font-bold text-gray-900">
                      Run Detail
                    </h1>
                    <StatusBadge status={run.status} />
                  </div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-4 text-sm md:grid-cols-4">
                  <div>
                    <p className="text-xs text-gray-500">Started</p>
                    <p className="font-medium text-gray-900">
                      {formatTime(run.started_at)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Finished</p>
                    <p className="font-medium text-gray-900">
                      {formatTime(run.finished_at)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Sources OK</p>
                    <p className="font-medium text-green-600">
                      {run.sources_ok}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-gray-500">Sources Failed</p>
                    <p
                      className={`font-medium ${run.sources_failed > 0 ? "text-red-600" : "text-gray-900"}`}
                    >
                      {run.sources_failed}
                    </p>
                  </div>
                </div>
                {run.error_detail && (
                  <div className="mt-3 flex items-center gap-2 rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
                    <XCircle className="h-4 w-4 shrink-0" />
                    {run.error_detail}
                  </div>
                )}
              </div>

              {/* Candidate changes */}
              <h2 className="mb-3 text-sm font-semibold text-gray-700">
                Candidate Changes ({run.candidate_changes.length})
              </h2>
              {run.candidate_changes.length === 0 ? (
                <div className="rounded-lg border bg-white py-12 text-center">
                  <Clock className="mx-auto mb-2 h-6 w-6 text-gray-300" />
                  <p className="text-sm text-gray-500">
                    {run.status === "running"
                      ? "Scanning sources..."
                      : "No changes detected in this run."}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {run.candidate_changes.map((change) => (
                    <ChangeCard key={change.id} change={change} />
                  ))}
                </div>
              )}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

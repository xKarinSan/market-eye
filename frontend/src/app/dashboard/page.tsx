"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Eye,
  Play,
  Loader2,
  FileText,
  Search,
  Settings,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  ArrowRight,
} from "lucide-react";
import {
  getPipelineStatus,
  getLatestDigest,
  triggerPipeline,
  type PipelineStatus,
  type Digest,
  type DigestItem,
} from "@/lib/api";

const SIG_COLORS: Record<string, string> = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  low: "bg-gray-50 text-gray-600 border-gray-200",
};

function SignificanceBadge({ level }: { level: string }) {
  const color = SIG_COLORS[level] || SIG_COLORS.low;
  return (
    <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${color}`}>
      {level.toUpperCase()}
    </span>
  );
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
const getCompanyName = () =>
  typeof window !== "undefined"
    ? localStorage.getItem("market_eye_company_name")
    : null;
const getServer = () => null;

export default function DashboardPage() {
  const businessId = useSyncExternalStore(subscribe, getBusinessId, getServer);
  const companyName = useSyncExternalStore(subscribe, getCompanyName, getServer);

  const [pipelineStatus, setPipelineStatus] = useState<PipelineStatus | null>(null);
  const [latestDigest, setLatestDigest] = useState<Digest | null>(null);
  const [loading, setLoading] = useState(true);
  const [triggering, setTriggering] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async (bizId: string) => {
    try {
      const [status, digest] = await Promise.allSettled([
        getPipelineStatus(bizId),
        getLatestDigest(bizId),
      ]);
      if (status.status === "fulfilled") setPipelineStatus(status.value);
      if (digest.status === "fulfilled") setLatestDigest(digest.value);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!businessId) {
      queueMicrotask(() => setLoading(false));
      return;
    }
    queueMicrotask(() => fetchData(businessId));
  }, [businessId, fetchData]);

  // Poll while running
  useEffect(() => {
    if (!businessId || pipelineStatus?.state !== "running") return;
    const interval = setInterval(() => fetchData(businessId), 3000);
    return () => clearInterval(interval);
  }, [businessId, pipelineStatus?.state, fetchData]);

  async function handleRunNow() {
    if (!businessId) return;
    setTriggering(true);
    setError(null);
    try {
      await triggerPipeline(businessId);
      await fetchData(businessId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to trigger run");
    } finally {
      setTriggering(false);
    }
  }

  const includedItems = latestDigest?.items.filter((i) => i.included) || [];

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <Eye className="h-5 w-5 text-blue-600" />
            <span className="font-semibold text-gray-900">Market Eye</span>
            {companyName && (
              <>
                <span className="text-gray-300">|</span>
                <span className="text-sm text-gray-500">{companyName}</span>
              </>
            )}
          </div>
          <nav className="flex items-center gap-4">
            <Link href="/dashboard/digests" className="text-sm text-gray-500 hover:text-gray-700">
              <FileText className="inline h-4 w-4 mr-1" />
              Digests
            </Link>
            <Link href="/dashboard/runs" className="text-sm text-gray-500 hover:text-gray-700">
              <Search className="inline h-4 w-4 mr-1" />
              Runs
            </Link>
            <Link href="/dashboard/settings" className="text-sm text-gray-500 hover:text-gray-700">
              <Settings className="inline h-4 w-4 mr-1" />
              Settings
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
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
          ) : (
            <div className="space-y-6">
              {/* Pipeline Status Card */}
              <div className="rounded-lg border bg-white px-5 py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold text-gray-700">Pipeline Status</h2>
                    <div className="mt-1 flex items-center gap-3 text-sm">
                      {pipelineStatus?.state === "running" ? (
                        <span className="inline-flex items-center gap-1 text-blue-600">
                          <Loader2 className="h-3.5 w-3.5 animate-spin" /> Running
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-gray-500">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Idle
                        </span>
                      )}
                      {pipelineStatus?.last_run_at && (
                        <span className="text-gray-400">
                          Last run: {formatTime(pipelineStatus.last_run_at)}
                          {pipelineStatus.last_run_status === "failed" && (
                            <XCircle className="ml-1 inline h-3.5 w-3.5 text-red-500" />
                          )}
                        </span>
                      )}
                      {pipelineStatus?.next_run_at && (
                        <span className="text-gray-400">
                          <Clock className="mr-0.5 inline h-3.5 w-3.5" />
                          Next: {formatTime(pipelineStatus.next_run_at)}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={handleRunNow}
                    disabled={triggering || !businessId || pipelineStatus?.state === "running"}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                  >
                    {triggering || pipelineStatus?.state === "running" ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                    {triggering ? "Starting..." : pipelineStatus?.state === "running" ? "Running..." : "Run Now"}
                  </button>
                </div>
              </div>

              {/* Latest Digest */}
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-gray-700">Latest Digest</h2>
                  {latestDigest && (
                    <Link
                      href={`/dashboard/digests/${latestDigest.id}`}
                      className="text-xs text-blue-600 hover:text-blue-700"
                    >
                      View full digest <ArrowRight className="inline h-3 w-3" />
                    </Link>
                  )}
                </div>

                {!latestDigest ? (
                  <div className="rounded-lg border bg-white py-12 text-center">
                    <FileText className="mx-auto mb-2 h-6 w-6 text-gray-300" />
                    <p className="text-sm text-gray-500">
                      No digests yet. Run the pipeline to generate your first digest.
                    </p>
                  </div>
                ) : includedItems.length === 0 ? (
                  <div className="rounded-lg border bg-white py-12 text-center">
                    <CheckCircle2 className="mx-auto mb-2 h-6 w-6 text-green-400" />
                    <p className="text-sm text-gray-500">
                      No meaningful changes detected. Created {formatTime(latestDigest.created_at)}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {includedItems.slice(0, 5).map((item) => (
                      <DigestItemCard key={item.id} item={item} />
                    ))}
                    {includedItems.length > 5 && (
                      <Link
                        href={`/dashboard/digests/${latestDigest.id}`}
                        className="block rounded-lg border border-dashed bg-white py-3 text-center text-sm text-blue-600 hover:bg-blue-50 transition-colors"
                      >
                        +{includedItems.length - 5} more items
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function DigestItemCard({ item }: { item: DigestItem }) {
  const signalColor: Record<string, string> = {
    pricing: "bg-green-50 text-green-700",
    product_launch: "bg-blue-50 text-blue-700",
    messaging: "bg-purple-50 text-purple-700",
  };

  return (
    <div className="rounded-lg border bg-white px-5 py-3">
      <div className="flex items-start justify-between">
        <div className="flex-1">
          <div className="mb-1 flex items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{item.competitor_name}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${signalColor[item.signal_type] || "bg-gray-50 text-gray-700"}`}>
              {item.signal_type.replace("_", " ")}
            </span>
            <SignificanceBadge level={item.significance} />
          </div>
          <p className="text-sm text-gray-700">{item.headline}</p>
          {item.detail && (
            <p className="mt-1 text-xs text-gray-500">{item.detail}</p>
          )}
        </div>
      </div>
    </div>
  );
}

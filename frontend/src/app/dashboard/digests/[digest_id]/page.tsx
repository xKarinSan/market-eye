"use client";

import { useEffect, useState, use, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Eye,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  ThumbsUp,
  ThumbsDown,
  Bookmark,
  X,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { getDigest, submitFeedback, type Digest, type DigestItem } from "@/lib/api";

const SIG_COLORS: Record<string, string> = {
  high: "bg-red-50 text-red-700 border-red-200",
  medium: "bg-yellow-50 text-yellow-700 border-yellow-200",
  low: "bg-gray-50 text-gray-600 border-gray-200",
};

const SIGNAL_COLORS: Record<string, string> = {
  pricing: "bg-green-50 text-green-700",
  product_launch: "bg-blue-50 text-blue-700",
  messaging: "bg-purple-50 text-purple-700",
};

function formatTime(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString();
}

const subscribe = () => () => {};
const getBusinessId = () =>
  typeof window !== "undefined"
    ? localStorage.getItem("market_eye_business_id")
    : null;
const getServer = () => null;

function DigestItemCard({ item }: { item: DigestItem }) {
  const [expanded, setExpanded] = useState(false);
  const [feedbackGiven, setFeedbackGiven] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function handleFeedback(action: string) {
    if (submitting || feedbackGiven) return;
    setSubmitting(true);
    try {
      await submitFeedback(item.id, action);
      setFeedbackGiven(action);
    } catch {
      // ignore
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className={`rounded-lg border bg-white ${!item.included ? "opacity-50" : ""}`}>
      <button
        onClick={() => setExpanded(!expanded)}
        className="flex w-full items-start justify-between px-5 py-4 text-left"
      >
        <div className="flex-1">
          <div className="mb-1 flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-gray-900">{item.competitor_name}</span>
            <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${SIGNAL_COLORS[item.signal_type] || "bg-gray-50 text-gray-700"}`}>
              {item.signal_type.replace("_", " ")}
            </span>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${SIG_COLORS[item.significance] || SIG_COLORS.low}`}>
              {item.significance.toUpperCase()}
            </span>
          </div>
          <p className="text-sm text-gray-700">{item.headline}</p>
        </div>
        <div className="ml-4 shrink-0 pt-1 text-gray-400">
          {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
        </div>
      </button>

      {expanded && (
        <div className="border-t px-5 py-4">
          {item.detail && (
            <p className="mb-3 text-sm text-gray-600">{item.detail}</p>
          )}

          <div className="mb-3 flex items-center gap-4 text-xs text-gray-400">
            {item.relevance_score !== null && (
              <span>Relevance: {(item.relevance_score * 100).toFixed(0)}%</span>
            )}
            {item.materiality_score !== null && (
              <span>Materiality: {(item.materiality_score * 100).toFixed(0)}%</span>
            )}
          </div>

          {/* Feedback buttons */}
          {item.included && (
            <div className="flex items-center gap-2">
              {feedbackGiven ? (
                <span className="text-xs text-gray-500">
                  Feedback recorded: {feedbackGiven.replace("_", " ")}
                </span>
              ) : (
                <>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleFeedback("useful"); }}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-gray-600 hover:bg-green-50 hover:text-green-700 hover:border-green-200 transition-colors"
                  >
                    <ThumbsUp className="h-3 w-3" /> Useful
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleFeedback("not_relevant"); }}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-gray-600 hover:bg-red-50 hover:text-red-700 hover:border-red-200 transition-colors"
                  >
                    <ThumbsDown className="h-3 w-3" /> Not relevant
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleFeedback("flagged"); }}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-gray-600 hover:bg-blue-50 hover:text-blue-700 hover:border-blue-200 transition-colors"
                  >
                    <Bookmark className="h-3 w-3" /> Flag
                  </button>
                  <button
                    onClick={(e) => { e.stopPropagation(); handleFeedback("dismissed"); }}
                    disabled={submitting}
                    className="inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs text-gray-600 hover:bg-gray-100 hover:border-gray-300 transition-colors"
                  >
                    <X className="h-3 w-3" /> Dismiss
                  </button>
                </>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function DigestDetailPage({
  params,
}: {
  params: Promise<{ digest_id: string }>;
}) {
  const { digest_id } = use(params);
  const businessId = useSyncExternalStore(subscribe, getBusinessId, getServer);
  const [digest, setDigest] = useState<Digest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!businessId) {
      setLoading(false);
      return;
    }
    let cancelled = false;

    async function load() {
      try {
        const data = await getDigest(businessId!, digest_id);
        if (!cancelled) setDigest(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load digest");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [businessId, digest_id]);

  const includedItems = digest?.items.filter((i) => i.included) || [];
  const filteredItems = digest?.items.filter((i) => !i.included) || [];

  // Group by competitor
  const grouped: Record<string, DigestItem[]> = {};
  for (const item of includedItems) {
    (grouped[item.competitor_name] ||= []).push(item);
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm text-gray-500">Digest</span>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <Link
            href="/dashboard/digests"
            className="mb-4 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Digests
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
          ) : digest ? (
            <>
              <div className="mb-6 rounded-lg border bg-white px-5 py-4">
                <h1 className="text-lg font-bold text-gray-900">
                  Competitor Digest
                </h1>
                <p className="mt-1 text-sm text-gray-500">
                  Created {formatTime(digest.created_at)} &middot;{" "}
                  {includedItems.length} items included, {filteredItems.length} filtered
                </p>
              </div>

              {includedItems.length === 0 ? (
                <div className="rounded-lg border bg-white py-12 text-center">
                  <p className="text-sm text-gray-500">
                    No meaningful changes detected this period.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {Object.entries(grouped).map(([competitor, items]) => (
                    <div key={competitor}>
                      <h2 className="mb-2 text-sm font-semibold text-gray-700">
                        {competitor}
                      </h2>
                      <div className="space-y-2">
                        {items.map((item) => (
                          <DigestItemCard key={item.id} item={item} />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {filteredItems.length > 0 && (
                <div className="mt-8">
                  <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-gray-400">
                    Filtered (below threshold)
                  </h3>
                  <div className="space-y-2">
                    {filteredItems.map((item) => (
                      <DigestItemCard key={item.id} item={item} />
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>
      </main>
    </div>
  );
}

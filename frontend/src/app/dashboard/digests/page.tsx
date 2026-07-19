"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Eye,
  FileText,
  Loader2,
  ArrowLeft,
  AlertTriangle,
  Clock,
} from "lucide-react";
import { listDigests, type DigestSummary } from "@/lib/api";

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

export default function DigestsPage() {
  const businessId = useSyncExternalStore(subscribe, getBusinessId, getServer);
  const [digests, setDigests] = useState<DigestSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDigests = useCallback(async (bizId: string) => {
    try {
      const data = await listDigests(bizId);
      setDigests(data.digests);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load digests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!businessId) {
      queueMicrotask(() => setLoading(false));
      return;
    }
    queueMicrotask(() => fetchDigests(businessId));
  }, [businessId, fetchDigests]);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm text-gray-500">Digest History</span>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <Link
            href="/dashboard"
            className="mb-2 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Dashboard
          </Link>
          <h1 className="mb-6 text-xl font-bold text-gray-900">Digest History</h1>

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
          ) : digests.length === 0 ? (
            <div className="rounded-lg border bg-white py-16 text-center">
              <FileText className="mx-auto mb-3 h-8 w-8 text-gray-300" />
              <p className="text-sm text-gray-500">No digests yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {digests.map((digest) => (
                <Link
                  key={digest.id}
                  href={`/dashboard/digests/${digest.id}`}
                  className="block rounded-lg border bg-white px-5 py-4 hover:border-blue-200 hover:shadow-sm transition-all"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-4">
                      <FileText className="h-5 w-5 text-gray-400" />
                      <div>
                        <p className="text-sm font-medium text-gray-900">
                          {formatTime(digest.created_at)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-6 text-sm">
                      <div className="text-center">
                        <p className="font-semibold text-gray-900">{digest.item_count}</p>
                        <p className="text-xs text-gray-500">items</p>
                      </div>
                      {digest.high_count > 0 && (
                        <div className="text-center">
                          <p className="font-semibold text-red-600">{digest.high_count}</p>
                          <p className="text-xs text-gray-500">high</p>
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

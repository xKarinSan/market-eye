"use client";

import { useEffect, useState, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import {
  Eye,
  ArrowLeft,
  Loader2,
  AlertTriangle,
  Save,
  Plus,
  Trash2,
  CheckCircle2,
  XCircle,
} from "lucide-react";
import {
  getBusinessConfig,
  updateBusinessConfig,
  getCompetitors,
  createCompetitor,
  archiveCompetitor,
  updateCompetitor,
  getSignals,
  updateSignal,
  getThreshold,
  updateThreshold,
  getDigestPrefs,
  updateDigestPrefs,
  getFeedbackPatterns,
  deleteFeedbackPattern,
  type CompetitorConfig,
  type ThresholdConfig,
  type DigestPrefs,
  type FeedbackPattern,
} from "@/lib/api";

const subscribe = () => () => {};
const getBusinessId = () =>
  typeof window !== "undefined"
    ? localStorage.getItem("market_eye_business_id")
    : null;
const getServer = () => null;

type Tab = "business" | "competitors" | "signals" | "threshold" | "digest" | "feedback";

export default function SettingsPage() {
  const businessId = useSyncExternalStore(subscribe, getBusinessId, getServer);
  const [tab, setTab] = useState<Tab>("business");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Business state
  const [business, setBusiness] = useState<Record<string, unknown>>({});
  // Competitors
  const [competitors, setCompetitors] = useState<CompetitorConfig[]>([]);
  const [newCompName, setNewCompName] = useState("");
  const [newCompDomain, setNewCompDomain] = useState("");
  // Signals
  const [signals, setSignals] = useState<{ id: string; signal_type: string; enabled: boolean }[]>([]);
  // Threshold
  const [threshold, setThreshold] = useState<ThresholdConfig>({ pricing_pct: null, materiality_level: null });
  // Digest prefs
  const [digestPrefs, setDigestPrefs] = useState<DigestPrefs>({ cadence: "weekly", channel: "in_app" });
  // Feedback patterns
  const [patterns, setPatterns] = useState<FeedbackPattern[]>([]);

  const loadAll = useCallback(async (bizId: string) => {
    try {
      const [biz, comps, sigs, thresh, prefs, fb] = await Promise.allSettled([
        getBusinessConfig(bizId),
        getCompetitors(bizId),
        getSignals(bizId),
        getThreshold(bizId),
        getDigestPrefs(bizId),
        getFeedbackPatterns(bizId),
      ]);
      if (biz.status === "fulfilled") setBusiness(biz.value);
      if (comps.status === "fulfilled") setCompetitors(comps.value);
      if (sigs.status === "fulfilled") setSignals(sigs.value);
      if (thresh.status === "fulfilled") setThreshold(thresh.value);
      if (prefs.status === "fulfilled") setDigestPrefs(prefs.value);
      if (fb.status === "fulfilled") setPatterns(fb.value.patterns);
    } catch {
      setError("Failed to load settings");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!businessId) {
      setLoading(false);
      return;
    }
    loadAll(businessId);
  }, [businessId, loadAll]);

  function showSuccess(msg: string) {
    setSuccess(msg);
    setError(null);
    setTimeout(() => setSuccess(null), 3000);
  }

  // --- Business handlers ---
  async function saveBusiness() {
    if (!businessId) return;
    setError(null);
    try {
      const updated = await updateBusinessConfig(businessId, {
        company_name: business.company_name,
        domain: business.domain,
        industry: business.industry,
        product_service: business.product_service,
        ideal_customer: business.ideal_customer,
        operating_geo: business.operating_geo,
      });
      setBusiness(updated);
      showSuccess("Business profile saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    }
  }

  // --- Competitor handlers ---
  async function handleAddCompetitor() {
    if (!businessId || !newCompName.trim()) return;
    try {
      await createCompetitor(businessId, newCompName.trim(), newCompDomain.trim() || undefined);
      setNewCompName("");
      setNewCompDomain("");
      const comps = await getCompetitors(businessId);
      setCompetitors(comps);
      showSuccess("Competitor added");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to add competitor");
    }
  }

  async function handleArchiveCompetitor(compId: string) {
    if (!businessId) return;
    try {
      await archiveCompetitor(businessId, compId);
      const comps = await getCompetitors(businessId);
      setCompetitors(comps);
      showSuccess("Competitor archived");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to archive");
    }
  }

  async function handleConfirmCompetitor(compId: string, confirmed: boolean) {
    if (!businessId) return;
    try {
      await updateCompetitor(businessId, compId, { confirmed });
      const comps = await getCompetitors(businessId);
      setCompetitors(comps);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update");
    }
  }

  // --- Signal handlers ---
  async function handleToggleSignal(signalId: string, enabled: boolean) {
    if (!businessId) return;
    try {
      await updateSignal(businessId, signalId, enabled);
      setSignals((prev) =>
        prev.map((s) => (s.id === signalId ? { ...s, enabled } : s))
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update signal");
    }
  }

  // --- Threshold handlers ---
  async function saveThreshold() {
    if (!businessId) return;
    try {
      const updated = await updateThreshold(businessId, threshold);
      setThreshold(updated);
      showSuccess("Threshold saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save threshold");
    }
  }

  // --- Digest prefs handlers ---
  async function saveDigestPrefs() {
    if (!businessId) return;
    try {
      const updated = await updateDigestPrefs(businessId, digestPrefs);
      setDigestPrefs(updated);
      showSuccess("Digest preferences saved");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save");
    }
  }

  // --- Feedback pattern handlers ---
  async function handleResetPattern(patternId: string) {
    if (!businessId) return;
    try {
      await deleteFeedbackPattern(businessId, patternId);
      setPatterns((prev) => prev.filter((p) => p.id !== patternId));
      showSuccess("Pattern reset");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to reset pattern");
    }
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: "business", label: "Business" },
    { key: "competitors", label: "Competitors" },
    { key: "signals", label: "Signals" },
    { key: "threshold", label: "Threshold" },
    { key: "digest", label: "Digest" },
    { key: "feedback", label: "Feedback Patterns" },
  ];

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
          <span className="text-gray-300">|</span>
          <span className="text-sm text-gray-500">Settings</span>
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
          <h1 className="mb-6 text-xl font-bold text-gray-900">Settings</h1>

          {error && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              {error}
            </div>
          )}
          {success && (
            <div className="mb-4 flex items-center gap-2 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              {success}
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : (
            <div className="flex gap-6">
              {/* Tab nav */}
              <nav className="w-48 shrink-0">
                <div className="space-y-1">
                  {tabs.map((t) => (
                    <button
                      key={t.key}
                      onClick={() => setTab(t.key)}
                      className={`w-full rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${
                        tab === t.key
                          ? "bg-blue-50 text-blue-700"
                          : "text-gray-600 hover:bg-gray-100"
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </nav>

              {/* Tab content */}
              <div className="flex-1 rounded-lg border bg-white p-6">
                {tab === "business" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Business Profile</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Company Name</label>
                        <input
                          type="text"
                          value={(business.company_name as string) || ""}
                          onChange={(e) => setBusiness({ ...business, company_name: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Domain</label>
                        <input
                          type="text"
                          value={(business.domain as string) || ""}
                          onChange={(e) => setBusiness({ ...business, domain: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Industry</label>
                        <input
                          type="text"
                          value={(business.industry as string) || ""}
                          onChange={(e) => setBusiness({ ...business, industry: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Operating Geography</label>
                        <input
                          type="text"
                          value={(business.operating_geo as string) || ""}
                          onChange={(e) => setBusiness({ ...business, operating_geo: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Product/Service</label>
                      <textarea
                        value={(business.product_service as string) || ""}
                        onChange={(e) => setBusiness({ ...business, product_service: e.target.value })}
                        rows={3}
                        className="w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-sm font-medium text-gray-700">Ideal Customer</label>
                      <textarea
                        value={(business.ideal_customer as string) || ""}
                        onChange={(e) => setBusiness({ ...business, ideal_customer: e.target.value })}
                        rows={2}
                        className="w-full rounded-md border px-3 py-2 text-sm"
                      />
                    </div>
                    <button
                      onClick={saveBusiness}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                    >
                      <Save className="h-4 w-4" /> Save
                    </button>
                    <p className="text-xs text-gray-400">Changes take effect on next pipeline run.</p>
                  </div>
                )}

                {tab === "competitors" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Competitors</h2>
                    {competitors.length === 0 ? (
                      <p className="text-sm text-gray-500">No competitors configured.</p>
                    ) : (
                      <div className="space-y-2">
                        {competitors.map((comp) => (
                          <div
                            key={comp.id}
                            className="flex items-center justify-between rounded-md border px-4 py-3"
                          >
                            <div>
                              <p className="text-sm font-medium text-gray-900">{comp.name}</p>
                              <p className="text-xs text-gray-500">
                                {comp.website || "No domain"} &middot; {comp.source_count} sources
                                {comp.confirmed ? (
                                  <span className="ml-2 inline-flex items-center gap-0.5 text-green-600">
                                    <CheckCircle2 className="h-3 w-3" /> Confirmed
                                  </span>
                                ) : (
                                  <span className="ml-2 text-gray-400">Unconfirmed</span>
                                )}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              {!comp.confirmed && (
                                <button
                                  onClick={() => handleConfirmCompetitor(comp.id, true)}
                                  className="rounded-md border px-2.5 py-1 text-xs text-green-600 hover:bg-green-50"
                                >
                                  Confirm
                                </button>
                              )}
                              <button
                                onClick={() => handleArchiveCompetitor(comp.id)}
                                className="rounded-md border px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                              >
                                <Trash2 className="inline h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="border-t pt-4">
                      <h3 className="mb-2 text-sm font-medium text-gray-700">Add Competitor</h3>
                      <div className="flex items-end gap-3">
                        <div>
                          <label className="mb-1 block text-xs text-gray-500">Name</label>
                          <input
                            type="text"
                            value={newCompName}
                            onChange={(e) => setNewCompName(e.target.value)}
                            placeholder="Competitor name"
                            className="rounded-md border px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-xs text-gray-500">Domain (optional)</label>
                          <input
                            type="text"
                            value={newCompDomain}
                            onChange={(e) => setNewCompDomain(e.target.value)}
                            placeholder="competitor.com"
                            className="rounded-md border px-3 py-2 text-sm"
                          />
                        </div>
                        <button
                          onClick={handleAddCompetitor}
                          disabled={!newCompName.trim()}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-600 px-3 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
                        >
                          <Plus className="h-4 w-4" /> Add
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {tab === "signals" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Signal Types</h2>
                    <p className="text-sm text-gray-500">Toggle which signal types to monitor.</p>
                    <div className="space-y-3">
                      {signals.map((signal) => {
                        const labels: Record<string, { label: string; desc: string; color: string }> = {
                          pricing: { label: "Pricing", desc: "Monitor pricing page changes", color: "text-green-600" },
                          product_launch: { label: "Product Launch", desc: "Monitor changelog and product announcements", color: "text-blue-600" },
                          messaging: { label: "Messaging", desc: "Monitor homepage and positioning changes", color: "text-purple-600" },
                        };
                        const info = labels[signal.signal_type] || { label: signal.signal_type, desc: "", color: "text-gray-600" };
                        return (
                          <div key={signal.id} className="flex items-center justify-between rounded-md border px-4 py-3">
                            <div>
                              <p className={`text-sm font-medium ${info.color}`}>{info.label}</p>
                              <p className="text-xs text-gray-500">{info.desc}</p>
                            </div>
                            <button
                              onClick={() => handleToggleSignal(signal.id, !signal.enabled)}
                              className={`relative h-6 w-11 rounded-full transition-colors ${
                                signal.enabled ? "bg-blue-600" : "bg-gray-200"
                              }`}
                            >
                              <span
                                className={`absolute top-0.5 left-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                                  signal.enabled ? "translate-x-5" : "translate-x-0"
                                }`}
                              />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                    <p className="text-xs text-gray-400">Changes take effect on next pipeline run.</p>
                  </div>
                )}

                {tab === "threshold" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Meaningful Threshold</h2>
                    <p className="text-sm text-gray-500">
                      Control what counts as a meaningful change worth alerting you about.
                    </p>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Pricing Alert Threshold (% change)
                        </label>
                        <input
                          type="number"
                          min={1}
                          max={100}
                          value={threshold.pricing_pct ?? 5}
                          onChange={(e) => setThreshold({ ...threshold, pricing_pct: parseInt(e.target.value) || 5 })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        />
                        <p className="mt-1 text-xs text-gray-400">
                          Alert when a competitor&apos;s price changes by more than this percentage.
                        </p>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">
                          Materiality Level
                        </label>
                        <select
                          value={threshold.materiality_level || "medium"}
                          onChange={(e) => setThreshold({ ...threshold, materiality_level: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        >
                          <option value="low">Low (show more changes)</option>
                          <option value="medium">Medium (balanced)</option>
                          <option value="high">High (only major changes)</option>
                        </select>
                        <p className="mt-1 text-xs text-gray-400">
                          Higher = fewer but more impactful alerts.
                        </p>
                      </div>
                    </div>
                    <button
                      onClick={saveThreshold}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                    >
                      <Save className="h-4 w-4" /> Save
                    </button>
                    <p className="text-xs text-gray-400">Takes effect on next scheduled run.</p>
                  </div>
                )}

                {tab === "digest" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Digest Preferences</h2>
                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Cadence</label>
                        <select
                          value={digestPrefs.cadence}
                          onChange={(e) => setDigestPrefs({ ...digestPrefs, cadence: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        >
                          <option value="daily">Daily</option>
                          <option value="weekly">Weekly</option>
                          <option value="biweekly">Biweekly</option>
                        </select>
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-gray-700">Channel</label>
                        <select
                          value={digestPrefs.channel}
                          onChange={(e) => setDigestPrefs({ ...digestPrefs, channel: e.target.value })}
                          className="w-full rounded-md border px-3 py-2 text-sm"
                        >
                          <option value="in_app">In-App</option>
                        </select>
                        <p className="mt-1 text-xs text-gray-400">More channels coming soon.</p>
                      </div>
                    </div>
                    <button
                      onClick={saveDigestPrefs}
                      className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
                    >
                      <Save className="h-4 w-4" /> Save
                    </button>
                    <p className="text-xs text-gray-400">Schedule updates immediately.</p>
                  </div>
                )}

                {tab === "feedback" && (
                  <div className="space-y-4">
                    <h2 className="text-lg font-semibold text-gray-900">Feedback Patterns</h2>
                    <p className="text-sm text-gray-500">
                      These patterns are learned from your feedback on digest items.
                      They influence how future changes are scored.
                    </p>
                    {patterns.length === 0 ? (
                      <p className="text-sm text-gray-400">No feedback patterns yet. Start by reviewing digest items.</p>
                    ) : (
                      <div className="space-y-2">
                        {patterns.map((p) => (
                          <div
                            key={p.id}
                            className="flex items-center justify-between rounded-md border px-4 py-3"
                          >
                            <div>
                              <p className="text-sm font-medium text-gray-900">
                                {p.pattern_type}: {p.pattern_value}
                              </p>
                              <p className="text-xs text-gray-500">
                                Dismissed {p.dismiss_count}x &middot; Flagged {p.flag_count}x
                                {p.last_updated && ` &middot; Last: ${new Date(p.last_updated).toLocaleDateString()}`}
                              </p>
                            </div>
                            <button
                              onClick={() => handleResetPattern(p.id)}
                              className="rounded-md border px-2.5 py-1 text-xs text-red-600 hover:bg-red-50"
                            >
                              Reset
                            </button>
                          </div>
                        ))}
                      </div>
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

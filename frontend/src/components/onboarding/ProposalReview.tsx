"use client";

import { useState } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import type { ProposedCompetitor, ProposedSignal } from "@/lib/api";

const SIGNAL_BADGE_COLORS: Record<string, string> = {
  pricing: "bg-green-100 text-green-700",
  product_launch: "bg-blue-100 text-blue-700",
  messaging: "bg-purple-100 text-purple-700",
};

function signalLabel(type: string): string {
  return type
    .split("_")
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

interface ProposalReviewProps {
  competitors: ProposedCompetitor[];
  signals: ProposedSignal[];
  onConfirm: (data: {
    competitorIds: string[];
    sources: { id: string; url: string }[];
    pricingThreshold: number;
  }) => Promise<void>;
  isLoading: boolean;
}

export default function ProposalReview({
  competitors: initialCompetitors,
  signals: initialSignals,
  onConfirm,
  isLoading,
}: ProposalReviewProps) {
  const [competitors, setCompetitors] = useState(
    initialCompetitors.map((c) => ({ ...c, selected: true }))
  );
  const [signals, setSignals] = useState(
    initialSignals.map((s) => ({ ...s }))
  );
  const [pricingThreshold, setPricingThreshold] = useState(5);
  const [newCompetitorName, setNewCompetitorName] = useState("");
  const [showAddInput, setShowAddInput] = useState(false);

  // Track source URL edits
  const [sourceEdits, setSourceEdits] = useState<Record<string, string>>({});

  function toggleCompetitor(id: string) {
    setCompetitors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, selected: !c.selected } : c))
    );
  }

  function updateCompetitorName(id: string, name: string) {
    setCompetitors((prev) =>
      prev.map((c) => (c.id === id ? { ...c, name } : c))
    );
  }

  function toggleSignal(id: string) {
    setSignals((prev) =>
      prev.map((s) => (s.id === id ? { ...s, enabled: !s.enabled } : s))
    );
  }

  function updateSourceUrl(sourceId: string, url: string) {
    setSourceEdits((prev) => ({ ...prev, [sourceId]: url }));
  }

  function addCompetitor() {
    if (!newCompetitorName.trim()) return;
    const newComp = {
      id: `manual-${Date.now()}`,
      name: newCompetitorName.trim(),
      website: "",
      reasoning: "Manually added",
      sources: [],
      selected: true,
    };
    setCompetitors((prev) => [...prev, newComp]);
    setNewCompetitorName("");
    setShowAddInput(false);
  }

  function removeCompetitor(id: string) {
    setCompetitors((prev) => prev.filter((c) => c.id !== id));
  }

  async function handleConfirm() {
    const selectedIds = competitors
      .filter((c) => c.selected)
      .map((c) => c.id);

    // Collect edited sources
    const editedSources = Object.entries(sourceEdits).map(([id, url]) => ({
      id,
      url,
    }));

    await onConfirm({
      competitorIds: selectedIds,
      sources: editedSources,
      pricingThreshold,
    });
  }

  const selectedCount = competitors.filter((c) => c.selected).length;
  const enabledSignalCount = signals.filter((s) => s.enabled).length;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-1">
          Here&apos;s what we found
        </h2>
        <p className="text-gray-500">
          Review and customize your competitors and monitoring settings.
        </p>
      </div>

      {/* Competitors */}
      <section>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Competitors ({selectedCount} selected)
        </h3>
        <div className="space-y-4">
          {competitors.map((comp) => (
            <div
              key={comp.id}
              className={`border rounded-lg p-6 shadow-sm transition-colors ${
                comp.selected
                  ? "border-blue-200 bg-white"
                  : "border-gray-200 bg-gray-50 opacity-60"
              }`}
            >
              <div className="flex items-start gap-4">
                <input
                  type="checkbox"
                  checked={comp.selected}
                  onChange={() => toggleCompetitor(comp.id)}
                  className="mt-1 h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-3 mb-1">
                    <input
                      type="text"
                      value={comp.name}
                      onChange={(e) =>
                        updateCompetitorName(comp.id, e.target.value)
                      }
                      className="text-lg font-semibold text-gray-900 bg-transparent border-b border-transparent hover:border-gray-300 focus:border-blue-500 focus:outline-none px-0 py-0 transition-colors"
                    />
                    {comp.id.startsWith("manual-") && (
                      <button
                        onClick={() => removeCompetitor(comp.id)}
                        className="text-gray-400 hover:text-red-500 transition-colors"
                        title="Remove"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                  {comp.website && (
                    <p className="text-sm text-gray-500 mb-2">{comp.website}</p>
                  )}
                  <p className="text-sm text-gray-600 mb-3">{comp.reasoning}</p>

                  {comp.sources.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">
                        Sources
                      </p>
                      {comp.sources.map((source) => (
                        <div
                          key={source.id}
                          className="flex items-center gap-2"
                        >
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              SIGNAL_BADGE_COLORS[source.signal_type] ||
                              "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {signalLabel(source.signal_type)}
                          </span>
                          <input
                            type="text"
                            defaultValue={source.url}
                            onChange={(e) =>
                              updateSourceUrl(source.id, e.target.value)
                            }
                            className="flex-1 text-sm text-gray-600 bg-transparent border-b border-gray-200 hover:border-gray-300 focus:border-blue-500 focus:outline-none px-1 py-0.5 transition-colors"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Add competitor */}
        <div className="mt-4">
          {showAddInput ? (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newCompetitorName}
                onChange={(e) => setNewCompetitorName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCompetitor()}
                placeholder="Competitor name"
                autoFocus
                className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
              />
              <button
                onClick={addCompetitor}
                className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                Add
              </button>
              <button
                onClick={() => {
                  setShowAddInput(false);
                  setNewCompetitorName("");
                }}
                className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              onClick={() => setShowAddInput(true)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
            >
              <Plus className="h-4 w-4" />
              Add a competitor
            </button>
          )}
        </div>
      </section>

      {/* Signals */}
      <section>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Signal Types
        </h3>
        <div className="border rounded-lg shadow-sm divide-y">
          {signals.map((signal) => (
            <div
              key={signal.id}
              className="flex items-center justify-between px-6 py-4"
            >
              <div className="flex items-center gap-3">
                <span
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${
                    SIGNAL_BADGE_COLORS[signal.signal_type] ||
                    "bg-gray-100 text-gray-700"
                  }`}
                >
                  {signalLabel(signal.signal_type)}
                </span>
              </div>
              <button
                onClick={() => toggleSignal(signal.id)}
                className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${
                  signal.enabled ? "bg-blue-600" : "bg-gray-200"
                }`}
                role="switch"
                aria-checked={signal.enabled}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition-transform duration-200 ${
                    signal.enabled ? "translate-x-5" : "translate-x-0"
                  }`}
                />
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* Threshold */}
      <section>
        <h3 className="text-lg font-semibold text-gray-900 mb-4">
          Alert Threshold
        </h3>
        <div className="border rounded-lg p-6 shadow-sm">
          <label
            htmlFor="pricingThreshold"
            className="block text-sm font-medium text-gray-700 mb-2"
          >
            Pricing alert threshold (% change)
          </label>
          <div className="flex items-center gap-3">
            <input
              id="pricingThreshold"
              type="number"
              min={1}
              max={100}
              value={pricingThreshold}
              onChange={(e) =>
                setPricingThreshold(parseInt(e.target.value) || 5)
              }
              className="w-24 rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
            />
            <span className="text-sm text-gray-500">
              Alert when pricing changes by {pricingThreshold}% or more
            </span>
          </div>
        </div>
      </section>

      {/* Confirm */}
      <button
        onClick={handleConfirm}
        disabled={isLoading || selectedCount === 0}
        className="w-full rounded-lg bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
      >
        {isLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" />
            Confirming...
          </>
        ) : (
          `Start Monitoring (${selectedCount} competitors, ${enabledSignalCount} signals)`
        )}
      </button>
    </div>
  );
}

"use client";

import { useState } from "react";
import { ArrowLeft, Eye } from "lucide-react";
import Link from "next/link";
import BusinessInfoForm from "@/components/onboarding/BusinessInfoForm";
import ProposalReview from "@/components/onboarding/ProposalReview";
import SetupComplete from "@/components/onboarding/SetupComplete";
import {
  submitBusiness,
  getProposal,
  confirmOnboarding,
  type ProposedCompetitor,
  type ProposedSignal,
} from "@/lib/api";

type Step = "business-info" | "proposal-review" | "complete";

export default function OnboardingPage() {
  const [step, setStep] = useState<Step>("business-info");
  const [businessId, setBusinessId] = useState<string>("");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Proposal data
  const [competitors, setCompetitors] = useState<ProposedCompetitor[]>([]);
  const [signals, setSignals] = useState<ProposedSignal[]>([]);

  // Confirmation summary
  const [confirmedNames, setConfirmedNames] = useState<string[]>([]);
  const [confirmedSignalCount, setConfirmedSignalCount] = useState(0);

  async function handleBusinessSubmit(data: {
    company_name: string;
    domain?: string;
    industry?: string;
    product_service: string;
    ideal_customer?: string;
    operating_geo?: string;
  }) {
    setIsLoading(true);
    setError(null);

    try {
      // Step 1: Submit business info
      const { business_id } = await submitBusiness(data);
      setBusinessId(business_id);

      // Persist for later use
      localStorage.setItem("market_eye_business_id", business_id);
      localStorage.setItem("market_eye_company_name", data.company_name);

      // Step 2: Get proposal (this takes a while)
      const proposal = await getProposal(business_id);
      setCompetitors(proposal.proposed_competitors);
      setSignals(proposal.proposed_signals);

      setStep("proposal-review");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  async function handleConfirm(data: {
    competitorIds: string[];
    sources: { id: string; url: string }[];
    pricingThreshold: number;
  }) {
    setIsLoading(true);
    setError(null);

    try {
      const result = await confirmOnboarding({
        business_id: businessId,
        competitor_ids: data.competitorIds,
        sources: data.sources.length > 0 ? data.sources : undefined,
        threshold: { pricing_pct: data.pricingThreshold },
      });

      if (result.status === "complete") {
        // Build summary
        const selectedNames = competitors
          .filter((c) => data.competitorIds.includes(c.id))
          .map((c) => c.name);
        setConfirmedNames(selectedNames);
        setConfirmedSignalCount(signals.filter((s) => s.enabled).length);
        setStep("complete");
      } else {
        setError(
          `Setup incomplete. Missing: ${result.missing_fields?.join(", ") || "unknown fields"}`
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Something went wrong. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  }

  const stepIndex = step === "business-info" ? 0 : step === "proposal-review" ? 1 : 2;

  return (
    <div className="flex flex-1 flex-col">
      {/* Header */}
      <header className="border-b bg-white">
        <div className="mx-auto max-w-3xl flex items-center gap-3 px-6 py-4">
          <Link href="/" className="flex items-center gap-2 text-gray-900">
            <Eye className="h-5 w-5 text-blue-600" />
            <span className="font-semibold">Market Eye</span>
          </Link>
        </div>
      </header>

      {/* Progress */}
      <div className="border-b bg-white">
        <div className="mx-auto max-w-3xl px-6 py-3">
          <div className="flex items-center gap-2">
            {["Business Info", "Review Proposal", "Complete"].map(
              (label, i) => (
                <div key={label} className="flex items-center gap-2">
                  {i > 0 && (
                    <div
                      className={`h-px w-8 ${
                        i <= stepIndex ? "bg-blue-600" : "bg-gray-200"
                      }`}
                    />
                  )}
                  <div className="flex items-center gap-1.5">
                    <div
                      className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-medium ${
                        i < stepIndex
                          ? "bg-blue-600 text-white"
                          : i === stepIndex
                            ? "bg-blue-600 text-white"
                            : "bg-gray-200 text-gray-500"
                      }`}
                    >
                      {i + 1}
                    </div>
                    <span
                      className={`text-sm ${
                        i <= stepIndex
                          ? "font-medium text-gray-900"
                          : "text-gray-400"
                      }`}
                    >
                      {label}
                    </span>
                  </div>
                </div>
              )
            )}
          </div>
        </div>
      </div>

      {/* Content */}
      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-3xl px-6 py-8">
          {/* Back button for step 2 */}
          {step === "proposal-review" && !isLoading && (
            <button
              onClick={() => setStep("business-info")}
              className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700 mb-4 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              Back
            </button>
          )}

          {/* Error */}
          {error && (
            <div className="mb-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Steps */}
          {step === "business-info" && (
            <BusinessInfoForm
              onSubmit={handleBusinessSubmit}
              isLoading={isLoading}
            />
          )}

          {step === "proposal-review" && (
            <ProposalReview
              competitors={competitors}
              signals={signals}
              onConfirm={handleConfirm}
              isLoading={isLoading}
            />
          )}

          {step === "complete" && (
            <SetupComplete
              competitorNames={confirmedNames}
              signalCount={confirmedSignalCount}
            />
          )}
        </div>
      </main>
    </div>
  );
}

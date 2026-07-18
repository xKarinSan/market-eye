"use client";

import Link from "next/link";
import { CheckCircle } from "lucide-react";

interface SetupCompleteProps {
  competitorNames: string[];
  signalCount: number;
}

export default function SetupComplete({
  competitorNames,
  signalCount,
}: SetupCompleteProps) {
  return (
    <div className="flex flex-col items-center py-12">
      <div className="mb-6">
        <CheckCircle className="h-16 w-16 text-green-500" />
      </div>

      <h2 className="text-2xl font-bold text-gray-900 mb-2">
        You&apos;re all set!
      </h2>
      <p className="text-gray-500 mb-8 text-center">
        Monitoring {competitorNames.length} competitor
        {competitorNames.length !== 1 ? "s" : ""} across {signalCount} signal
        {signalCount !== 1 ? "s" : ""}
      </p>

      <div className="w-full max-w-sm border rounded-lg p-6 shadow-sm mb-8">
        <h3 className="text-sm font-medium text-gray-500 uppercase tracking-wide mb-3">
          Confirmed Competitors
        </h3>
        <ul className="space-y-2">
          {competitorNames.map((name) => (
            <li
              key={name}
              className="flex items-center gap-2 text-gray-900"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-blue-600 shrink-0" />
              {name}
            </li>
          ))}
        </ul>
      </div>

      <Link
        href="/dashboard"
        className="inline-flex items-center rounded-lg bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700 transition-colors"
      >
        Go to Dashboard
      </Link>
    </div>
  );
}

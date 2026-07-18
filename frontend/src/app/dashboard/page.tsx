"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Eye, ArrowLeft, Search } from "lucide-react";

export default function DashboardPage() {
  const [companyName, setCompanyName] = useState<string | null>(null);

  useEffect(() => {
    const name = localStorage.getItem("market_eye_company_name");
    if (name) setCompanyName(name);
  }, []);

  return (
    <div className="flex flex-1 flex-col">
      <header className="border-b bg-white">
        <div className="mx-auto max-w-5xl flex items-center gap-3 px-6 py-4">
          <Eye className="h-5 w-5 text-blue-600" />
          <span className="font-semibold text-gray-900">Market Eye</span>
        </div>
      </header>

      <main className="flex-1 bg-gray-50">
        <div className="mx-auto max-w-5xl px-6 py-12">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-gray-900 mb-2">
              Dashboard coming soon
            </h1>
            {companyName && (
              <p className="text-gray-500 mb-2">
                Monitoring is active for{" "}
                <span className="font-medium text-gray-700">
                  {companyName}
                </span>
                .
              </p>
            )}
            <p className="text-gray-500 mb-8">
              Your competitor monitoring is running in the background.
            </p>
            <div className="flex items-center justify-center gap-4">
              <Link
                href="/dashboard/runs"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 transition-colors"
              >
                <Search className="h-4 w-4" />
                Research Runs
              </Link>
              <Link
                href="/onboarding"
                className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 hover:text-blue-700 transition-colors"
              >
                <ArrowLeft className="h-4 w-4" />
                Back to Onboarding
              </Link>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}

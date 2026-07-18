import Link from "next/link";
import { Eye } from "lucide-react";

export default function Home() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4">
      <div className="text-center max-w-lg">
        <div className="mb-6 flex justify-center">
          <div className="rounded-full bg-blue-100 p-4">
            <Eye className="h-10 w-10 text-blue-600" />
          </div>
        </div>
        <h1 className="text-4xl font-bold tracking-tight mb-4">Market Eye</h1>
        <p className="text-lg text-gray-600 mb-8">
          Monitor your competitors automatically. Get alerts on pricing changes,
          product launches, and messaging shifts.
        </p>
        <Link
          href="/onboarding"
          className="inline-flex items-center rounded-lg bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700 transition-colors"
        >
          Get Started
        </Link>
      </div>
    </div>
  );
}

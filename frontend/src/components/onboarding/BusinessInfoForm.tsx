"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";

interface BusinessInfoFormProps {
  onSubmit: (data: {
    company_name: string;
    domain?: string;
    industry?: string;
    product_service: string;
    ideal_customer?: string;
    operating_geo?: string;
  }) => Promise<void>;
  isLoading: boolean;
}

export default function BusinessInfoForm({
  onSubmit,
  isLoading,
}: BusinessInfoFormProps) {
  const [companyName, setCompanyName] = useState("");
  const [domain, setDomain] = useState("");
  const [industry, setIndustry] = useState("");
  const [productService, setProductService] = useState("");
  const [idealCustomer, setIdealCustomer] = useState("");
  const [operatingGeo, setOperatingGeo] = useState("");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    await onSubmit({
      company_name: companyName,
      domain: domain || undefined,
      industry: industry || undefined,
      product_service: productService,
      ideal_customer: idealCustomer || undefined,
      operating_geo: operatingGeo || undefined,
    });
  }

  if (isLoading) {
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <div className="relative mb-6">
          <div className="h-16 w-16 rounded-full bg-blue-100 animate-pulse" />
          <Loader2 className="absolute inset-0 m-auto h-8 w-8 text-blue-600 animate-spin" />
        </div>
        <h2 className="text-xl font-semibold text-gray-900 mb-2">
          Discovering your competitors...
        </h2>
        <p className="text-gray-500 text-center max-w-sm">
          We&apos;re analyzing your market using AI and web search. This may take a
          moment.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-gray-900 mb-1">
          Tell us about your business
        </h2>
        <p className="text-gray-500">
          We&apos;ll use this to find your competitors and set up monitoring.
        </p>
      </div>

      <div className="space-y-4">
        <div>
          <label
            htmlFor="companyName"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Company Name <span className="text-red-500">*</span>
          </label>
          <input
            id="companyName"
            type="text"
            required
            value={companyName}
            onChange={(e) => setCompanyName(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
            placeholder="Acme Inc."
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="domain"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Business Domain
            </label>
            <input
              id="domain"
              type="text"
              value={domain}
              onChange={(e) => setDomain(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
              placeholder="e.g., Cloud Computing, Fintech, Healthcare"
            />
          </div>
          <div>
            <label
              htmlFor="industry"
              className="block text-sm font-medium text-gray-700 mb-1"
            >
              Industry
            </label>
            <input
              id="industry"
              type="text"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
              placeholder="e.g., SaaS, E-commerce"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="productService"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Product / Service <span className="text-red-500">*</span>
          </label>
          <textarea
            id="productService"
            required
            rows={3}
            value={productService}
            onChange={(e) => setProductService(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors resize-none"
            placeholder="Describe what your company does, what you sell, and what makes you different..."
          />
        </div>

        <div>
          <label
            htmlFor="idealCustomer"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Ideal Customer Profile
          </label>
          <textarea
            id="idealCustomer"
            rows={2}
            value={idealCustomer}
            onChange={(e) => setIdealCustomer(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors resize-none"
            placeholder="Who is your target customer?"
          />
        </div>

        <div>
          <label
            htmlFor="operatingGeo"
            className="block text-sm font-medium text-gray-700 mb-1"
          >
            Operating Geography
          </label>
          <input
            id="operatingGeo"
            type="text"
            value={operatingGeo}
            onChange={(e) => setOperatingGeo(e.target.value)}
            className="w-full rounded-lg border border-gray-300 px-4 py-2.5 text-gray-900 placeholder:text-gray-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 focus:outline-none transition-colors"
            placeholder="e.g., United States, Global"
          />
        </div>
      </div>

      <button
        type="submit"
        className="w-full rounded-lg bg-blue-600 px-6 py-3 text-base font-medium text-white shadow-sm hover:bg-blue-700 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        Analyze My Market
      </button>
    </form>
  );
}

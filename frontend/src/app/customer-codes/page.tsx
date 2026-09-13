"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";

type CustomerCodeRow = {
  id: string;
  industry_code: string;
  customer_code: string;
  combined: string;
  created_at?: string;
};

export default function CustomerCodesPage() {
  const router = useRouter();
  const [loadingSession, setLoadingSession] = useState(true);
  const [codes, setCodes] = useState<CustomerCodeRow[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }

      setLoadingSession(false);
      await fetchCodes();
    };

    load();
  }, [router]);

  const fetchCodes = async () => {
    try {
      const data = await apiRequest<CustomerCodeRow[]>("/api/customer-codes", { authenticated: true });
      setCodes(data);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Unable to load customer codes.");
    }
  };

  if (loadingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        Loading...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10 dark:bg-slate-950">
      <div className="mx-auto max-w-5xl space-y-8">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-sky-600">DETech CRM</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Customer codes</h1>
          </div>
          <a
            href="/dashboard"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Back to dashboard
          </a>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            <p className="mb-5 text-sm text-slate-600 dark:text-slate-400">Codes are created automatically when you add a customer. This page is a read-only registry.</p>
            <h2 className="mb-5 text-xl font-bold text-slate-900 dark:text-white">Available codes</h2>

            {codes.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No customer codes created yet.</p>
            ) : (
              <div className="space-y-3">
                {codes.map((row, index) => (
                  <div
                    key={row.id ?? `${row.combined}-${index}`}
                    className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-700 dark:bg-slate-800/50"
                  >
                    <span className="font-semibold text-slate-900 dark:text-white">{row.combined}</span>
                    <span className="text-xs uppercase tracking-[0.2em] text-slate-500 dark:text-slate-400">
                      {row.industry_code}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
      </div>
    </main>
  );
}

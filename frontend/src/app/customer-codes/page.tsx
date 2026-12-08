"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";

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

  const fetchCodes = useCallback(async () => {
    try {
      const data = await apiRequest<CustomerCodeRow[]>("/api/customer-codes", { authenticated: true });
      setCodes(data);
    } catch (fetchError) {
      setError(fetchError instanceof Error ? fetchError.message : "Unable to load customer codes.");
    }
  }, []);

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
  }, [fetchCodes, router]);

  if (loadingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        Loading...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#f3f6f5] px-5 py-8 text-slate-900 dark:bg-slate-950 dark:text-white sm:px-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Customers", href: "/customers" },
          { label: "Customer registry" },
        ]} />
        <header>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">Customer records</p>
          <h1 className="mt-2 text-3xl font-black tracking-tight">Customer registry</h1>
          <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Codes are created automatically when you add a customer. This registry is read-only.</p>
        </header>

        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error}</p> : null}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <h2 className="mb-5 text-lg font-bold">Available codes <span className="ml-1 text-sm font-medium text-slate-500">({codes.length})</span></h2>

          {codes.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">No customer codes created yet.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {codes.map((row, index) => (
                <div
                  key={row.id ?? `${row.combined}-${index}`}
                  className="flex items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/50"
                >
                  <span className="font-semibold">{row.combined}</span>
                  <span className="text-xs font-bold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                    {row.industry_code}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}

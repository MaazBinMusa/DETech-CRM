"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";

type QuotationVersion = {
  id: string;
  rfq_id: string;
  version_number: number;
  quote_number: string;
  quote_date: string;
  valid_until?: string | null;
  items: Array<{ description: string; quantity: number; unit_price: number }>;
  customer: { customer_name: string };
  rfq: { customer_name: string; rfq_description: string; rfq_date: string };
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function QuotationVersionsPage() {
  const router = useRouter();
  const [versions, setVersions] = useState<QuotationVersion[]>([]);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }
      try {
        setVersions(await apiRequest<QuotationVersion[]>("/api/quotation-versions", { authenticated: true }));
        const rfqId = new URLSearchParams(window.location.search).get("rfq");
        if (rfqId) setFilter(rfqId);
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load quotation history.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [router]);

  const visible = useMemo(() => {
    const query = filter.trim().toLowerCase();
    if (!query) return versions;
    return versions.filter((version) =>
      version.quote_number.toLowerCase().includes(query)
      || version.customer.customer_name.toLowerCase().includes(query)
      || version.rfq.rfq_description.toLowerCase().includes(query)
      || version.rfq_id === query
      || String(version.version_number).includes(query),
    );
  }, [versions, filter]);

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-200">Loading quotation history...</main>;

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Quotation history" },
        ]} />
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">DETech CRM / Documents</p><h1 className="mt-2 text-3xl font-black text-slate-900 dark:text-white">Quotation history</h1><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Every generated quotation and revision, with printable receipts.</p></div>
          <a href="/quotation-register" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">RFQ register</a>
        </header>

        {error ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p> : null}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 dark:border-slate-800 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-slate-500 dark:text-slate-400">{visible.length} of {versions.length} quotation versions</p>
            <input value={filter} onChange={(event) => setFilter(event.target.value)} placeholder="Filter by quote number, customer, RFQ, or version" className="w-full rounded-lg border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-emerald-600 sm:max-w-md dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
          </div>
          {visible.length ? <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {visible.map((version) => {
              const total = version.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0);
              return <article key={version.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
                <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><h2 className="font-bold text-slate-900 dark:text-white">{version.customer.customer_name}</h2><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200">Version {version.version_number}</span><span className="font-mono text-xs text-slate-500">{version.quote_number}</span></div><p className="mt-1 truncate text-sm text-slate-600 dark:text-slate-300">{version.rfq.rfq_description}</p><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">Issued {version.quote_date}{version.valid_until ? ` · Valid until ${version.valid_until}` : ""} · {money.format(total)} before tax</p></div>
                <div className="flex gap-2"><a href={`/quotation-versions/${version.id}`} className="rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-700 dark:bg-white dark:text-slate-900 dark:hover:bg-slate-200">View receipt</a><a href={`/quotation-editor?revisionOf=${encodeURIComponent(version.id)}`} className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Revise</a></div>
              </article>;
            })}
          </div> : <div className="px-6 py-14 text-center"><p className="font-semibold text-slate-700 dark:text-slate-200">{versions.length ? "No quotations match this filter." : "No quotations have been generated yet."}</p><p className="mt-2 text-sm text-slate-500 dark:text-slate-400">Open an RFQ and generate its first quotation to get started.</p><a href="/quotation-register" className="mt-4 inline-block text-sm font-bold text-emerald-700 hover:underline dark:text-emerald-300">Open RFQ register</a></div>}
        </section>
      </div>
    </main>
  );
}

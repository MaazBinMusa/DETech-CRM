"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest, getSession, saveSession } from "@/lib/api";

type Rfq = { quotation_count: number };

export default function DashboardPage() {
  const router = useRouter();
  const [userEmail, setUserEmail] = useState("");
  const [customerCount, setCustomerCount] = useState<number | null>(null);
  const [rfqCount, setRfqCount] = useState<number | null>(null);
  const [quotationCount, setQuotationCount] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const session = getSession();
      if (!session?.user) {
        router.push("/login");
        return;
      }

      const email = session.user.email;
      if (typeof email === "string") setUserEmail(email);
      try {
        const [customers, rfqs] = await Promise.all([
          apiRequest<unknown[]>("/api/customers", { authenticated: true }),
          apiRequest<Rfq[]>("/api/rfqs", { authenticated: true }),
        ]);
        setCustomerCount(customers.length);
        setRfqCount(rfqs.length);
        setQuotationCount(rfqs.reduce((sum, rfq) => sum + rfq.quotation_count, 0));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load CRM counts.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [router]);

  const logout = () => {
    saveSession(null);
    router.push("/login");
  };

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f3f6f5] text-slate-600">Loading DETech CRM...</main>;

  return (
    <main className="min-h-screen bg-[#f3f6f5] px-5 py-8 text-slate-900 sm:px-8">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between gap-4">
          <a href="/dashboard" className="text-sm font-black uppercase tracking-[0.18em] text-emerald-800">DETech <span className="font-medium tracking-normal text-slate-500">CRM</span></a>
          <div className="flex items-center gap-4"><span className="hidden text-sm text-slate-500 sm:inline">{userEmail}</span><button onClick={logout} className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50">Log out</button></div>
        </header>

        <section className="mt-12 rounded-3xl bg-slate-950 px-6 py-10 text-white shadow-xl sm:px-10 sm:py-12">
          <p className="text-xs font-bold uppercase tracking-[0.24em] text-emerald-300">Customer workflow</p>
          <div className="mt-3 flex flex-col justify-between gap-6 md:flex-row md:items-end">
            <div><h1 className="text-3xl font-black tracking-tight sm:text-4xl">Good to have you back.</h1><p className="mt-3 max-w-xl text-sm leading-6 text-slate-300">Manage customer accounts, track incoming RFQs, and create clear, versioned quotations from one place.</p></div>
            <a href="/quotations" className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-500 px-5 py-3 text-sm font-bold text-slate-950 transition hover:bg-emerald-400">＋ Add an RFQ</a>
          </div>
        </section>

        <section className="mt-5 grid grid-cols-3 divide-x divide-slate-200 rounded-2xl border border-slate-200 bg-white px-2 py-4 shadow-sm">
          {[["Customers", customerCount], ["RFQs", rfqCount], ["Quote versions", quotationCount]].map(([label, count]) => <div key={String(label)} className="px-4 text-center sm:px-6"><p className="text-2xl font-black text-slate-900">{count ?? "—"}</p><p className="mt-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p></div>)}
        </section>

        {error ? <p role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">Some dashboard counts are unavailable: {error}</p> : null}

        <section className="mt-8">
          <div className="mb-4 flex items-end justify-between"><div><p className="text-xs font-bold uppercase tracking-[0.18em] text-emerald-700">Workspace</p><h2 className="mt-1 text-xl font-black">Choose where to go</h2></div><Link href="/quotation-versions" className="text-sm font-semibold text-emerald-800 hover:underline">Quotation history →</Link></div>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
            <a href="/quotation-register" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-300 hover:shadow-md"><span className="text-xs font-bold uppercase tracking-wider text-emerald-700">Track work</span><h3 className="mt-3 text-xl font-black">RFQ register</h3><p className="mt-2 text-sm leading-5 text-slate-500">Search requests, follow status, generate and open quotation documents.</p><span className="mt-5 inline-block text-sm font-bold text-emerald-800 group-hover:underline">Open register →</span></a>
            <div className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-sky-300 hover:shadow-md"><a href="/customers" className="block"><span className="text-xs font-bold uppercase tracking-wider text-sky-700">Accounts</span><h3 className="mt-3 text-xl font-black">Customers</h3><p className="mt-2 text-sm leading-5 text-slate-500">Add and update customer records, codes, and contact details.</p><span className="mt-5 inline-block text-sm font-bold text-sky-800 group-hover:underline">Manage customers →</span></a><a href="/customer-directory" className="mt-2 inline-block text-xs font-semibold text-slate-500 hover:text-sky-800 hover:underline">Open customer directory</a></div>
            <a href="/customer-codes" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-amber-300 hover:shadow-md"><span className="text-xs font-bold uppercase tracking-wider text-amber-700">Reference</span><h3 className="mt-3 text-xl font-black">Customer registry</h3><p className="mt-2 text-sm leading-5 text-slate-500">Browse the codes linked to customer records.</p><span className="mt-5 inline-block text-sm font-bold text-amber-800 group-hover:underline">Open registry →</span></a>
            <a href="/quotation-hub" className="group rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md"><span className="text-xs font-bold uppercase tracking-wider text-indigo-700">Overview</span><h3 className="mt-3 text-xl font-black">RFQ hub</h3><p className="mt-2 text-sm leading-5 text-slate-500">See request status and customer activity at a glance.</p><span className="mt-5 inline-block text-sm font-bold text-indigo-800 group-hover:underline">Open overview →</span></a>
          </div>
        </section>
      </div>
    </main>
  );
}

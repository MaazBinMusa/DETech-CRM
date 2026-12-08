"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";

type QuotationVersionSummary = {
  id: string;
  version_number: number;
  quote_number: string;
};
type Rfq = {
  id: string;
  customer_id: string;
  customer_name: string;
  rfq_description: string;
  rfq_date: string;
  due_date?: string | null;
  status: string;
  po_status?: string | null;
  po_amount?: number | null;
  bid_security?: number | null;
  remarks?: string | null;
  quotation_count: number;
  quotation_versions: QuotationVersionSummary[];
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function statusStyle(status: string) {
  if (status === "Won") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (status === "Lost") return "bg-rose-50 text-rose-700 ring-rose-200";
  if (status === "In progress") return "bg-amber-50 text-amber-700 ring-amber-200";
  return "bg-sky-50 text-sky-700 ring-sky-200";
}

export default function RfqRegisterPage() {
  const router = useRouter();
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [sortKey, setSortKey] = useState<"rfq_date" | "due_date" | "customer_name">("rfq_date");
  const [sortAsc, setSortAsc] = useState(false);

  const loadRfqs = async () => setRfqs(await apiRequest<Rfq[]>("/api/rfqs", { authenticated: true }));

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }
      try {
        await loadRfqs();
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load RFQs.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [router]);

  const visible = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return rfqs.filter((rfq) => {
      const matchesQuery = !normalized || [rfq.customer_name, rfq.rfq_description, rfq.status, rfq.po_status || "", rfq.remarks || ""].some((value) => value.toLowerCase().includes(normalized));
      const matchesStatus = statusFilter === "all" || rfq.status === statusFilter;
      return matchesQuery && matchesStatus;
    }).sort((left, right) => {
      const a = left[sortKey] || "";
      const b = right[sortKey] || "";
      const order = a > b ? 1 : a < b ? -1 : 0;
      return order * (sortAsc ? 1 : -1);
    });
  }, [rfqs, query, statusFilter, sortKey, sortAsc]);

  const deleteRfq = async (rfq: Rfq) => {
    const count = rfq.quotation_count;
    const related = `${count} saved quotation ${count === 1 ? "version" : "versions"}`;
    if (!window.confirm(`Delete this RFQ for ${rfq.customer_name}? This will also permanently delete ${related}.`)) return;
    setError("");
    setMessage("");
    try {
      const result = await apiRequest<{ quotation_count: number }>(`/api/rfqs/${rfq.id}`, { method: "DELETE", authenticated: true });
      setRfqs((current) => current.filter((item) => item.id !== rfq.id));
      setMessage(`RFQ deleted with ${result.quotation_count} quotation ${result.quotation_count === 1 ? "version" : "versions"}.`);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete the RFQ.");
    }
  };

  const toggleSort = (key: typeof sortKey) => {
    if (sortKey === key) setSortAsc((current) => !current);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const totalVersions = rfqs.reduce((sum, rfq) => sum + rfq.quotation_count, 0);
  const openCount = rfqs.filter((rfq) => !["Won", "Lost"].includes(rfq.status)).length;

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f3f6f5] text-slate-600">Loading RFQ register...</main>;

  return (
    <main className="min-h-screen bg-[#f3f6f5] text-slate-900">
      <div className="mx-auto max-w-[1600px] px-4 py-6 sm:px-6 lg:px-8">
        <div className="mb-4">
          <PageBreadcrumbs items={[
            { label: "Dashboard", href: "/dashboard" },
            { label: "RFQ register" },
          ]} />
        </div>
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div><p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-700">DETech CRM / Register</p><h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">RFQ Register</h1><p className="mt-2 text-sm text-slate-500">Track customer requests and open their generated quotation documents.</p></div>
          <div className="flex gap-2"><a href="/quotations" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-700">+ Add RFQ</a><Link href="/quotation-versions" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Quotation history</Link><a href="/dashboard" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Dashboard</a></div>
        </header>

        {error ? <p role="alert" className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p> : null}
        {message ? <p role="status" className="mb-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{message}</p> : null}

        <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["All RFQs", rfqs.length],
            ["Open RFQs", openCount],
            ["Quotation versions", totalVersions],
            ["Won RFQs", rfqs.filter((rfq) => rfq.status === "Won").length],
          ].map(([label, value]) => <div key={String(label)} className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm"><p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p><p className="mt-2 text-2xl font-black text-slate-900">{value}</p></div>)}
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-slate-200 p-4 sm:flex-row">
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search customer, description, status, or remarks" className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500" />
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="select-chevron h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold outline-none focus:border-emerald-500"><option value="all">All statuses</option>{Array.from(new Set(rfqs.map((rfq) => rfq.status))).map((status) => <option key={status}>{status}</option>)}</select>
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3"><p className="text-sm text-slate-500"><span className="font-bold text-slate-900">{visible.length}</span> of {rfqs.length} RFQs</p>{query || statusFilter !== "all" ? <button onClick={() => { setQuery(""); setStatusFilter("all"); }} className="text-sm font-semibold text-emerald-700 hover:underline">Clear filters</button> : null}</div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] border-collapse text-left text-sm">
              <thead><tr className="bg-slate-50 text-xs uppercase tracking-[0.08em] text-slate-500">
                <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => toggleSort("customer_name")} className="font-bold">Customer {sortKey === "customer_name" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                <th className="border-b border-r border-slate-200 px-4 py-3">RFQ / Description</th>
                <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => toggleSort("rfq_date")} className="font-bold">Received {sortKey === "rfq_date" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => toggleSort("due_date")} className="font-bold">Due date {sortKey === "due_date" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                <th className="border-b border-r border-slate-200 px-4 py-3">Status</th>
                <th className="border-b border-r border-slate-200 px-4 py-3 text-right">P.O. amount</th>
                <th className="border-b border-r border-slate-200 px-4 py-3">Quotation document</th>
                <th className="border-b border-slate-200 px-4 py-3 text-right">Manage</th>
              </tr></thead>
              <tbody>
                {visible.map((rfq) => {
                  const latest = rfq.quotation_versions[0];
                  return <tr key={rfq.id} className="border-b border-slate-100 transition hover:bg-emerald-50/40">
                    <td className="border-r border-slate-100 px-4 py-3.5"><p className="font-bold text-slate-900">{rfq.customer_name}</p>{rfq.remarks ? <p className="mt-1 max-w-[180px] truncate text-xs text-slate-400" title={rfq.remarks}>{rfq.remarks}</p> : null}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><p className="max-w-[280px] text-slate-700">{rfq.rfq_description}</p></td>
                    <td className="border-r border-slate-100 px-4 py-3.5 font-mono text-xs text-slate-600">{rfq.rfq_date}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5 font-mono text-xs text-slate-600">{rfq.due_date || "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${statusStyle(rfq.status)}`}>{rfq.status}</span></td>
                    <td className="border-r border-slate-100 px-4 py-3.5 text-right font-semibold text-slate-800">{rfq.po_amount ? money.format(rfq.po_amount) : "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5">
                      {latest ? <div className="flex flex-col items-start gap-1"><a href={`/quotation-versions/${latest.id}`} className="inline-flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"><span aria-hidden="true">▤</span> View {latest.quote_number}</a><div className="flex gap-3 text-xs"><a href={`/quotation-editor?revisionOf=${encodeURIComponent(latest.id)}`} className="font-semibold text-sky-700 hover:underline">Create revision</a><a href={`/quotation-versions?rfq=${encodeURIComponent(rfq.id)}`} className="text-slate-500 hover:underline">{rfq.quotation_count} {rfq.quotation_count === 1 ? "version" : "versions"}</a></div></div> : <a href={`/quotation-editor?rfq=${encodeURIComponent(rfq.id)}`} className="inline-flex items-center gap-2 rounded-lg bg-emerald-700 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-800"><span aria-hidden="true">＋</span> Generate quotation</a>}
                    </td>
                    <td className="px-4 py-3.5 text-right"><div className="flex justify-end gap-2"><a href={`/quotations?edit=${encodeURIComponent(rfq.id)}`} className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Edit RFQ</a><button type="button" onClick={() => void deleteRfq(rfq)} className="rounded-md border border-rose-200 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50">Delete</button></div></td>
                  </tr>;
                })}
              </tbody>
            </table>
          </div>
          {visible.length === 0 ? <div className="px-6 py-16 text-center"><p className="font-bold text-slate-700">{rfqs.length ? "No RFQs match these filters." : "No RFQs have been recorded yet."}</p>{rfqs.length ? <p className="mt-1 text-sm text-slate-500">Try changing or clearing the search criteria.</p> : <a href="/quotations" className="mt-3 inline-block text-sm font-bold text-emerald-700 hover:underline">Add the first RFQ</a>}</div> : null}
        </section>
      </div>
    </main>
  );
}

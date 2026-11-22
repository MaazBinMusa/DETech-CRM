"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";

type CustomerRow = {
  id: string;
  customer_name: string;
  contact_name: string;
  industry: string;
  sector: "public" | "private" | "defense" | "others";
  customer_code: string;
  email: string;
  phone: string;
  notes: string;
};

const sectorStyles: Record<string, string> = {
  public: "bg-sky-50 text-sky-700 ring-sky-200",
  private: "bg-violet-50 text-violet-700 ring-violet-200",
  defense: "bg-amber-50 text-amber-700 ring-amber-200",
  others: "bg-slate-100 text-slate-700 ring-slate-200",
};

export default function CustomerDirectoryPage() {
  const router = useRouter();
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [sector, setSector] = useState("all");
  const [industry, setIndustry] = useState("all");
  const [sortKey, setSortKey] = useState<"customer_name" | "customer_code" | "sector">("customer_name");
  const [sortAsc, setSortAsc] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }
      try {
        setCustomers(await apiRequest<CustomerRow[]>("/api/customers", { authenticated: true }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load customers.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [router]);

  const industries = useMemo(() => [...new Set(customers.map((item) => item.industry).filter(Boolean))].sort(), [customers]);

  const visibleCustomers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return customers
      .filter((item) => !query || [item.customer_name, item.contact_name, item.industry, item.customer_code, item.email, item.phone].some((value) => value?.toLowerCase().includes(query)))
      .filter((item) => sector === "all" || item.sector === sector)
      .filter((item) => industry === "all" || item.industry === industry)
      .sort((a, b) => {
        const av = (a[sortKey] || "").toLowerCase();
        const bv = (b[sortKey] || "").toLowerCase();
        return (av > bv ? 1 : av < bv ? -1 : 0) * (sortAsc ? 1 : -1);
      });
  }, [customers, search, sector, industry, sortKey, sortAsc]);

  const setSort = (key: "customer_name" | "customer_code" | "sector") => {
    if (sortKey === key) setSortAsc((value) => !value);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f4f6f8] text-slate-600">Loading customer directory...</main>;

  return (
    <main className="min-h-screen bg-[#f4f6f8] text-slate-900">
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-sky-700">DETech CRM / Directory</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Customer Directory</h1>
            <p className="mt-2 text-sm text-slate-500">Search, filter, and review every customer in one place.</p>
          </div>
          <div className="flex gap-2">
            <a href="/customers" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-700">+ Add customer</a>
            <a href="/dashboard" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Dashboard</a>
          </div>
        </header>

        {error ? <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{error}</p> : null}

        <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["Total customers", customers.length, "text-sky-700"],
            ["Public sector", customers.filter((item) => item.sector === "public").length, "text-blue-700"],
            ["Private sector", customers.filter((item) => item.sector === "private").length, "text-violet-700"],
            ["Defense", customers.filter((item) => item.sector === "defense").length, "text-amber-700"],
          ].map(([label, value, style]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p>
              <p className={`mt-2 text-3xl font-black ${style}`}>{value}</p>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="grid gap-3 border-b border-slate-200 p-4 md:grid-cols-[minmax(260px,1fr)_180px_180px]">
            <label className="relative">
              <span className="sr-only">Search customers</span>
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400">⌕</span>
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, contact, code, email..." className="h-11 w-full rounded-lg border border-slate-300 bg-slate-50 pl-9 pr-3 text-sm outline-none focus:border-sky-500 focus:ring-2 focus:ring-sky-100" />
            </label>
            <select value={sector} onChange={(event) => setSector(event.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-sky-500">
              <option value="all">All sectors</option><option value="public">Public</option><option value="private">Private</option><option value="defense">Defense</option><option value="others">Others</option>
            </select>
            <select value={industry} onChange={(event) => setIndustry(event.target.value)} className="h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-sky-500">
              <option value="all">All industries</option>{industries.map((name) => <option key={name}>{name}</option>)}
            </select>
          </div>

          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm text-slate-500"><span className="font-bold text-slate-900">{visibleCustomers.length}</span> of {customers.length} customers</p>
            {(search || sector !== "all" || industry !== "all") ? <button onClick={() => { setSearch(""); setSector("all"); setIndustry("all"); }} className="text-sm font-semibold text-sky-700 hover:text-sky-900">Clear filters</button> : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs uppercase tracking-[0.08em] text-slate-500">
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("customer_name")} className="font-bold">Customer {sortKey === "customer_name" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-r border-slate-200 px-4 py-3">Contact</th>
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("customer_code")} className="font-bold">Code {sortKey === "customer_code" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-r border-slate-200 px-4 py-3">Industry</th>
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("sector")} className="font-bold">Sector {sortKey === "sector" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-slate-200 px-4 py-3">Email / Phone</th>
                  <th className="w-16 border-b border-l border-slate-200 px-3 py-3 text-center">Edit</th>
                </tr>
              </thead>
              <tbody>
                {visibleCustomers.map((customer, index) => (
                  <tr key={customer.id || `${customer.customer_code}-${index}`} className="border-b border-slate-100 transition hover:bg-sky-50/40">
                    <td className="border-r border-slate-100 px-4 py-3.5"><p className="font-bold text-slate-900">{customer.customer_name}</p>{customer.notes ? <p className="mt-1 max-w-[260px] truncate text-xs text-slate-400">{customer.notes}</p> : null}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5 text-slate-600">{customer.contact_name || "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><span className="rounded-md bg-slate-100 px-2 py-1 font-mono text-xs font-bold text-slate-700">{customer.customer_code}</span></td>
                    <td className="border-r border-slate-100 px-4 py-3.5 text-slate-600">{customer.industry || "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold capitalize ring-1 ring-inset ${sectorStyles[customer.sector] || sectorStyles.others}`}>{customer.sector}</span></td>
                    <td className="px-4 py-3.5"><p className="text-slate-700">{customer.email || "—"}</p><p className="mt-1 text-xs text-slate-400">{customer.phone || "—"}</p></td>
                    <td className="border-l border-slate-100 px-3 py-3 text-center"><a href="/customers" aria-label={`Edit ${customer.customer_name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-sky-300 hover:bg-sky-50 hover:text-sky-700">✎</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {visibleCustomers.length === 0 ? <div className="px-6 py-16 text-center"><p className="font-bold text-slate-700">No customers match these filters</p><p className="mt-1 text-sm text-slate-500">Try changing or clearing the search criteria.</p></div> : null}
        </section>
      </div>
    </main>
  );
}

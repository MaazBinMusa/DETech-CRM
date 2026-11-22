"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";

type Quotation = {
  id?: string;
  customer_name: string;
  rfq_description: string;
  rfq_date: string;
  due_date?: string | null;
  status: string;
  po_status?: string | null;
  po_amount?: number | null;
  bid_security?: number | null;
  remarks?: string | null;
};

type QuotationFilterChip = { id: string; field: "customer_name" | "rfq_description" | "status" | "po_status" | "remarks" | "rfq_date" | "due_date"; label: string; value: string };

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

function statusStyle(status: string) {
  if (status === "Won") return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  if (status === "Lost") return "bg-rose-50 text-rose-700 ring-rose-200";
  if (status === "In progress") return "bg-amber-50 text-amber-700 ring-amber-200";
  if (status === "No availability, not Quoted") return "bg-slate-100 text-slate-600 ring-slate-200";
  return "bg-sky-50 text-sky-700 ring-sky-200";
}

export default function QuotationRegisterPage() {
  const router = useRouter();
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [customer, setCustomer] = useState("all");
  const [status, setStatus] = useState("all");
  const [sortKey, setSortKey] = useState<"rfq_date" | "due_date" | "customer_name" | "po_amount">("rfq_date");
  const [sortAsc, setSortAsc] = useState(false);
  const [chips, setChips] = useState<QuotationFilterChip[]>([]);
  const [filterField, setFilterField] = useState<QuotationFilterChip["field"]>("customer_name");
  const [filterValue, setFilterValue] = useState("");

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }
      try {
        setQuotations(await apiRequest<Quotation[]>("/api/quotations", { authenticated: true }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load quotations.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [router]);

  const customers = useMemo(() => [...new Set(quotations.map((item) => item.customer_name))].sort(), [quotations]);
  const statuses = useMemo(() => [...new Set(quotations.map((item) => item.status).filter(Boolean))].sort(), [quotations]);

  const visible = useMemo(() => {
    return quotations
      .filter((item) => chips.length === 0 || chips.every((chip) => {
        if (chip.field === "customer_name") return item.customer_name.toLowerCase().includes(chip.value.toLowerCase());
        if (chip.field === "rfq_description") return item.rfq_description.toLowerCase().includes(chip.value.toLowerCase());
        if (chip.field === "status") return item.status.toLowerCase().includes(chip.value.toLowerCase());
        if (chip.field === "po_status") return item.po_status?.toLowerCase().includes(chip.value.toLowerCase()) || false;
        if (chip.field === "remarks") return item.remarks?.toLowerCase().includes(chip.value.toLowerCase()) || false;
        if (chip.field === "rfq_date") return item.rfq_date.includes(chip.value);
        if (chip.field === "due_date") return item.due_date?.includes(chip.value) || false;
        return false;
      }))
      .filter((item) => customer === "all" || item.customer_name === customer)
      .filter((item) => status === "all" || item.status === status)
      .sort((a, b) => {
        let av: string | number = "";
        let bv: string | number = "";
        if (sortKey === "po_amount") {
          av = a.po_amount || 0;
          bv = b.po_amount || 0;
        } else {
          av = a[sortKey] || "";
          bv = b[sortKey] || "";
        }
        const result = av > bv ? 1 : av < bv ? -1 : 0;
        return result * (sortAsc ? 1 : -1);
      });
  }, [quotations, chips, customer, status, sortKey, sortAsc]);

  const setSort = (key: "rfq_date" | "due_date" | "customer_name" | "po_amount") => {
    if (sortKey === key) setSortAsc((value) => !value);
    else {
      setSortKey(key);
      setSortAsc(true);
    }
  };

  const addFilterChip = () => {
    const value = filterValue.trim();
    if (!value) return;
    const labels: Record<QuotationFilterChip["field"], string> = {
      customer_name: "Customer",
      rfq_description: "RFQ",
      status: "Status",
      po_status: "P.O. status",
      remarks: "Remarks",
      rfq_date: "RFQ date",
      due_date: "Due date",
    };
    setChips((current) => [...current, { id: `${filterField}-${value}-${Date.now()}`, field: filterField, label: `${labels[filterField]}: ${value}`, value }]);
    setFilterValue("");
  };

  const removeFilterChip = (id: string) => setChips((current) => current.filter((chip) => chip.id !== id));

  const clearFilters = () => {
    setChips([]);
    setCustomer("all");
    setStatus("all");
  };

  const wonValue = quotations.filter((item) => item.status === "Won").reduce((sum, item) => sum + (item.po_amount || 0), 0);
  const openCount = quotations.filter((item) => !["Won", "Lost"].includes(item.status)).length;

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f3f6f5] text-slate-600">Loading quotation register...</main>;

  return (
    <main className="min-h-screen bg-[#f3f6f5] text-slate-900">
      <div className="mx-auto max-w-[1500px] px-4 py-6 sm:px-6 lg:px-8">
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.22em] text-emerald-700">DETech CRM / Register</p>
            <h1 className="mt-2 text-3xl font-black tracking-tight sm:text-4xl">Quotation Register</h1>
            <p className="mt-2 text-sm text-slate-500">A complete, filterable record of every RFQ and quotation.</p>
          </div>
          <div className="flex gap-2">
            <a href="/quotations" className="rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-slate-700">+ Add quotation</a>
            <a href="/dashboard" className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Dashboard</a>
          </div>
        </header>

        {error ? <p className="mb-5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">{error}</p> : null}

        <section className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[
            ["All quotations", quotations.length, "text-slate-900"],
            ["Open opportunities", openCount, "text-sky-700"],
            ["Won quotations", quotations.filter((item) => item.status === "Won").length, "text-emerald-700"],
            ["Won P.O. value", money.format(wonValue), "text-amber-700"],
          ].map(([label, value, style]) => (
            <div key={String(label)} className="rounded-xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
              <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-500">{label}</p>
              <p className={`mt-2 text-2xl font-black ${style}`}>{value}</p>
            </div>
          ))}
        </section>

        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-4">
            <div className="flex flex-col gap-3 lg:flex-row">
              <select value={filterField} onChange={(event) => setFilterField(event.target.value as QuotationFilterChip["field"])} className="select-chevron h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm font-semibold outline-none focus:border-emerald-500">
                <option value="customer_name">Customer</option>
                <option value="rfq_description">RFQ description</option>
                <option value="status">Status</option>
                <option value="po_status">P.O. status</option>
                <option value="remarks">Remarks</option>
                <option value="rfq_date">RFQ date</option>
                <option value="due_date">Due date</option>
              </select>
              <div className="flex min-w-0 flex-1 gap-2">
                <input value={filterValue} onChange={(event) => setFilterValue(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); addFilterChip(); } }} placeholder="Enter a value, then add it as a filter" className="h-11 min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-3 text-sm outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-100" />
                <button type="button" onClick={addFilterChip} className="h-11 rounded-lg bg-emerald-700 px-4 text-sm font-bold text-white hover:bg-emerald-800">Add filter</button>
              </div>
              <select value={customer} onChange={(event) => setCustomer(event.target.value)} className="select-chevron h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-500">
                <option value="all">All customers</option>{customers.map((name) => <option key={name}>{name}</option>)}
              </select>
              <select value={status} onChange={(event) => setStatus(event.target.value)} className="select-chevron h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm outline-none focus:border-emerald-500">
                <option value="all">All statuses</option>{statuses.map((name) => <option key={name}>{name}</option>)}
              </select>
            </div>
            {chips.length > 0 ? <div className="mt-3 flex flex-wrap gap-2">{chips.map((chip) => <span key={chip.id} className="inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800">{chip.label}<button type="button" onClick={() => removeFilterChip(chip.id)} aria-label={`Remove ${chip.label}`} className="text-emerald-500 hover:text-emerald-900">×</button></span>)}</div> : null}
          </div>
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <p className="text-sm text-slate-500"><span className="font-bold text-slate-900">{visible.length}</span> of {quotations.length} quotations</p>
            {(chips.length > 0 || customer !== "all" || status !== "all") ? <button onClick={clearFilters} className="text-sm font-semibold text-emerald-700 hover:text-emerald-900">Clear filters</button> : null}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[1250px] border-collapse text-left text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs uppercase tracking-[0.08em] text-slate-500">
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("customer_name")} className="font-bold">Customer {sortKey === "customer_name" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-r border-slate-200 px-4 py-3">RFQ / Description</th>
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("rfq_date")} className="font-bold">RFQ Date {sortKey === "rfq_date" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-r border-slate-200 px-4 py-3"><button onClick={() => setSort("due_date")} className="font-bold">Due Date {sortKey === "due_date" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-r border-slate-200 px-4 py-3">Status</th>
                  <th className="border-b border-r border-slate-200 px-4 py-3">P.O. Status</th>
                  <th className="border-b border-r border-slate-200 px-4 py-3 text-right"><button onClick={() => setSort("po_amount")} className="font-bold">P.O. Amount {sortKey === "po_amount" ? (sortAsc ? "↑" : "↓") : ""}</button></th>
                  <th className="border-b border-slate-200 px-4 py-3 text-right">Bid Security</th>
                  <th className="border-b border-slate-200 px-4 py-3 text-right">Edit</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((quotation, index) => (
                  <tr key={quotation.id || `${quotation.customer_name}-${quotation.rfq_date}-${index}`} className="border-b border-slate-100 transition hover:bg-emerald-50/40">
                    <td className="border-r border-slate-100 px-4 py-3.5"><p className="font-bold text-slate-900">{quotation.customer_name}</p>{quotation.remarks ? <p className="mt-1 max-w-[220px] truncate text-xs text-slate-400" title={quotation.remarks}>{quotation.remarks}</p> : null}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><p className="max-w-[300px] text-slate-700">{quotation.rfq_description}</p></td>
                    <td className="border-r border-slate-100 px-4 py-3.5 font-mono text-xs text-slate-600">{quotation.rfq_date}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5 font-mono text-xs text-slate-600">{quotation.due_date || "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5"><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${statusStyle(quotation.status)}`}>{quotation.status}</span></td>
                    <td className="border-r border-slate-100 px-4 py-3.5 text-slate-600">{quotation.po_status || "—"}</td>
                    <td className="border-r border-slate-100 px-4 py-3.5 text-right font-semibold text-slate-800">{quotation.po_amount ? money.format(quotation.po_amount) : "—"}</td>
                    <td className="px-4 py-3.5 text-right text-slate-600">{quotation.bid_security ? money.format(quotation.bid_security) : "—"}</td>
                    <td className="px-4 py-3.5 text-right"><a href={`/quotations?edit=${encodeURIComponent(quotation.id || "")}`} aria-label={`Edit quotation for ${quotation.customer_name}`} className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-slate-200 text-slate-500 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700">✎</a></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {visible.length === 0 ? <div className="px-6 py-16 text-center"><p className="font-bold text-slate-700">No quotations match these filters</p><p className="mt-1 text-sm text-slate-500">Try changing or clearing the search criteria.</p></div> : null}
        </section>
      </div>
    </main>
  );
}

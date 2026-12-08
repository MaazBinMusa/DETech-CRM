"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";
import { confirmLeaveWithUnsavedChanges, useUnsavedChanges } from "@/hooks/use-unsaved-changes";

type Customer = {
  id: string;
  customer_name: string;
  customer_code?: string;
};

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

const emptyForm = {
  customerId: "",
  rfqDescription: "",
  rfqDate: "",
  dueDate: "",
  status: "Submitted",
  poStatus: "",
  poAmount: "",
  bidSecurity: "",
  remarks: "",
};

export default function QuotationsPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [rfqs, setRfqs] = useState<Rfq[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [editingRfqId, setEditingRfqId] = useState<string | null>(null);
  const [isDirty, setIsDirty] = useState(false);

  useUnsavedChanges(isDirty);

  const loadData = async () => {
    const [customerData, rfqData] = await Promise.all([
      apiRequest<Customer[]>("/api/customers", { authenticated: true }),
      apiRequest<Rfq[]>("/api/rfqs", { authenticated: true }),
    ]);
    setCustomers(customerData);
    setRfqs(rfqData);
    return rfqData;
  };

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }

      try {
        const [customerData, rfqData] = await Promise.all([
          apiRequest<Customer[]>("/api/customers", { authenticated: true }),
          apiRequest<Rfq[]>("/api/rfqs", { authenticated: true }),
        ]);
        setCustomers(customerData);
        setRfqs(rfqData);

        const id = new URLSearchParams(window.location.search).get("edit");
        setEditingRfqId(id);
        const rfq = rfqData.find((item) => item.id === id);
        if (rfq) {
          setForm({
            customerId: rfq.customer_id,
            rfqDescription: rfq.rfq_description,
            rfqDate: rfq.rfq_date,
            dueDate: rfq.due_date || "",
            status: rfq.status,
            poStatus: rfq.po_status || "",
            poAmount: rfq.po_amount?.toString() || "",
            bidSecurity: rfq.bid_security?.toString() || "",
            remarks: rfq.remarks || "",
          });
        } else if (id) {
          setError("RFQ not found.");
          setEditingRfqId(null);
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load RFQs.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const editRfq = (rfq: Rfq) => {
    if (isDirty && !confirmLeaveWithUnsavedChanges()) return;
    setIsDirty(false);
    setEditingRfqId(rfq.id);
    setForm({
      customerId: rfq.customer_id,
      rfqDescription: rfq.rfq_description,
      rfqDate: rfq.rfq_date,
      dueDate: rfq.due_date || "",
      status: rfq.status,
      poStatus: rfq.po_status || "",
      poAmount: rfq.po_amount?.toString() || "",
      bidSecurity: rfq.bid_security?.toString() || "",
      remarks: rfq.remarks || "",
    });
    setError("");
    setMessage("");
    router.push(`/quotations?edit=${encodeURIComponent(rfq.id)}`);
  };

  const resetForm = (confirmDiscard = false) => {
    if (confirmDiscard && isDirty && !confirmLeaveWithUnsavedChanges()) return;
    setIsDirty(false);
    setEditingRfqId(null);
    setForm(emptyForm);
    router.push("/quotations");
  };

  const deleteRfq = async (rfq: Rfq) => {
    const count = rfq.quotation_count;
    const related = `${count} saved quotation ${count === 1 ? "version" : "versions"}`;
    const unsavedNote = editingRfqId === rfq.id && isDirty ? " Any unsaved changes in this form will also be discarded." : "";
    if (!window.confirm(`Delete this RFQ for ${rfq.customer_name}? This will also permanently delete ${related}.${unsavedNote}`)) return;

    setError("");
    setMessage("");
    try {
      const result = await apiRequest<{ quotation_count: number }>(`/api/rfqs/${rfq.id}`, {
        method: "DELETE",
        authenticated: true,
      });
      setRfqs((current) => current.filter((item) => item.id !== rfq.id));
      setMessage(`RFQ deleted with ${result.quotation_count} quotation ${result.quotation_count === 1 ? "version" : "versions"}.`);
      if (editingRfqId === rfq.id) {
        setIsDirty(false);
        setEditingRfqId(null);
        setForm(emptyForm);
        router.push("/quotations");
      }
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete the RFQ.");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    if (!form.customerId || !form.rfqDescription.trim() || !form.rfqDate) {
      setError("Customer, RFQ description, and RFQ date are required.");
      setSubmitting(false);
      return;
    }

    if (form.dueDate && form.dueDate < form.rfqDate) {
      setError("Due date cannot be earlier than the RFQ date.");
      setSubmitting(false);
      return;
    }

    if (form.poAmount && Number(form.poAmount) < 0) {
      setError("P.O. amount cannot be negative.");
      setSubmitting(false);
      return;
    }

    if (form.bidSecurity && Number(form.bidSecurity) < 0) {
      setError("Bid security cannot be negative.");
      setSubmitting(false);
      return;
    }

    const payload = {
      customer_id: form.customerId,
      rfq_description: form.rfqDescription.trim(),
      rfq_date: form.rfqDate,
      due_date: form.dueDate || null,
      status: form.status,
      po_status: form.poStatus.trim() || null,
      po_amount: form.poAmount ? Number(form.poAmount) : null,
      bid_security: form.bidSecurity ? Number(form.bidSecurity) : null,
      remarks: form.remarks.trim() || null,
    };

    try {
      const endpoint = editingRfqId ? `/api/rfqs/${editingRfqId}` : "/api/rfqs";
      await apiRequest<Rfq>(endpoint, {
        method: editingRfqId ? "PUT" : "POST",
        authenticated: true,
        body: JSON.stringify(payload),
      });
      setIsDirty(false);
      setMessage(editingRfqId ? "RFQ updated successfully." : "RFQ saved successfully.");
      resetForm();
      try {
        await loadData();
      } catch (refreshError) {
        setError(`RFQ saved, but the list could not be refreshed: ${refreshError instanceof Error ? refreshError.message : "please reload the page."}`);
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to save the RFQ.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-700 dark:bg-slate-950 dark:text-slate-200">Loading RFQs...</main>;
  }

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "RFQ register", href: "/quotation-register" },
          { label: editingRfqId ? "Edit RFQ" : "Add RFQ" },
        ]} />
        <header className="flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-sky-600">DETech CRM / RFQ workflow</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">{editingRfqId ? "Edit RFQ" : "Add RFQ"}</h1>
          </div>
          <a href="/dashboard" className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Dashboard</a>
        </header>

        {message ? <p role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-200">{message}</p> : null}
        {customers.length === 0 ? <p className="rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">Add a customer before creating an RFQ.</p> : null}

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.35fr)_minmax(300px,0.65fr)]">
          <form onSubmit={handleSubmit} className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="mb-6 flex items-start justify-between gap-4">
              <div><h2 className="text-xl font-bold text-slate-900 dark:text-white">{editingRfqId ? "RFQ details" : "New customer request"}</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Record the request first; generate one or more quotation versions from the RFQ register.</p></div>
              {editingRfqId ? <button type="button" onClick={() => resetForm(true)} className="text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white">Cancel edit</button> : null}
            </div>

            <div className="grid gap-4 md:grid-cols-2" onChangeCapture={() => setIsDirty(true)}>
              <label className="md:col-span-2 text-sm font-medium text-slate-700 dark:text-slate-200">Customer
                <select value={form.customerId} onChange={(event) => setForm({ ...form, customerId: event.target.value })} required disabled={!customers.length} className="select-chevron mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option value="">Select a customer</option>
                  {customers.map((customer) => <option key={customer.id} value={customer.id}>{customer.customer_name}{customer.customer_code ? ` (${customer.customer_code})` : ""}</option>)}
                </select>
              </label>

              <label className="md:col-span-2 text-sm font-medium text-slate-700 dark:text-slate-200">RFQ description
                <textarea value={form.rfqDescription} onChange={(event) => setForm({ ...form, rfqDescription: event.target.value })} rows={3} maxLength={2000} required className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>

              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Received date
                <input type="date" value={form.rfqDate} onChange={(event) => setForm({ ...form, rfqDate: event.target.value })} required className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Customer due date
                <input type="date" min={form.rfqDate || undefined} value={form.dueDate} onChange={(event) => setForm({ ...form, dueDate: event.target.value })} className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>

              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">RFQ status
                <select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })} className="select-chevron mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white">
                  <option>Submitted</option><option>In progress</option><option>Quotation Submitted</option><option>No availability, not Quoted</option><option>Won</option><option>Lost</option>
                </select>
              </label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">P.O. status
                <input value={form.poStatus} onChange={(event) => setForm({ ...form, poStatus: event.target.value })} maxLength={100} placeholder="Optional" className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">P.O. amount
                <input type="number" min="0" step="0.01" value={form.poAmount} onChange={(event) => setForm({ ...form, poAmount: event.target.value })} className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Bid security
                <input type="number" min="0" step="0.01" value={form.bidSecurity} onChange={(event) => setForm({ ...form, bidSecurity: event.target.value })} className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
              <label className="md:col-span-2 text-sm font-medium text-slate-700 dark:text-slate-200">Internal remarks
                <textarea value={form.remarks} onChange={(event) => setForm({ ...form, remarks: event.target.value })} rows={2} maxLength={2000} className="mt-2 block w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" />
              </label>
            </div>

            {error ? <p role="alert" className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p> : null}
            <button type="submit" disabled={submitting || customers.length === 0} className="mt-6 w-full rounded-xl bg-sky-700 px-4 py-3 font-semibold text-white transition hover:bg-sky-800 disabled:cursor-not-allowed disabled:opacity-60">{submitting ? "Saving..." : editingRfqId ? "Save RFQ changes" : "Save RFQ"}</button>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-3">
              <div><h2 className="text-lg font-bold text-slate-900 dark:text-white">Recent RFQs</h2><p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{rfqs.length} total</p></div>
              <a href="/quotation-register" className="text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300">View all</a>
            </div>
            {rfqs.length === 0 ? <p className="mt-5 text-sm text-slate-500 dark:text-slate-400">No RFQs have been recorded yet.</p> : (
              <div className="mt-4 space-y-3">
                {rfqs.slice(0, 7).map((rfq) => (
                  <article key={rfq.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60">
                    <div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate font-semibold text-slate-900 dark:text-white">{rfq.customer_name}</p><p className="mt-1 line-clamp-2 text-xs text-slate-500 dark:text-slate-400">{rfq.rfq_description}</p></div><span className="shrink-0 rounded-full bg-sky-100 px-2 py-1 text-[10px] font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">{rfq.quotation_count} {rfq.quotation_count === 1 ? "quote" : "quotes"}</span></div>
                    <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold"><button type="button" onClick={() => editRfq(rfq)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">Edit RFQ</button><button type="button" onClick={() => void deleteRfq(rfq)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40">Delete</button>{rfq.quotation_versions[0] ? <a href={`/quotation-versions/${rfq.quotation_versions[0].id}`} className="ml-1 text-emerald-700 hover:underline dark:text-emerald-300">Latest quote</a> : <a href={`/quotation-editor?rfq=${encodeURIComponent(rfq.id)}`} className="ml-1 text-emerald-700 hover:underline dark:text-emerald-300">Generate quote</a>}</div>
                  </article>
                ))}
              </div>
            )}
          </aside>
        </div>
      </div>
    </main>
  );
}

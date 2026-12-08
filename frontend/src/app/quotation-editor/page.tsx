"use client";

import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";
import { useUnsavedChanges } from "@/hooks/use-unsaved-changes";

type LineItem = { description: string; quantity: string; unit_price: string };
type VersionSummary = { id: string; version_number: number; quote_number: string };
type Rfq = {
  id: string;
  customer_name: string;
  customer_id: string;
  rfq_description: string;
  rfq_date: string;
  due_date?: string | null;
  quotation_count: number;
  quotation_versions: VersionSummary[];
};
type QuotationVersion = {
  id: string;
  rfq_id: string;
  quote_number: string;
  quote_date: string;
  valid_until?: string | null;
  items: Array<{ description: string; quantity: number; unit_price: number }>;
  tax_rate: number;
  terms?: string | null;
  remarks?: string | null;
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const emptyItem: LineItem = { description: "", quantity: "1", unit_price: "" };

export default function QuotationEditorPage() {
  const router = useRouter();
  const [rfq, setRfq] = useState<Rfq | null>(null);
  const [revisionOf, setRevisionOf] = useState("");
  const [items, setItems] = useState<LineItem[]>([{ ...emptyItem }]);
  const [validUntil, setValidUntil] = useState("");
  const [taxRate, setTaxRate] = useState("0");
  const [terms, setTerms] = useState("Prices are valid until the date shown. Delivery and payment terms are subject to final confirmation.");
  const [remarks, setRemarks] = useState("");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [isDirty, setIsDirty] = useState(false);

  useUnsavedChanges(isDirty);

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }

      const params = new URLSearchParams(window.location.search);
      const rfqId = params.get("rfq");
      const sourceId = params.get("revisionOf");
      if (!rfqId && !sourceId) {
        setError("Choose an RFQ before creating a quotation.");
        setLoading(false);
        return;
      }

      try {
        const [rfqData, source] = await Promise.all([
          apiRequest<Rfq[]>("/api/rfqs", { authenticated: true }),
          sourceId ? apiRequest<QuotationVersion>(`/api/quotation-versions/${sourceId}`, { authenticated: true }) : Promise.resolve(null),
        ]);
        if (rfqId && source && rfqId !== source.rfq_id) {
          setError("The selected quotation revision does not belong to this RFQ.");
          return;
        }
        const selectedRfq = rfqData.find((item) => item.id === (source?.rfq_id || rfqId));
        if (!selectedRfq) {
          setError("The RFQ for this quotation could not be found.");
          return;
        }
        setRfq(selectedRfq);
        if (source) {
          setRevisionOf(source.id);
          setItems(source.items.map((item) => ({
            description: item.description,
            quantity: String(item.quantity),
            unit_price: String(item.unit_price),
          })));
          setValidUntil(source.valid_until || "");
          setTaxRate(String(source.tax_rate));
          setTerms(source.terms || "");
          setRemarks(source.remarks || "");
        }
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load the RFQ.");
      } finally {
        setLoading(false);
      }
    };

    load();
  }, [router]);

  const subtotal = useMemo(() => items.reduce((sum, item) => {
    const quantity = Number(item.quantity) || 0;
    const price = Number(item.unit_price) || 0;
    return sum + quantity * price;
  }, 0), [items]);
  const tax = subtotal * (Number(taxRate) || 0) / 100;

  const updateItem = (index: number, patch: Partial<LineItem>) => {
    setItems((current) => current.map((item, itemIndex) => itemIndex === index ? { ...item, ...patch } : item));
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!rfq) return;
    setError("");

    const normalizedItems = items
      .map((item) => ({ description: item.description.trim(), quantity: Number(item.quantity), unit_price: Number(item.unit_price) }))
      .filter((item) => item.description);
    if (!normalizedItems.length || normalizedItems.some((item) => !Number.isFinite(item.quantity) || item.quantity <= 0 || !Number.isFinite(item.unit_price) || item.unit_price < 0)) {
      setError("Add at least one item with a description, positive quantity, and non-negative unit price.");
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        valid_until: validUntil || null,
        items: normalizedItems,
        tax_rate: Number(taxRate) || 0,
        terms: terms.trim() || null,
        remarks: remarks.trim() || null,
      };
      const endpoint = revisionOf
        ? `/api/quotation-versions/${revisionOf}/revisions`
        : `/api/rfqs/${rfq.id}/quotation-versions`;
      const saved = await apiRequest<QuotationVersion>(endpoint, {
        method: "POST",
        authenticated: true,
        body: JSON.stringify(payload),
      });
      setIsDirty(false);
      router.push(`/quotation-versions/${saved.id}`);
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Unable to save the quotation.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-200">Loading quotation editor...</main>;
  if (!rfq) return <main className="min-h-screen bg-slate-100 p-8 dark:bg-slate-950"><div className="mx-auto max-w-2xl"><PageBreadcrumbs items={[{ label: "Dashboard", href: "/dashboard" }, { label: "RFQ register", href: "/quotation-register" }, { label: "Generate quotation" }]} /><div className="mt-5 rounded-2xl bg-white p-8 dark:bg-slate-900"><p role="alert" className="text-red-700 dark:text-red-300">{error || "RFQ unavailable."}</p><a href="/quotation-register" className="mt-4 inline-block text-sm font-semibold text-sky-700 hover:underline dark:text-sky-300">Return to RFQ register</a></div></div></main>;

  return (
    <main className="min-h-screen bg-slate-100 px-5 py-8 dark:bg-slate-950 sm:px-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "RFQ register", href: "/quotation-register" },
          { label: revisionOf ? "Revise quotation" : "Generate quotation" },
        ]} />
        <header className="flex items-center justify-between gap-4">
          <div><p className="text-xs font-bold uppercase tracking-[0.2em] text-emerald-700 dark:text-emerald-400">DETech CRM / Quotation</p><h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">{revisionOf ? "Create revised quotation" : "Generate quotation"}</h1></div>
          <a href={`/quotation-register`} className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-white dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">RFQ register</a>
        </header>

        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(300px,0.7fr)]">
          <form onSubmit={submit} onChangeCapture={() => setIsDirty(true)} className="space-y-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <section className="rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70">
              <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">From RFQ</p><h2 className="mt-1 text-lg font-bold text-slate-900 dark:text-white">{rfq.customer_name}</h2></div><span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-bold text-sky-800 dark:bg-sky-900/50 dark:text-sky-200">RFQ {rfq.rfq_date}</span></div>
              <p className="mt-3 whitespace-pre-wrap text-sm text-slate-600 dark:text-slate-300">{rfq.rfq_description}</p>
              {rfq.due_date ? <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Customer due date: {rfq.due_date}</p> : null}
            </section>

            <section>
              <div className="mb-3 flex items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900 dark:text-white">Quotation items</h2><p className="text-sm text-slate-500 dark:text-slate-400">Each save creates a new, preserved version.</p></div><button type="button" onClick={() => { setIsDirty(true); setItems((current) => [...current, { ...emptyItem }]); }} className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800">Add item</button></div>
              <div className="space-y-3">
                {items.map((item, index) => {
                  const amount = (Number(item.quantity) || 0) * (Number(item.unit_price) || 0);
                  return <div key={index} className="grid gap-3 rounded-xl border border-slate-200 p-3 dark:border-slate-700 md:grid-cols-[minmax(0,1fr)_100px_140px_130px_auto]">
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Description<input value={item.description} onChange={(event) => updateItem(index, { description: event.target.value })} maxLength={500} required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Qty<input type="number" min="0.01" step="0.01" value={item.quantity} onChange={(event) => updateItem(index, { quantity: event.target.value })} required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                    <label className="text-xs font-semibold text-slate-500 dark:text-slate-400">Unit price<input type="number" min="0" step="0.01" value={item.unit_price} onChange={(event) => updateItem(index, { unit_price: event.target.value })} required className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-slate-600 dark:bg-slate-800 dark:text-white" /></label>
                    <div className="self-end pb-2 text-sm font-bold text-slate-800 dark:text-slate-100">{money.format(amount)}</div>
                    <button type="button" disabled={items.length === 1} onClick={() => { setIsDirty(true); setItems((current) => current.filter((_, itemIndex) => itemIndex !== index)); }} aria-label={`Remove item ${index + 1}`} className="self-end pb-2 text-sm text-rose-600 hover:underline disabled:opacity-30">Remove</button>
                  </div>;
                })}
              </div>
            </section>

            <div className="grid gap-4 md:grid-cols-2">
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Valid until<input type="date" min={new Date().toISOString().slice(0, 10)} value={validUntil} onChange={(event) => setValidUntil(event.target.value)} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Tax rate (%)<input type="number" min="0" max="100" step="0.01" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 md:col-span-2">Terms<textarea value={terms} onChange={(event) => setTerms(event.target.value)} maxLength={5000} rows={3} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
              <label className="text-sm font-medium text-slate-700 dark:text-slate-200 md:col-span-2">Quotation notes<textarea value={remarks} onChange={(event) => setRemarks(event.target.value)} maxLength={2000} rows={2} className="mt-2 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 dark:border-slate-700 dark:bg-slate-800 dark:text-white" /></label>
            </div>

            <div className="ml-auto max-w-sm space-y-2 border-t border-slate-200 pt-4 text-sm dark:border-slate-700">
              <div className="flex justify-between"><span className="text-slate-500">Subtotal</span><span>{money.format(subtotal)}</span></div>
              <div className="flex justify-between"><span className="text-slate-500">Tax ({Number(taxRate) || 0}%)</span><span>{money.format(tax)}</span></div>
              <div className="flex justify-between border-t border-slate-200 pt-2 text-lg font-black dark:border-slate-700"><span>Total</span><span>{money.format(subtotal + tax)}</span></div>
            </div>
            {error ? <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">{error}</p> : null}
            <button type="submit" disabled={submitting} className="w-full rounded-xl bg-emerald-700 px-4 py-3 font-semibold text-white hover:bg-emerald-800 disabled:opacity-60">{submitting ? "Saving quotation..." : revisionOf ? "Save as new version" : "Generate quotation"}</button>
          </form>

          <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-lg font-bold text-slate-900 dark:text-white">Quotation history</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{rfq.quotation_count} saved {rfq.quotation_count === 1 ? "version" : "versions"} for this RFQ.</p>
            {rfq.quotation_versions.length ? <div className="mt-4 space-y-3">{rfq.quotation_versions.map((version) => <article key={version.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60"><div className="flex justify-between gap-2"><p className="font-semibold text-slate-900 dark:text-white">Version {version.version_number}</p><span className="font-mono text-xs text-slate-500">{version.quote_number}</span></div><div className="mt-3 flex gap-4 text-xs font-semibold"><a href={`/quotation-versions/${version.id}`} className="text-emerald-700 hover:underline dark:text-emerald-300">View</a><a href={`/quotation-editor?revisionOf=${encodeURIComponent(version.id)}`} className="text-sky-700 hover:underline dark:text-sky-300">Revise</a></div></article>)}</div> : <p className="mt-4 text-sm text-slate-500 dark:text-slate-400">This RFQ has no quotation versions yet.</p>}
          </aside>
        </div>
      </div>
    </main>
  );
}

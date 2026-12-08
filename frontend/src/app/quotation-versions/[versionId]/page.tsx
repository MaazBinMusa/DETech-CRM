"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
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
  tax_rate: number;
  terms?: string | null;
  remarks?: string | null;
  rfq: { customer_name: string; rfq_description: string; rfq_date: string; due_date?: string | null };
  customer: { customer_name: string; contact_name?: string | null; email?: string | null; phone?: string | null };
};

const money = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export default function QuotationVersionPage() {
  const params = useParams<{ versionId: string }>();
  const router = useRouter();
  const [quotation, setQuotation] = useState<QuotationVersion | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }
      try {
        setQuotation(await apiRequest<QuotationVersion>(`/api/quotation-versions/${params.versionId}`, { authenticated: true }));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : "Unable to load the quotation.");
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [params.versionId, router]);

  const totals = useMemo(() => {
    const subtotal = quotation?.items.reduce((sum, item) => sum + item.quantity * item.unit_price, 0) || 0;
    const tax = subtotal * (quotation?.tax_rate || 0) / 100;
    return { subtotal, tax, total: subtotal + tax };
  }, [quotation]);

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-slate-100 text-slate-600 dark:bg-slate-950 dark:text-slate-200">Loading quotation...</main>;
  if (!quotation) return <main className="min-h-screen bg-slate-100 p-8 dark:bg-slate-950"><div className="mx-auto max-w-4xl"><PageBreadcrumbs items={[{ label: "Dashboard", href: "/dashboard" }, { label: "Quotation history", href: "/quotation-versions" }, { label: "Quotation" }]} /><div role="alert" className="mt-5 rounded-xl border border-red-200 bg-red-50 p-5 text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">{error || "Quotation not found."}<p className="mt-3"><Link href="/quotation-versions" className="font-semibold underline">Go to quotation history</Link></p></div></div></main>;

  return (
    <main className="min-h-screen bg-slate-100 px-4 py-8 dark:bg-slate-950 sm:px-8 print:bg-white print:p-0">
      <div className="print-hidden mx-auto mb-5 flex max-w-4xl flex-wrap items-center justify-between gap-3">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "RFQ register", href: "/quotation-register" },
          { label: "Quotation history", href: "/quotation-versions" },
          { label: quotation.quote_number },
        ]} />
        <div className="flex gap-2">
          <a href={`/quotation-editor?revisionOf=${encodeURIComponent(quotation.id)}`} className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">Create revision</a>
          <button type="button" onClick={() => window.print()} className="rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800">Print / Save PDF</button>
        </div>
      </div>

      <article className="mx-auto max-w-4xl border border-slate-200 bg-white px-8 py-10 shadow-sm dark:border-slate-800 dark:bg-white dark:text-slate-900 sm:px-12 print:max-w-none print:border-0 print:px-0 print:py-0 print:shadow-none">
        <header className="flex flex-col justify-between gap-6 border-b-2 border-slate-900 pb-7 sm:flex-row sm:items-start">
          <div>
            <p className="text-sm font-bold uppercase tracking-[0.24em] text-emerald-700">DETech</p>
            <h1 className="mt-2 text-4xl font-black tracking-tight text-slate-950">QUOTATION</h1>
            <p className="mt-2 text-sm text-slate-500">Prepared in response to RFQ {quotation.rfq.rfq_date}</p>
          </div>
          <div className="sm:text-right">
            <p className="font-mono text-lg font-bold text-slate-900">{quotation.quote_number}</p>
            <p className="mt-1 text-sm text-slate-600">Version {quotation.version_number}</p>
            <p className="mt-1 text-sm text-slate-600">Date: {quotation.quote_date}</p>
            {quotation.valid_until ? <p className="mt-1 text-sm text-slate-600">Valid until: {quotation.valid_until}</p> : null}
          </div>
        </header>

        <section className="grid gap-8 py-7 sm:grid-cols-2">
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">Prepared for</p><h2 className="mt-2 text-lg font-bold text-slate-950">{quotation.customer.customer_name}</h2>{quotation.customer.contact_name ? <p className="mt-1 text-sm text-slate-600">Attn: {quotation.customer.contact_name}</p> : null}{quotation.customer.email ? <p className="mt-1 text-sm text-slate-600">{quotation.customer.email}</p> : null}{quotation.customer.phone ? <p className="mt-1 text-sm text-slate-600">{quotation.customer.phone}</p> : null}</div>
          <div><p className="text-xs font-bold uppercase tracking-wider text-slate-500">RFQ reference</p><p className="mt-2 text-sm font-semibold text-slate-900">{quotation.rfq.rfq_description}</p><p className="mt-1 text-sm text-slate-600">Received: {quotation.rfq.rfq_date}</p>{quotation.rfq.due_date ? <p className="mt-1 text-sm text-slate-600">Customer due date: {quotation.rfq.due_date}</p> : null}</div>
        </section>

        <section>
          <table className="w-full border-collapse text-left text-sm">
            <thead><tr className="border-y border-slate-300 bg-slate-50 text-xs uppercase tracking-wider text-slate-600"><th className="px-3 py-3">Description</th><th className="px-3 py-3 text-right">Qty</th><th className="px-3 py-3 text-right">Unit price</th><th className="px-3 py-3 text-right">Amount</th></tr></thead>
            <tbody>{quotation.items.map((item, index) => <tr key={`${item.description}-${index}`} className="border-b border-slate-200"><td className="px-3 py-4 font-medium text-slate-900">{item.description}</td><td className="px-3 py-4 text-right text-slate-700">{item.quantity}</td><td className="px-3 py-4 text-right text-slate-700">{money.format(item.unit_price)}</td><td className="px-3 py-4 text-right font-semibold text-slate-900">{money.format(item.quantity * item.unit_price)}</td></tr>)}</tbody>
          </table>
        </section>

        <section className="ml-auto mt-5 max-w-sm space-y-2 text-sm">
          <div className="flex justify-between text-slate-600"><span>Subtotal</span><span>{money.format(totals.subtotal)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Tax ({quotation.tax_rate}%)</span><span>{money.format(totals.tax)}</span></div>
          <div className="flex justify-between border-t-2 border-slate-900 pt-3 text-lg font-black text-slate-950"><span>Total</span><span>{money.format(totals.total)}</span></div>
        </section>

        {quotation.terms ? <section className="mt-9 border-t border-slate-200 pt-5"><h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Terms and conditions</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{quotation.terms}</p></section> : null}
        {quotation.remarks ? <section className="mt-5"><h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">Notes</h2><p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">{quotation.remarks}</p></section> : null}
        <footer className="mt-12 border-t border-slate-200 pt-4 text-xs text-slate-500"><p>Quotation {quotation.quote_number} · Version {quotation.version_number}</p><p className="mt-1">This document was generated from DETech CRM. Contact us to discuss this offer.</p></footer>
      </article>
    </main>
  );
}

"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { apiRequest, getSession } from "@/lib/api";
import PageBreadcrumbs from "@/components/page-breadcrumbs";
import { confirmLeaveWithUnsavedChanges, useUnsavedChanges } from "@/hooks/use-unsaved-changes";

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

const emptyForm = {
  customerName: "",
  contactName: "",
  industry: "",
  sector: "",
  industryCode: "",
  customerIndex: "",
  email: "",
  phone: "",
  notes: "",
};

export default function CustomersPage() {
  const router = useRouter();
  const [loadingSession, setLoadingSession] = useState(true);
  const [customers, setCustomers] = useState<CustomerRow[]>([]);
  const [form, setForm] = useState(emptyForm);
  const [search, setSearch] = useState("");
  const [editingCustomerId, setEditingCustomerId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  useUnsavedChanges(isDirty);

  useEffect(() => {
    const load = async () => {
      if (!getSession()) {
        router.push("/login");
        return;
      }

      try {
        const data = await apiRequest<CustomerRow[]>("/api/customers", { authenticated: true });
        setCustomers(data);
        setLoadingSession(false);

        const url = new URL(window.location.href);
        const editId = url.searchParams.get("edit");

        if (editId) {
          const customer = data.find((item) => item.id === editId);
          if (customer) {
            setEditingCustomerId(customer.id);
            setForm({
              customerName: customer.customer_name,
              contactName: customer.contact_name || "",
              industry: customer.industry || "",
              sector: customer.sector || "others",
              industryCode: customer.customer_code.slice(0, 2),
              customerIndex: customer.customer_code.slice(2),
              email: customer.email || "",
              phone: customer.phone || "",
              notes: customer.notes || "",
            });
          }
        }
      } catch (customerError) {
        setError(customerError instanceof Error ? customerError.message : "Unable to load customers.");
        setLoadingSession(false);
      }
    };

    load();
  }, [router]);

  const fetchCustomers = async () => {
    try {
      const data = await apiRequest<CustomerRow[]>("/api/customers", { authenticated: true });
      setCustomers(data);
    } catch (customerError) {
      setError(customerError instanceof Error ? customerError.message : "Unable to load customers.");
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    if (!/^[A-Za-z]{2}$/.test(form.industryCode.trim())) {
      setError("Industry code must be exactly 2 letters.");
      setSubmitting(false);
      return;
    }

    if (!/^\d{4}$/.test(form.customerIndex.trim())) {
      setError("Customer code must be exactly 4 digits.");
      setSubmitting(false);
      return;
    }

    if (!form.sector) {
      setError("Please select the customer's sector.");
      setSubmitting(false);
      return;
    }

    if (form.phone.trim() && !/^\+?[0-9()\-\s]{7,25}$/.test(form.phone.trim())) {
      setError("Phone must contain 7-25 digits and may include +, spaces, parentheses, or hyphens.");
      setSubmitting(false);
      return;
    }

    const payload = {
      customer_name: form.customerName.trim(),
      contact_name: form.contactName.trim() || null,
      industry: form.industry.trim() || null,
      sector: form.sector,
      industry_code: form.industryCode.trim().toUpperCase(),
      customer_code: form.customerIndex.trim(),
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      notes: form.notes.trim() || null,
    };

    try {
      const endpoint = editingCustomerId ? `/api/customers/${editingCustomerId}` : "/api/customers";
      await apiRequest<CustomerRow>(endpoint, {
        method: editingCustomerId ? "PUT" : "POST",
        authenticated: true,
        body: JSON.stringify(payload),
      });
    } catch (insertError) {
      setSubmitting(false);
      setError(insertError instanceof Error ? insertError.message : "Unable to save the customer.");
      return;
    }

    setSubmitting(false);
    setIsDirty(false);
    setForm(emptyForm);
    setEditingCustomerId(null);
    setMessage(editingCustomerId ? "Customer updated successfully." : "Customer created successfully.");
    await fetchCustomers();
  };

  const editCustomer = (customer: CustomerRow) => {
    if (isDirty && !confirmLeaveWithUnsavedChanges()) return;
    setIsDirty(false);
    setEditingCustomerId(customer.id);
    setForm({
      customerName: customer.customer_name,
      contactName: customer.contact_name || "",
      industry: customer.industry || "",
      sector: customer.sector || "others",
      industryCode: customer.customer_code.slice(0, 2),
      customerIndex: customer.customer_code.slice(2),
      email: customer.email || "",
      phone: customer.phone || "",
      notes: customer.notes || "",
    });
    setError("");
    setMessage("");
  };

  const deleteCustomer = async (customer: CustomerRow) => {
    try {
      const impact = await apiRequest<{ rfq_count: number; quotation_count: number }>(`/api/customers/${customer.id}/deletion-impact`, { authenticated: true });
      const rfqLabel = `${impact.rfq_count} ${impact.rfq_count === 1 ? "RFQ" : "RFQs"}`;
      const quotationLabel = `${impact.quotation_count} ${impact.quotation_count === 1 ? "quotation version" : "quotation versions"}`;
      const unsavedNote = editingCustomerId === customer.id && isDirty ? " The unsaved changes in this form will also be discarded." : "";
      if (!window.confirm(`Delete ${customer.customer_name}? This will also permanently delete ${rfqLabel} and ${quotationLabel}.${unsavedNote}`)) return;

      const deleted = await apiRequest<{ rfq_count: number; quotation_count: number }>(`/api/customers/${customer.id}`, { method: "DELETE", authenticated: true });
      setMessage(`Customer deleted with ${deleted.rfq_count} RFQs and ${deleted.quotation_count} quotation versions.`);
      if (editingCustomerId === customer.id) {
        setIsDirty(false);
        setEditingCustomerId(null);
        setForm(emptyForm);
      }
      await fetchCustomers();
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : "Unable to delete the customer.");
    }
  };

  const filteredCustomers = customers.filter((customer) => {
    const query = search.trim().toLowerCase();
    return !query || customer.customer_name.toLowerCase().includes(query) || customer.customer_code.toLowerCase().includes(query);
  });

  if (loadingSession) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-100 dark:bg-slate-950">
        Loading...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-slate-100 px-6 py-10 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl space-y-8">
        <PageBreadcrumbs items={[
          { label: "Dashboard", href: "/dashboard" },
          { label: "Customers" },
        ]} />
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium uppercase tracking-[0.2em] text-sky-600">DETech CRM</p>
            <h1 className="mt-2 text-3xl font-bold text-slate-900 dark:text-white">Customers</h1>
          </div>
          <a
            href="/customer-directory"
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            Customer directory
          </a>
        </div>

        <div className="grid gap-8 lg:grid-cols-[1.1fr_0.9fr]">
          <form
            onSubmit={handleSubmit}
            onChangeCapture={() => setIsDirty(true)}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="mb-5 flex items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-slate-900 dark:text-white">{editingCustomerId ? "Edit customer" : "Add a customer"}</h2>
              {editingCustomerId ? <button type="button" onClick={() => { if (isDirty && !confirmLeaveWithUnsavedChanges()) return; setIsDirty(false); setEditingCustomerId(null); setForm(emptyForm); }} className="text-sm font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white">Cancel edit</button> : null}
            </div>

            <div className="grid gap-5 md:grid-cols-2">
              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Customer name
                </label>
                <input
                  value={form.customerName}
                  onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                  maxLength={200}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  required
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Contact name
                </label>
                <input
                  value={form.contactName}
                  onChange={(e) => setForm({ ...form, contactName: e.target.value })}
                  maxLength={200}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Industry
                </label>
                <input
                  value={form.industry}
                  onChange={(e) => setForm({ ...form, industry: e.target.value })}
                  maxLength={100}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Sector
                </label>
                <select
                  value={form.sector}
                  onChange={(e) => setForm({ ...form, sector: e.target.value })}
                  required
                  className="select-chevron w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  <option value="">Select sector</option>
                  <option value="public">Public</option>
                  <option value="private">Private</option>
                  <option value="defense">Defense</option>
                  <option value="others">Others</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Industry code (2 letters)
                </label>
                <input
                  value={form.industryCode}
                  onChange={(e) => setForm({ ...form, industryCode: e.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) })}
                  maxLength={2}
                  placeholder="AB"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Customer code (4 digits)
                </label>
                <input
                  value={form.customerIndex}
                  onChange={(e) => setForm({ ...form, customerIndex: e.target.value.replace(/\D/g, "").slice(0, 4) })}
                  maxLength={4}
                  placeholder="0001"
                  required
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Email
                </label>
                <input
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Phone
                </label>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  inputMode="tel"
                  pattern="^\\+?[0-9()\\-\\s]{7,25}$"
                  title="Use 7-25 digits; +, spaces, parentheses, and hyphens are allowed."
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>

              <div className="md:col-span-2">
                <label className="mb-2 block text-sm font-medium text-slate-700 dark:text-slate-200">
                  Notes
                </label>
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={4}
                  maxLength={2000}
                  className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                />
              </div>
            </div>

            {error ? (
              <p className="mt-5 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
                {error}
              </p>
            ) : null}

            {message ? (
              <p className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700 dark:border-emerald-900 dark:bg-emerald-950/40 dark:text-emerald-300">
                {message}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className="mt-6 w-full rounded-xl bg-sky-600 px-4 py-3 font-semibold text-white transition hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Saving..." : editingCustomerId ? "Save edit" : "Add customer"}
            </button>
          </form>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-lg dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-5 text-xl font-bold text-slate-900 dark:text-white">Saved customers</h2>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search by customer name or code"
              className="mb-4 w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-sky-500 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
            />

            {filteredCustomers.length === 0 ? (
              <p className="text-sm text-slate-500 dark:text-slate-400">No customers created yet.</p>
            ) : (
              <div className="space-y-3">
                {filteredCustomers.map((customer, index) => (
                  <div key={customer.id ?? `${customer.customer_code}-${index}`} className="rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/50">
                    <div className="flex items-center justify-between gap-3">
                      <p className="font-semibold text-slate-900 dark:text-white">{customer.customer_name}</p>
                      <span className="rounded bg-sky-100 px-2 py-1 text-xs font-medium text-sky-700 dark:bg-sky-900/40 dark:text-sky-200">
                        {customer.customer_code}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{customer.contact_name || "No contact name"}</p>
                    <div className="mt-3 flex gap-2">
                      <button type="button" onClick={() => editCustomer(customer)} className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-white dark:border-slate-600 dark:text-slate-200 dark:hover:bg-slate-700">Edit</button>
                      <button type="button" onClick={() => deleteCustomer(customer)} className="rounded-lg border border-rose-300 px-3 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:border-rose-900 dark:text-rose-300 dark:hover:bg-rose-950/40">Delete</button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </main>
  );
}

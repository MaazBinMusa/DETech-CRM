export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#f3f6f5] px-5 py-12 text-slate-900">
      <section className="w-full max-w-3xl rounded-3xl bg-slate-950 px-7 py-12 text-white shadow-2xl sm:px-12 sm:py-16">
        <p className="text-sm font-black uppercase tracking-[0.24em] text-emerald-300">DETech CRM</p>
        <h1 className="mt-8 max-w-xl text-4xl font-black leading-tight tracking-tight sm:text-5xl">From customer request to quotation, clearly.</h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">Keep customer records organized, track each RFQ, and create printable quotations with a complete revision history.</p>
        <a href="/login" className="mt-8 inline-flex rounded-xl bg-emerald-500 px-6 py-3 font-bold text-slate-950 transition hover:bg-emerald-400">Sign in to continue</a>
      </section>
    </main>
  );
}

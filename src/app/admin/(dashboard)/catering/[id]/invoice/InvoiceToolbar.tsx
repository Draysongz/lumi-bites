"use client";

export default function InvoiceToolbar({
  backHref,
  waHref,
}: {
  backHref: string;
  waHref: string | null;
}) {
  return (
    <div className="invoice-toolbar print:hidden flex flex-wrap items-center gap-2">
      <a
        href={backHref}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-light-outline-variant text-stone-700 font-label text-label-sm font-bold hover:bg-stone-50 transition-colors"
      >
        <span className="material-symbols-outlined text-lg">arrow_back</span>
        Back to Desk
      </a>
      {waHref ? (
        <a
          href={waHref}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-label text-label-sm font-bold transition-colors"
        >
          <span className="material-symbols-outlined text-lg">chat</span>
          Share on WhatsApp
        </a>
      ) : null}
      <button
        type="button"
        onClick={() => window.print()}
        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-brand-dark hover:bg-stone-800 text-white font-label text-label-sm font-bold transition-colors"
      >
        <span className="material-symbols-outlined text-lg">print</span>
        Print / Save PDF
      </button>
    </div>
  );
}

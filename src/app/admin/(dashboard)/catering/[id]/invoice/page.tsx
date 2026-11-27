import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { formatNaira } from "@/lib/format";
import InvoiceToolbar from "./InvoiceToolbar";

export const dynamic = "force-dynamic";

type Params = { params: Promise<{ id: string }> };

const fmtShort = (d: Date) =>
  d.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });

const fmtEvent = (d: Date) =>
  d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

const fmtTime = (d: Date) =>
  d.toLocaleTimeString("en-NG", { hour: "numeric", minute: "2-digit" });

const STATUS_PILL: Record<string, { label: string; cls: string; dot: string }> = {
  INQUIRY: { label: "Draft — Prepare Quote", cls: "bg-stone-100 text-stone-600", dot: "bg-stone-400" },
  QUOTED: { label: "70% Deposit Due", cls: "bg-amber-100 text-amber-800", dot: "bg-amber-500" },
  DEPOSIT_PAID: { label: "Deposit Received", cls: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  CONFIRMED: { label: "Confirmed & Paid", cls: "bg-emerald-100 text-emerald-800", dot: "bg-emerald-500" },
  COMPLETED: { label: "Completed — Paid in Full", cls: "bg-stone-100 text-stone-600", dot: "bg-stone-400" },
  CANCELLED: { label: "Cancelled", cls: "bg-red-100 text-red-700", dot: "bg-red-500" },
};

const GROUP_LABEL: Record<string, string> = {
  food: "Food & Sides Subtotal",
  service: "Equipment & Service Staff",
  logistics: "Thermal Transport",
};

export default async function CateringInvoicePage({ params }: Params) {
  const { id } = await params;
  const booking = await prisma.cateringBooking.findUnique({
    where: { id },
    include: {
      items: { orderBy: { sort: "asc" } },
      user: { select: { name: true, phone: true } },
    },
  });
  if (!booking) notFound();

  const suffix = booking.id.slice(-6).toUpperCase();
  const bookingRef = booking.reference ?? `CAT-${suffix}`;
  const year = booking.createdAt.getFullYear();
  const invoiceNo = `#INV-LB-${year}-${suffix}`;
  const issued = booking.createdAt;
  const due = new Date(issued.getTime() + 5 * 86400000);

  const clientName = booking.clientName ?? booking.user?.name ?? "Guest Client";
  const clientPhone = booking.clientPhone ?? booking.user?.phone ?? null;
  const headline = booking.company ?? clientName;
  const attn = booking.company && booking.clientName ? `Attn: ${booking.clientName}` : null;
  const billAddr = booking.address ?? booking.venue ?? "Lagos";

  const items = booking.items;
  const groupTotals = new Map<string, number>();
  for (const it of items) {
    const amt = it.quantity * it.unitKobo;
    groupTotals.set(it.category, (groupTotals.get(it.category) ?? 0) + amt);
  }
  const linesTotal = [...groupTotals.values()].reduce((s, v) => s + v, 0);
  const totalKobo = booking.quoteKobo ?? linesTotal;
  const depositKobo = Math.round(totalKobo * 0.7);
  const balanceKobo = totalKobo - depositKobo;

  const pill = STATUS_PILL[booking.status] ?? STATUS_PILL.INQUIRY;
  const eventDate = new Date(booking.eventDate);

  const waDigits = (clientPhone ?? "").replace(/\D/g, "").replace(/^0/, "234");
  const waHref = waDigits
    ? `https://wa.me/${waDigits}?text=${encodeURIComponent(
        `Hello ${clientName}, your Lumi's Bites catering invoice ${invoiceNo} for "${booking.eventType}" (${booking.guestCount} guests, ${fmtEvent(eventDate)}) is ${formatNaira(totalKobo)} — 70% deposit ${formatNaira(depositKobo)}.`,
      )}`
    : null;

  const groups = ["food", "service", "logistics"]
    .map((c) => ({ category: c, total: groupTotals.get(c) ?? 0 }))
    .filter((g) => g.total > 0);

  return (
    <div className="p-6 lg:p-8 space-y-4 max-w-5xl w-full mx-auto">
      <style>{`@page { size: A4; margin: 8mm; } @media print { aside, nav { display: none !important; } html, body { background: #fff !important; margin: 0 !important; padding: 0 !important; } .invoice-sheet { width: 100% !important; max-width: 100% !important; border: 0 !important; box-shadow: none !important; break-inside: avoid-page; page-break-inside: avoid; break-after: avoid-page; page-break-after: avoid; } .invoice-sheet-inner { zoom: 0.8; } .invoice-sheet-inner header { padding-bottom: 1rem !important; margin-bottom: 0 !important; } .invoice-sheet-inner td, .invoice-sheet-inner th { padding-top: 0.5rem !important; padding-bottom: 0.5rem !important; } .invoice-sheet section, .invoice-sheet header, .invoice-sheet footer, .invoice-sheet table, .invoice-sheet tr { break-inside: avoid; page-break-inside: avoid; } }`}</style>
      <InvoiceToolbar backHref="/admin/catering" waHref={waHref} />

      <div className="overflow-x-auto print:overflow-visible">
        <div className="invoice-sheet w-[800px] max-w-none mx-auto bg-white border border-light-outline-variant/60 shadow-sm overflow-hidden print:w-full print:border-0 print:shadow-none">
          {/* Top Brand Accent Bar */}
          <div className="h-2.5 w-full bg-gradient-to-r from-brand-red via-brand-red to-brand-yellow" />

          <div className="invoice-sheet-inner p-8 print:p-6 space-y-6 print:space-y-4">
            {/* HEADER: BRAND & INVOICE META */}
            <header className="flex items-start justify-between gap-6 pb-7 border-b border-light-outline-variant/50">
              <div className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-brand-red text-white flex items-center justify-center shadow-md shadow-brand-red/25">
                    <span className="material-symbols-outlined text-3xl">local_fire_department</span>
                  </div>
                  <div>
                    <h1 className="font-display font-black text-2xl tracking-tight text-brand-dark leading-none">
                      LUMI&apos;S BITES
                    </h1>
                    <p className="text-[11px] font-label font-bold text-brand-red tracking-wide mt-1">
                      Fast and yummy, good for your tummy
                    </p>
                  </div>
                </div>
                <div className="text-xs text-stone-500 space-y-0.5 leading-relaxed pt-1">
                  <p className="font-semibold text-stone-700">Lumi&apos;s Bites Culinary Kitchen HQ</p>
                  <p>Plot 14, Admiralty Way, Lekki Phase 1, Lagos</p>
                  <p>catering@lumisbites.ng • +234 800 586 4248</p>
                </div>
              </div>

              <div className="text-right space-y-2">
                <div
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full font-label text-[11px] font-extrabold uppercase tracking-wider ${pill.cls}`}
                >
                  <span className={`w-2 h-2 rounded-full ${pill.dot}`} />
                  {pill.label}
                </div>
                <h2 className="font-display text-3xl font-black text-brand-dark tracking-tight leading-none pt-1">
                  INVOICE
                </h2>
                <div className="text-xs text-stone-500 space-y-1 pt-1">
                  <p>
                    Invoice No: <span className="font-mono font-bold text-brand-dark">{invoiceNo}</span>
                  </p>
                  <p>
                    Booking Ref: <span className="font-mono font-semibold text-stone-700">#{bookingRef}</span>
                  </p>
                  <p>
                    Issued: <span className="font-semibold text-stone-700">{fmtShort(issued)}</span> • Due:{" "}
                    <span className="font-bold text-brand-red">{fmtShort(due)}</span>
                  </p>
                </div>
              </div>
            </header>

            {/* CLIENT & EVENT LOGISTICS */}
            <section className="grid grid-cols-2 gap-6 bg-light-surface-container-low rounded-2xl p-6 border border-light-outline-variant/50">
              <div className="space-y-1.5">
                <span className="text-[10px] font-label font-extrabold text-stone-400 uppercase tracking-widest block">
                  Billed To
                </span>
                <h3 className="font-display text-lg font-extrabold text-brand-dark">{headline}</h3>
                {attn && <p className="text-xs font-semibold text-stone-700">{attn}</p>}
                <p className="text-xs text-stone-500">{billAddr}</p>
                {clientPhone && <p className="text-xs text-stone-500 font-mono">{clientPhone}</p>}
              </div>

              <div className="space-y-1.5 pl-6 border-l border-light-outline-variant/50">
                <span className="text-[10px] font-label font-extrabold text-stone-400 uppercase tracking-widest block">
                  Event &amp; Delivery Schedule
                </span>
                <h3 className="font-display text-lg font-extrabold text-brand-dark">{booking.eventType}</h3>
                <div className="grid grid-cols-2 gap-y-1.5 gap-x-3 text-xs pt-0.5">
                  <div>
                    <span className="text-stone-400 block text-[10px] uppercase font-bold">Event Date</span>
                    <span className="font-semibold text-stone-800">{fmtEvent(eventDate)}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px] uppercase font-bold">Time</span>
                    <span className="font-semibold text-stone-800">{fmtTime(eventDate)}</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px] uppercase font-bold">Guest Count</span>
                    <span className="font-semibold text-stone-800">{booking.guestCount} Guests</span>
                  </div>
                  <div>
                    <span className="text-stone-400 block text-[10px] uppercase font-bold">Venue</span>
                    <span className="font-semibold text-stone-800">{booking.venue ?? "TBD"}</span>
                  </div>
                </div>
              </div>
            </section>

            {/* ITEMIZED BREAKDOWN TABLE */}
            <section className="overflow-hidden rounded-2xl border border-light-outline-variant/60">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-brand-dark text-white text-[11px] font-label font-bold uppercase tracking-wider">
                    <th className="py-3.5 px-5">Menu Item &amp; Catering Service</th>
                    <th className="py-3.5 px-4 text-center">Qty</th>
                    <th className="py-3.5 px-4 text-right">Unit Price</th>
                    <th className="py-3.5 px-5 text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-light-outline-variant/40 text-xs">
                  {items.map((it, i) => (
                    <tr key={it.id} className={i % 2 === 1 ? "bg-light-surface-container-low/50" : "bg-white"}>
                      <td className="py-4 px-5">
                        <p className="font-bold text-brand-dark text-sm">{it.label}</p>
                        {it.detail && <p className="text-stone-500 mt-0.5">{it.detail}</p>}
                      </td>
                      <td className="py-4 px-4 text-center font-mono font-bold text-stone-700">{it.quantity}</td>
                      <td className="py-4 px-4 text-right font-mono text-stone-600">{formatNaira(it.unitKobo)}</td>
                      <td className="py-4 px-5 text-right font-mono font-bold text-brand-dark text-sm">
                        {formatNaira(it.quantity * it.unitKobo)}
                      </td>
                    </tr>
                  ))}
                  {items.length === 0 && (
                    <tr className="bg-white">
                      <td colSpan={4} className="py-8 px-5 text-center text-stone-500">
                        {booking.quoteKobo
                          ? `Catering package — ${booking.eventType} (${booking.guestCount} guests)`
                          : "No line items yet — add them from the catering desk."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </section>

            {/* PAYMENT INSTRUCTIONS & TOTALS SUMMARY */}
            <section className="grid grid-cols-12 gap-6 items-start pt-1">
              <div className="col-span-7 space-y-4">
                <div className="rounded-2xl bg-brand-dark text-white p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-label font-bold text-amber-400 uppercase tracking-widest flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-sm">account_balance</span>
                      Dedicated Virtual Account Transfer
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-white/10 text-[10px] font-mono text-stone-300">
                      Auto-Verifies
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div>
                      <span className="text-[10px] text-stone-400 uppercase block">Bank Name</span>
                      <span className="text-xs font-bold text-white">Wema Bank (Paystack)</span>
                    </div>
                    <div>
                      <span className="text-[10px] text-stone-400 uppercase block">Account Name</span>
                      <span className="text-xs font-bold text-white">Lumi&apos;s Bites / {headline}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between bg-white/10 rounded-xl px-4 py-2.5 border border-white/10">
                    <div>
                      <span className="text-[10px] text-stone-300 uppercase block">Account Number</span>
                      <span className="font-mono text-xl font-black tracking-wider text-brand-yellow">
                        {booking.reference ?? "Pay link via WhatsApp"}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-[10px] text-stone-300 uppercase block">70% Deposit Amount</span>
                      <span className="font-mono text-base font-extrabold text-white">
                        {totalKobo ? formatNaira(depositKobo) : "—"}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200/80 space-y-1">
                  <span className="text-[11px] font-label font-bold text-amber-900 uppercase tracking-wide flex items-center gap-1.5">
                    <span className="material-symbols-outlined text-sm text-amber-700">skillet</span>
                    Kitchen &amp; Dietary Note
                  </span>
                  <p className="text-xs text-amber-900/90 leading-relaxed">
                    {booking.notes ??
                      "All meals cooked fresh on event day; pepper levels packed to guest preference."}
                  </p>
                </div>
              </div>

              <div className="col-span-5 bg-light-surface-container-low rounded-2xl p-5 border border-light-outline-variant/60 space-y-3">
                <div className="space-y-2 text-xs">
                  {groups.map((g) => (
                    <div key={g.category} className="flex items-center justify-between text-stone-600">
                      <span>{GROUP_LABEL[g.category] ?? g.category}</span>
                      <span className="font-mono font-semibold text-stone-800">{formatNaira(g.total)}</span>
                    </div>
                  ))}
                  {!groups.length && totalKobo > 0 && (
                    <div className="flex items-center justify-between text-stone-600">
                      <span>Catering package</span>
                      <span className="font-mono font-semibold text-stone-800">{formatNaira(totalKobo)}</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-stone-500">
                    <span>VAT (7.5% Inclusive)</span>
                    <span className="font-mono">{formatNaira(0)}</span>
                  </div>
                </div>

                <div className="pt-3 border-t border-light-outline-variant/60 flex items-baseline justify-between">
                  <span className="font-headline text-sm font-bold text-brand-dark">Total Invoice</span>
                  <span className="font-display text-2xl font-black text-brand-dark">
                    {totalKobo ? formatNaira(totalKobo) : "—"}
                  </span>
                </div>

                <div className="rounded-xl bg-brand-red/10 border border-brand-red/25 p-3.5 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-label font-extrabold text-brand-red uppercase">
                      70% Deposit Due Now
                    </span>
                    <span className="font-mono text-lg font-black text-brand-red">
                      {totalKobo ? formatNaira(depositKobo) : "—"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-stone-600">
                    <span>30% Balance on Delivery</span>
                    <span className="font-mono font-bold">
                      {totalKobo ? formatNaira(balanceKobo) : "—"}
                    </span>
                  </div>
                </div>
              </div>
            </section>

            {/* FOOTER & TERMS */}
            <footer className="pt-6 border-t border-light-outline-variant/50 flex items-end justify-between gap-6 text-[11px] text-stone-500">
              <div className="space-y-1 max-w-md">
                <p className="font-bold text-stone-700 uppercase tracking-wider text-[10px]">
                  Booking Terms &amp; Freshness Guarantee
                </p>
                <p className="leading-relaxed">
                  A 70% commitment deposit secures your event grill slot and fresh ingredient sourcing. Remaining
                  30% balance is due upon hot thermal arrival at the venue.
                </p>
              </div>

              <div className="text-right shrink-0">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
                  <span className="material-symbols-outlined text-base text-emerald-600">verified</span>
                  <span>Approved by Chef Lumi</span>
                </div>
                <p className="text-[10px] text-stone-400 mt-1.5">Thank you for booking Lumi&apos;s Bites Catering</p>
              </div>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}

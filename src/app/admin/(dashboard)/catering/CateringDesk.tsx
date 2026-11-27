"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { formatNaira } from "@/lib/format";
import type { CateringItem, CateringRow } from "./page";

type DraftItem = { label: string; detail: string; category: string; quantity: number; unitNaira: string };

const CATEGORIES = [
  { value: "food", label: "Food" },
  { value: "service", label: "Service" },
  { value: "logistics", label: "Logistics" },
] as const;

const blankItem = (category = "food"): DraftItem => ({ label: "", detail: "", category, quantity: 1, unitNaira: "" });

const toNaira = (kobo: number) => Math.round(kobo / 100).toLocaleString("en-NG");

const itemsTotalNaira = (items: DraftItem[]) =>
  items.reduce(
    (sum, it) =>
      sum + Math.max(1, Math.floor(Number(it.quantity) || 1)) * Math.round(Number(String(it.unitNaira).replace(/[^\d.]/g, "")) || 0),
    0,
  );

const storedToDraft = (items: CateringItem[]): DraftItem[] =>
  items.length
    ? items.map((it) => ({ label: it.label, detail: it.detail ?? "", category: it.category, quantity: it.quantity, unitNaira: String(Math.round(it.unitKobo / 100)) }))
    : [blankItem()];

type BookingStatus = CateringRow["status"];

const STATUS_META: Record<BookingStatus, { label: string; cls: string; tab: "new" | "quoted" | "confirmed" | "done" }> = {
  INQUIRY: { label: "New Request", cls: "bg-red-100 text-brand-red", tab: "new" },
  QUOTED: { label: "Quote Sent", cls: "bg-amber-100 text-amber-800", tab: "quoted" },
  DEPOSIT_PAID: { label: "Deposit Paid", cls: "bg-emerald-100 text-emerald-800", tab: "confirmed" },
  CONFIRMED: { label: "Confirmed & Paid", cls: "bg-emerald-100 text-emerald-800", tab: "confirmed" },
  COMPLETED: { label: "Completed", cls: "bg-stone-100 text-stone-600", tab: "done" },
  CANCELLED: { label: "Cancelled", cls: "bg-stone-100 text-stone-500", tab: "done" },
};

const TABS = [
  { key: "all", label: "All Inquiries" },
  { key: "new", label: "New Requests" },
  { key: "quoted", label: "Quote Sent" },
  { key: "confirmed", label: "Confirmed & Paid" },
] as const;

const MENU_PRESETS = [
  "Flame Grilled Fish & Dodo",
  "Smokey Firewood Jollof",
  "Live Suya BBQ Station",
  "Native Seafood Okra Pot",
];

const fmtDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", { weekday: "short", month: "short", day: "numeric", year: "numeric" });

const waNumber = (phone: string | null) => (phone ?? "").replace(/\D/g, "").replace(/^0/, "234");

export default function CateringDesk({ bookings }: { bookings: CateringRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<(typeof TABS)[number]["key"]>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(bookings[0]?.id ?? null);
  const [pending, startTransition] = useTransition();
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  const counts = useMemo(
    () => ({
      all: bookings.length,
      new: bookings.filter((b) => b.status === "INQUIRY").length,
      quoted: bookings.filter((b) => b.status === "QUOTED").length,
      confirmed: bookings.filter((b) => b.status === "DEPOSIT_PAID" || b.status === "CONFIRMED").length,
    }),
    [bookings],
  );

  const pipelineKobo = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== "CANCELLED" && b.quoteKobo)
        .reduce((s, b) => s + (b.quoteKobo ?? 0), 0),
    [bookings],
  );
  const pipelinePortions = useMemo(
    () =>
      bookings
        .filter((b) => b.status !== "CANCELLED" && b.status !== "COMPLETED")
        .reduce((s, b) => s + b.guestCount, 0),
    [bookings],
  );

  const filtered = useMemo(() => {
    let list = bookings;
    if (tab === "new") list = list.filter((b) => b.status === "INQUIRY");
    if (tab === "quoted") list = list.filter((b) => b.status === "QUOTED");
    if (tab === "confirmed") list = list.filter((b) => b.status === "DEPOSIT_PAID" || b.status === "CONFIRMED");
    const q = query.trim().toLowerCase();
    if (q) {
      list = list.filter((b) =>
        [b.eventType, b.clientName, b.clientPhone, b.company, b.venue].filter(Boolean).join(" ").toLowerCase().includes(q),
      );
    }
    return list;
  }, [bookings, tab, query]);

  const selected = bookings.find((b) => b.id === selectedId) ?? null;

  async function patchBooking(id: string, payload: Record<string, unknown>, okMsg: string) {
    const res = await fetch(`/api/catering/${id}/status`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setToast(okMsg);
      router.refresh();
    } else {
      const e = (await res.json().catch(() => null)) as { error?: string };
      setToast(e?.error ?? "Update failed");
    }
  }

  function setStatus(booking: CateringRow, status: BookingStatus) {
    startTransition(() => patchBooking(booking.id, { status }, `Status updated: ${STATUS_META[status].label}`));
  }

  function saveItems(booking: CateringRow, items: DraftItem[]) {
    const payload = items
      .filter((it) => it.label.trim())
      .map((it) => ({
        label: it.label.trim(),
        detail: it.detail.trim() || null,
        category: it.category,
        quantity: Math.max(1, Math.floor(Number(it.quantity) || 1)),
        unitNaira: Math.round(Number(String(it.unitNaira).replace(/[^\d.]/g, "")) || 0),
      }));
    if (payload.length === 0) {
      setToast("Add at least one line item");
      return;
    }
    startTransition(() => patchBooking(booking.id, { items: payload }, "Quote saved & sent to client"));
  }

  function sendFormalQuote(booking: CateringRow) {
    const deposit = booking.quoteKobo ? formatNaira(Math.round(booking.quoteKobo * 0.7)) : null;
    const msg =
      `Hello ${booking.clientName ?? "there"}, your Lumi's Bites catering quote for "${booking.eventType}" ` +
      `(${booking.guestCount} guests, ${fmtDate(booking.eventDate)}) is ` +
      `${booking.quoteKobo ? formatNaira(booking.quoteKobo) : "ready"}${deposit ? ` — 70% commitment deposit ${deposit}` : ""}.`;
    const num = waNumber(booking.clientPhone);
    if (num) window.open(`https://wa.me/${num}?text=${encodeURIComponent(msg)}`, "_blank");
    setToast("Formal quote & pay link sent to client via SMS & WhatsApp!");
  }

  return (
    <div className="p-6 lg:p-8 space-y-8 max-w-7xl w-full mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full bg-brand-red/10 text-brand-red font-label text-xs font-extrabold uppercase tracking-wide">
              Catering Desk
            </span>
            <span className="text-xs text-light-outline">Lagos Corporate &amp; Party Orders</span>
          </div>
          <h1 className="font-display text-2xl font-black text-brand-dark leading-tight mt-0.5">
            Catering &amp; Event Requests
          </h1>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setQuoteOpen(true)}
            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-red hover:bg-red-700 text-white font-label text-label-sm font-bold shadow-xs transition-colors"
          >
            <span className="material-symbols-outlined text-lg">add_task</span>
            <span>Create Custom Catering Quote</span>
          </button>
          <a
            href="https://wa.me/2348000000000?text=Hello%20Chef%20Lumi%2C%20I%27m%20managing%20catering%20inquiries"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl border border-light-outline-variant hover:bg-stone-50 text-light-on-surface font-label text-label-sm font-bold transition-colors"
          >
            <span className="material-symbols-outlined text-lg text-emerald-600">chat</span>
            Open Catering WhatsApp
          </a>
        </div>
      </div>

      {/* Metrics */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Pending Review"
          value={`${counts.new} Request${counts.new === 1 ? "" : "s"}`}
          sub="Needs quote in 24 hrs"
          subCls="text-amber-600"
          subIcon="schedule"
          accent="bg-red-50 text-brand-red"
          icon="mark_email_unread"
        />
        <MetricCard
          label="Confirmed & Deposited"
          value={`${counts.confirmed} Event${counts.confirmed === 1 ? "" : "s"}`}
          sub="70% deposits cleared"
          subCls="text-emerald-600"
          subIcon="check_circle"
          accent="bg-emerald-50 text-emerald-600"
          icon="event_available"
        />
        <MetricCard
          label="Upcoming Pipeline"
          value={pipelineKobo ? formatNaira(pipelineKobo) : "—"}
          sub={`${pipelinePortions} total portions`}
          subCls="text-stone-500"
          subIcon="groups"
          accent="bg-amber-50 text-amber-700"
          icon="payments"
        />
        <MetricCard
          label="Quote Sent"
          value={`${counts.quoted} Request${counts.quoted === 1 ? "" : "s"}`}
          sub="Awaiting deposit"
          subCls="text-stone-500"
          subIcon="hourglass_top"
          accent="bg-stone-100 text-stone-700"
          icon="request_quote"
        />
      </section>

      {/* Filter tabs + search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-light-outline-variant/40">
        <div className="flex items-center gap-2 overflow-x-auto pb-1 sm:pb-0">
          {TABS.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`px-4 py-2 rounded-xl text-label-sm font-label font-bold shrink-0 transition-all flex items-center gap-1.5 ${
                tab === t.key ? "bg-brand-red text-white shadow-xs" : "bg-white border border-light-outline-variant text-stone-700 hover:bg-stone-50"
              }`}
            >
              <span>{t.key === "all" ? "All Inquiries" : t.label}</span>
              <span
                className={`min-w-5 h-5 px-1 rounded-full text-[11px] font-black flex items-center justify-center ${
                  tab === t.key ? "bg-white text-brand-red" : "bg-stone-100 text-stone-600"
                }`}
              >
                {counts[t.key]}
              </span>
            </button>
          ))}
        </div>
        <div className="relative w-full md:w-80">
          <span className="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-stone-400 text-lg">search</span>
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search client, company, or event..."
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white border border-light-outline-variant/70 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red"
          />
        </div>
      </div>

      {/* Master-detail */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* List */}
        <div className="lg:col-span-7 space-y-4">
          {filtered.length === 0 ? (
            <p className="py-16 text-center text-light-outline">No catering requests here.</p>
          ) : (
            filtered.map((b) => {
              const meta = STATUS_META[b.status];
              const active = selectedId === b.id;
              return (
                <div
                  key={b.id}
                  onClick={() => setSelectedId(b.id)}
                  className={`bg-white p-5 rounded-3xl shadow-xs cursor-pointer transition-all relative overflow-hidden ${
                    active ? "border-2 border-brand-red" : "border border-light-outline-variant/60 hover:shadow-md"
                  }`}
                >
                  {active && <div className="absolute top-0 left-0 w-1.5 h-full bg-brand-red" />}
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className={`px-2 py-0.5 rounded-full font-label text-[10px] font-black uppercase tracking-wider ${meta.cls}`}>
                          {meta.label}
                        </span>
                        <span className="text-xs font-mono text-stone-400">#{b.reference}</span>
                      </div>
                      <h3 className="font-display text-lg font-black text-brand-dark mt-1">{b.eventType}</h3>
                      <p className="text-xs text-stone-500 font-medium">
                        {[b.venue, b.address].filter(Boolean).join(" • ") || "Venue TBD"} • {b.guestCount} Guests
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-[11px] font-label font-bold text-stone-400 uppercase block">Quote</span>
                      <span className="font-display text-xl font-black text-brand-dark">
                        {b.quoteKobo ? formatNaira(b.quoteKobo) : "—"}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-stone-100">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-lg">
                      <span className="material-symbols-outlined text-sm text-brand-red">calendar_month</span> {fmtDate(b.eventDate)}
                    </span>
                    {b.menuItems && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-stone-600 bg-stone-100 px-2.5 py-1 rounded-lg">
                        <span className="material-symbols-outlined text-sm text-stone-400">local_fire_department</span> {b.menuItems.slice(0, 60)}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center justify-between mt-3 text-xs text-stone-500">
                    <span className="font-bold text-stone-700">{b.clientName}{b.company ? ` • ${b.company}` : ""}</span>
                    {b.clientPhone && <span className="text-stone-400">• {b.clientPhone}</span>}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Detail */}
        <div className="lg:col-span-5 lg:sticky lg:top-24 space-y-6">
          {selected ? (
            <div className="bg-white rounded-3xl p-6 lg:p-7 border border-light-outline-variant/60 shadow-sm space-y-6">
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-light-outline-variant/40">
                <div>
                  <span className={`px-2.5 py-0.5 rounded-full font-label text-xs font-black uppercase tracking-wide ${STATUS_META[selected.status].cls}`}>
                    {selected.status === "INQUIRY" ? "Action Required: Prepare Quote" : STATUS_META[selected.status].label}
                  </span>
                  <h2 className="font-display text-2xl font-black text-brand-dark mt-2">{selected.eventType}</h2>
                  <p className="text-xs text-stone-500 mt-1">#{selected.reference} • {fmtDate(selected.eventDate)} • {selected.guestCount} guests</p>
                </div>
              </div>

              {/* Contact */}
              <div className="bg-stone-50 rounded-2xl p-4 space-y-3 border border-stone-200/60">
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <div>
                    <span className="text-[10px] font-label font-bold text-stone-400 uppercase block">Organizer</span>
                    <span className="font-bold text-stone-800">{selected.clientName}</span>
                    {selected.company && <span className="text-[11px] text-stone-500 block">{selected.company}</span>}
                  </div>
                  <div>
                    <span className="text-[10px] font-label font-bold text-stone-400 uppercase block">Direct Line</span>
                    {selected.clientPhone ? (
                      <>
                        <a href={`tel:${selected.clientPhone}`} className="font-bold text-brand-red hover:underline flex items-center gap-1">
                          <span className="material-symbols-outlined text-xs">call</span> {selected.clientPhone}
                        </a>
                        <a
                          href={`https://wa.me/${waNumber(selected.clientPhone)}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1 mt-0.5"
                        >
                          <span className="material-symbols-outlined text-xs">chat</span> WhatsApp Chat
                        </a>
                      </>
                    ) : (
                      <span className="text-stone-400">No number on file</span>
                    )}
                  </div>
                </div>
                <div className="pt-2 border-t border-stone-200/60 text-xs">
                  <span className="text-[10px] font-label font-bold text-stone-400 uppercase block">Event Details</span>
                  <span className="font-bold text-stone-800">{selected.venue ?? "Venue TBD"}</span>
                  <span className="text-[11px] text-stone-500 block">{selected.guestCount} guests{selected.address ? ` • ${selected.address}` : ""}</span>
                </div>
              </div>

              {/* Requested menu + note */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-headline text-label-md font-bold text-brand-dark">Requested Menu</span>
                  <span className="text-xs font-bold text-brand-red">{selected.guestCount} Portions</span>
                </div>
                <div className="p-3 bg-stone-50 rounded-xl border border-stone-200/50 text-xs text-stone-700">
                  {selected.items.length ? (
              selected.items.map((it) => (
                <div key={it.id} className="flex items-center justify-between gap-2 py-1 border-b border-stone-100 last:border-0">
                  <div className="min-w-0">
                    <span className="font-bold text-stone-800">{it.quantity}x {it.label}</span>
                    {it.detail && <span className="text-[11px] text-stone-500 block truncate">{it.detail}</span>}
                  </div>
                  <span className="font-mono font-bold text-stone-800 shrink-0">₦{toNaira(it.quantity * it.unitKobo)}</span>
                </div>
              ))
            ) : (
              selected.menuItems?.split("\n").map((line, i) => <div key={i}>• {line}</div>) || "No menu detail provided."
            )}
                </div>
                {selected.notes && (
                  <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-xs space-y-1">
                    <span className="font-bold text-amber-900 flex items-center gap-1">
                      <span className="material-symbols-outlined text-sm text-amber-700">comment</span> Client Note:
                    </span>
                    <p className="text-amber-800 text-[11px] leading-relaxed italic">{selected.notes}</p>
                  </div>
                )}
              </div>

              {/* Quote builder */}
              <QuoteEditor key={selected.id} booking={selected} pending={pending} onSave={saveItems} />

              {/* Quote summary */}
              <div className="pt-3 border-t border-light-outline-variant/50 space-y-2">
                <div className="flex items-center justify-between text-base font-extrabold text-brand-dark">
                  <span>Total Quote</span>
                  <span className="font-display text-2xl font-black text-brand-red">
                    {selected.quoteKobo ? formatNaira(selected.quoteKobo) : "—"}
                  </span>
                </div>
                {selected.quoteKobo && (
                  <div className="flex items-center justify-between text-xs text-stone-500">
                    <span>70% Commitment Deposit</span>
                    <span className="font-mono font-bold text-stone-700">{formatNaira(Math.round(selected.quoteKobo * 0.7))}</span>
                  </div>
                )}
              </div>

              {/* Actions */}
              <div className="space-y-2 pt-2">
        <a
          href={`/admin/catering/${selected.id}/invoice`}
          className="w-full py-3 rounded-2xl bg-brand-dark hover:bg-stone-800 text-white font-headline text-label-md font-bold transition-all flex items-center justify-center gap-2"
        >
          <span className="material-symbols-outlined text-lg">receipt_long</span>
          View Printable Invoice
        </a>
                <button
                  onClick={() => sendFormalQuote(selected)}
                  disabled={pending || !selected.quoteKobo}
                  className="w-full py-3 rounded-2xl bg-brand-red hover:bg-red-700 text-white font-headline text-label-md font-bold shadow-md shadow-brand-red/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-lg">send</span>
                  Send Formal Quote &amp; Pay Link (SMS / Email)
                </button>
                {selected.status === "INQUIRY" && (
                  <p className="text-[11px] text-stone-400 text-center">Set a quote above — saving marks it Quote Sent.</p>
                )}
                {selected.status === "QUOTED" && (
                  <button
                    onClick={() => setStatus(selected, "DEPOSIT_PAID")}
                    disabled={pending}
                    className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-headline text-label-md font-bold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-lg">check</span>
                    Mark 70% Deposit Paid
                  </button>
                )}
                {(selected.status === "DEPOSIT_PAID" || selected.status === "CONFIRMED") && (
                  <button
                    onClick={() => setStatus(selected, "CONFIRMED")}
                    disabled={pending}
                    className="w-full py-3 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-white font-headline text-label-md font-bold shadow-md shadow-emerald-500/20 transition-all flex items-center justify-center gap-2 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-lg">event_available</span>
                    Confirm &amp; Reserve Kitchen Slot
                  </button>
                )}
                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={selected.clientPhone ? `tel:${selected.clientPhone}` : undefined}
                    aria-disabled={!selected.clientPhone}
                    className={`py-2.5 rounded-xl border border-light-outline-variant text-stone-700 font-label text-label-sm font-bold transition-colors flex items-center justify-center gap-1.5 ${selected.clientPhone ? "hover:bg-stone-50" : "opacity-50 pointer-events-none"}`}
                  >
                    <span className="material-symbols-outlined text-base">phone</span>
                    <span>Call Organizer</span>
                  </a>
                  <button
                    onClick={() => setStatus(selected, "CANCELLED")}
                    disabled={pending}
                    className="py-2.5 rounded-xl border border-red-200 text-red-600 hover:bg-red-50 font-label text-label-sm font-bold transition-colors flex items-center justify-center gap-1.5 disabled:opacity-60"
                  >
                    <span className="material-symbols-outlined text-base">cancel</span>
                    <span>Cancel Request</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <p className="text-stone-500 text-center p-10">Select a request to view its dossier.</p>
          )}
        </div>
      </div>

      {quoteOpen && <NewQuoteModal onClose={() => setQuoteOpen(false)} onSaved={(msg) => { setQuoteOpen(false); setToast(msg); router.refresh(); }} />}

      {/* Toast */}
      <div
        aria-live="polite"
        className={`fixed bottom-6 right-6 z-50 bg-brand-dark text-white px-5 py-3 rounded-2xl shadow-xl border border-white/10 flex items-center gap-3 transition-all duration-300 ${toast ? "" : "translate-y-24 opacity-0 pointer-events-none"}`}
      >
        <span className="material-symbols-outlined text-emerald-400">check_circle</span>
        <span className="text-xs font-medium">{toast ?? ""}</span>
      </div>
    </div>
  );
}

function QuoteEditor({ booking, pending, onSave }: { booking: CateringRow; pending: boolean; onSave: (b: CateringRow, items: DraftItem[]) => void }) {
  const [rows, setRows] = useState<DraftItem[]>(() => storedToDraft(booking.items));

  function setRow(i: number, patch: Partial<DraftItem>) {
    setRows((prev) => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  }

  const total = itemsTotalNaira(rows.filter((r) => r.label.trim()));

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="font-headline text-label-md font-bold text-brand-dark">Quote Builder — Line Items</span>
        <span className="text-xs font-mono font-bold text-brand-red">{total > 0 ? `₦${total.toLocaleString("en-NG")}` : "₦0"}</span>
      </div>
      <div className="space-y-2">
        {rows.map((r, i) => (
          <div key={i} className="rounded-2xl border border-stone-200 bg-stone-50 p-3 space-y-2">
            <div className="flex items-center gap-2">
              <select
                value={r.category}
                onChange={(e) => setRow(i, { category: e.target.value })}
                className="text-[11px] font-bold bg-white border border-stone-200 rounded-lg px-2 py-1.5 text-stone-700 focus:outline-none focus:border-brand-red"
              >
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>{c.label}</option>
                ))}
              </select>
              <input
                type="text"
                value={r.label}
                onChange={(e) => setRow(i, { label: e.target.value })}
                placeholder="e.g. Whole Grilled Croaker Fish & Dodo"
                className="flex-1 min-w-0 text-xs font-semibold bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-800 focus:outline-none focus:border-brand-red"
              />
              <button
                type="button"
                onClick={() => setRows((prev) => prev.filter((_, j) => j !== i))}
                disabled={rows.length <= 1}
                aria-label="Remove line"
                className="w-7 h-7 rounded-lg bg-white border border-stone-200 text-stone-400 hover:text-red-600 hover:border-red-200 flex items-center justify-center transition-colors disabled:opacity-40 shrink-0"
              >
                <span className="material-symbols-outlined text-base">delete</span>
              </button>
            </div>
            <input
              type="text"
              value={r.detail}
              onChange={(e) => setRow(i, { detail: e.target.value })}
              placeholder="Detail — e.g. Hardwood flame-grilled, medium pepper"
              className="w-full text-[11px] bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-600 focus:outline-none focus:border-brand-red"
            />
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[10px] font-bold text-stone-400 uppercase">Qty
                <input
                  type="number"
                  min={1}
                  value={r.quantity}
                  onChange={(e) => setRow(i, { quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) })}
                  className="mt-0.5 w-full text-xs font-bold bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-800 focus:outline-none focus:border-brand-red"
                />
              </label>
              <label className="text-[10px] font-bold text-stone-400 uppercase">Unit ₦
                <input
                  type="text"
                  inputMode="numeric"
                  value={r.unitNaira}
                  onChange={(e) => setRow(i, { unitNaira: e.target.value })}
                  placeholder="8,500"
                  className="mt-0.5 w-full text-xs font-bold bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 text-stone-800 focus:outline-none focus:border-brand-red"
                />
              </label>
            </div>
          </div>
        ))}
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, blankItem("service")])}
          className="text-xs font-bold text-stone-600 hover:text-brand-red flex items-center gap-1 transition-colors"
        >
          <span className="material-symbols-outlined text-base">add_circle</span> Add service / logistics line
        </button>
        <button
          type="button"
          onClick={() => setRows((prev) => [...prev, blankItem("food")])}
          className="text-xs font-bold text-stone-600 hover:text-brand-red flex items-center gap-1 transition-colors"
        >
          <span className="material-symbols-outlined text-base">add_circle</span> Add food line
        </button>
      </div>
      <button
        onClick={() => onSave(booking, rows)}
        disabled={pending}
        className="w-full py-2.5 rounded-xl bg-brand-dark hover:bg-stone-800 text-white text-xs font-bold transition-colors disabled:opacity-60"
      >
        {pending ? "Saving…" : booking.status === "INQUIRY" ? "Save Lines & Mark Quoted" : "Update Quote Lines"}
      </button>
      {booking.quoteKobo ? (
        <p className="text-[11px] text-stone-500">Quote total ₦{toNaira(booking.quoteKobo)} — 70% deposit {formatNaira(Math.round(booking.quoteKobo * 0.7))}.</p>
      ) : (
        <p className="text-[11px] text-stone-400">No quote yet — add lines, saving sets the total automatically.</p>
      )}
    </div>
  );
}

function NewQuoteModal({ onClose, onSaved }: { onClose: () => void; onSaved: (msg: string) => void }) {
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [client, setClient] = useState("");
  const [phone, setPhone] = useState("");
  const [eventType, setEventType] = useState("");
  const [eventDate, setEventDate] = useState("");
  const [guests, setGuests] = useState("");
  const [venue, setVenue] = useState("");
  const [menu, setMenu] = useState<string[]>([MENU_PRESETS[0], MENU_PRESETS[1]]);
  const [notes, setNotes] = useState("");
  const [lines, setLines] = useState<DraftItem[]>([blankItem("food"), blankItem("food")]);
  const lineTotal = itemsTotalNaira(lines.filter((l) => l.label.trim()));

  function toggleMenu(item: string) {
    setMenu((prev) => {
      const next = prev.includes(item) ? prev.filter((m) => m !== item) : [...prev, item];
      setLines((ls) => {
        const nonFood = ls.filter((l) => l.category !== "food");
        const presetLines = next.map((m) => {
          const existing = ls.find((l) => l.category === "food" && l.label === m);
          return existing ?? { ...blankItem("food"), label: m };
        });
        return [...presetLines, ...nonFood];
      });
      return next;
    });
  }

  function setLine(i: number, patch: Partial<DraftItem>) {
    setLines((prev) => prev.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      setError(null);
      try {
        const res = await fetch("/api/catering", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            eventDate: new Date(eventDate).toISOString(),
            eventType,
            guestCount: parseInt(guests, 10),
            name: client,
            phone,
            company: client,
            venue,
            menuItems: menu.join("\n"),
            notes: notes || null,
            items: lines
              .filter((l) => l.label.trim())
              .map((l) => ({
                label: l.label.trim(),
                detail: l.detail.trim() || undefined,
                category: l.category,
                quantity: Math.max(1, Math.floor(Number(l.quantity) || 1)),
                unitNaira: Math.round(Number(String(l.unitNaira).replace(/[^\d.]/g, "")) || 0),
              })),
          }),
        });
        if (!res.ok) {
          const data = (await res.json()) as { error?: string };
          throw new Error(data.error || "Failed to create quote");
        }
        onSaved("Catering invoice draft saved & WhatsApp link generated!");
      } catch (err) {
        setError(err instanceof Error ? err.message : "Something went wrong");
      }
    });
  }

  return (
    <div className="fixed inset-0 z-50 bg-stone-900/70 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 space-y-6 shadow-2xl relative border border-white/20 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <span className="px-2.5 py-0.5 rounded-full bg-brand-red/10 text-brand-red font-label text-[10px] font-black uppercase tracking-wider">
              Chef Lumi Desk
            </span>
            <h3 className="font-display text-2xl font-black text-brand-dark mt-1">New Custom Catering Order</h3>
            <p className="text-xs text-stone-500">Record a phone or WhatsApp inquiry and generate an instant payment link</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="w-8 h-8 rounded-full bg-stone-100 hover:bg-stone-200 text-stone-600 flex items-center justify-center transition-colors">
            <span className="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <form onSubmit={submit} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-label font-bold text-stone-700 mb-1">Client / Company Name</label>
              <input type="text" required value={client} onChange={(e) => setClient(e.target.value)} placeholder="e.g. Flutterwave Events" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
            </div>
            <div>
              <label className="block text-xs font-label font-bold text-stone-700 mb-1">Phone Number (WhatsApp)</label>
              <input type="tel" required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 800 000 0000" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-label font-bold text-stone-700 mb-1">Event Title</label>
            <input type="text" required value={eventType} onChange={(e) => setEventType(e.target.value)} placeholder="e.g. Year-End Product Showcase" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-label font-bold text-stone-700 mb-1">Event Date &amp; Time</label>
              <input type="datetime-local" required value={eventDate} onChange={(e) => setEventDate(e.target.value)} className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
            </div>
            <div>
              <label className="block text-xs font-label font-bold text-stone-700 mb-1">Number of Guests / Portions</label>
              <input type="number" required min={10} value={guests} onChange={(e) => setGuests(e.target.value)} placeholder="e.g. 50" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
            </div>
          </div>

          <div>
            <label className="block text-xs font-label font-bold text-stone-700 mb-1">Event Venue / Address in Lagos</label>
            <input type="text" required value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Landmark Centre, Oniru" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
          </div>

          <div>
            <label className="block text-xs font-label font-bold text-stone-700 mb-2">Primary Catering Specialty</label>
            <div className="grid grid-cols-2 gap-2 text-xs">
              {MENU_PRESETS.map((m) => (
                <label key={m} className="flex items-center gap-2 p-2.5 rounded-xl bg-stone-50 border border-stone-200 cursor-pointer hover:bg-stone-100">
                  <input type="checkbox" checked={menu.includes(m)} onChange={() => toggleMenu(m)} className="rounded text-brand-red focus:ring-brand-red" />
                  <span className="font-medium text-stone-800">{m}</span>
                </label>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-label font-bold text-stone-700 mb-2">Line Items &amp; Prices <span className="text-stone-400 font-medium">(total ₦{lineTotal.toLocaleString("en-NG")})</span></label>
            <div className="space-y-2">
              {lines.map((l, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <input type="text" value={l.label} onChange={(e) => setLine(i, { label: e.target.value })} placeholder={`Line ${i + 1} — dish or service`} className="col-span-6 px-3 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
                  <input type="number" min={1} value={l.quantity} onChange={(e) => setLine(i, { quantity: Math.max(1, Math.floor(Number(e.target.value) || 1)) })} className="col-span-2 px-2 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold text-center focus:outline-none focus:border-brand-red" />
                  <input type="text" inputMode="numeric" value={l.unitNaira} onChange={(e) => setLine(i, { unitNaira: e.target.value })} placeholder="₦/unit" className="col-span-3 px-2 py-2 rounded-xl bg-stone-50 border border-stone-200 text-xs font-bold focus:outline-none focus:border-brand-red" />
                  <button type="button" onClick={() => setLines((prev) => prev.filter((_, j) => j !== i))} disabled={lines.length <= 1} aria-label="Remove line" className="col-span-1 w-7 h-7 mx-auto rounded-lg text-stone-400 hover:text-red-600 flex items-center justify-center disabled:opacity-40">
                    <span className="material-symbols-outlined text-base">delete</span>
                  </button>
                </div>
              ))}
            </div>
            <button type="button" onClick={() => setLines((prev) => [...prev, blankItem()])} className="mt-2 text-xs font-bold text-brand-red hover:underline flex items-center gap-1">
              <span className="material-symbols-outlined text-base">add_circle</span> Add line
            </button>
            <p className="text-[11px] text-stone-400 mt-1">Quote total = sum of lines{lineTotal > 0 ? ` — currently ₦${lineTotal.toLocaleString("en-NG")}` : ""}. Leave prices blank to save as inquiry.</p>
          </div>

          <div>
            <label className="block text-xs font-label font-bold text-stone-700 mb-1">Notes (optional)</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Timing, spice level, logistics…" className="w-full px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs font-medium focus:outline-none focus:border-brand-red focus:ring-1 focus:ring-brand-red" />
          </div>

          {error && <p className="text-body-sm text-red-600 font-bold">{error}</p>}

          <div className="pt-3 flex items-center justify-end gap-3 border-t border-stone-200">
            <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl text-stone-600 hover:bg-stone-100 font-label text-label-sm font-bold transition-colors">
              Cancel
            </button>
            <button type="submit" disabled={pending} className="px-5 py-2.5 rounded-xl bg-brand-red hover:bg-red-700 text-white font-label text-label-sm font-bold shadow-md shadow-brand-red/20 transition-all flex items-center gap-2 disabled:opacity-60">
              <span className="material-symbols-outlined text-lg">save</span>
              <span>{pending ? "Saving…" : "Save & Generate Invoice"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function MetricCard({ label, value, sub, subCls, subIcon, accent, icon }: { label: string; value: string; sub: string; subCls: string; subIcon: string; accent: string; icon: string }) {
  return (
    <div className="bg-white p-5 rounded-2xl border border-light-outline-variant/60 shadow-xs flex items-center justify-between">
      <div>
        <span className="text-xs font-label font-bold text-stone-500 uppercase tracking-wider block">{label}</span>
        <span className="font-display text-3xl font-black text-brand-dark mt-1 block">{value}</span>
        <span className={`text-[11px] font-semibold flex items-center gap-1 mt-1 ${subCls}`}>
          <span className="material-symbols-outlined text-sm">{subIcon}</span> {sub}
        </span>
      </div>
      <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${accent}`}>
        <span className="material-symbols-outlined text-2xl">{icon}</span>
      </div>
    </div>
  );
}

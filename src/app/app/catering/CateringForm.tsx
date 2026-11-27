"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

const EVENT_TYPES = [
  { value: "Corporate Lunch", icon: "corporate_fare" },
  { value: "Wedding / Reception", icon: "celebration" },
  { value: "Birthday Feast", icon: "cake" },
  { value: "Private Dinner", icon: "restaurant" },
] as const;

const SERVING_TIMES = [
  { label: "12:30 PM (Executive Lunch)", time: "12:30" },
  { label: "1:00 PM (Afternoon)", time: "13:00" },
  { label: "4:00 PM (Sundowner BBQ)", time: "16:00" },
  { label: "8:00 PM (Evening Reception)", time: "20:00" },
] as const;

const ZONES = [
  { label: "Victoria Island (₦67,500 Van Dispatch)", value: 67500 },
  { label: "Lekki Phase 1 (₦45,000 Van Dispatch)", value: 45000 },
  { label: "Ikoyi / Banana Island (₦75,000 Van Dispatch)", value: 75000 },
  { label: "Ikeja GRA / Mainland (₦85,000 Van Dispatch)", value: 85000 },
] as const;

const DISHES = [
  {
    name: "Whole Grilled Croaker & Dodo",
    desc: "Hardwood flame-grilled, thermal foil wrapped",
    price: 8500,
    perGuest: true,
    image: "/images/img1.jpg",
  },
  {
    name: "Firewood Smokey Jollof + Beef Suya",
    desc: "Party jollof, tender suya skewers & plantain",
    price: 7500,
    perGuest: true,
    image: "/images/suya.jpg",
  },
  {
    name: "Native Egusi & Poundo",
    desc: "Rich melon seed soup with assorted meat",
    price: 9500,
    perGuest: true,
    image: "/images/egusi.jpg",
  },
  {
    name: "Live Chafing Setup & 2 Servers",
    desc: "Heated chafing inserts, cutlery & 2 staff",
    price: 85000,
    perGuest: false,
    image: null,
  },
] as const;

const SPICES = [
  "Mild for Mixed / International Guests",
  "Lumi's Signature Hot",
  "Extra Pepper Sauce on the Side",
] as const;

const inputCls =
  "w-full px-4 py-2.5 rounded-xl bg-white border border-light-outline-variant text-sm focus:outline-none focus-visible:ring-2 focus-visible:ring-light-primary focus:border-light-primary";

export default function CateringForm() {
  const [eventType, setEventType] = useState<string>("Corporate Lunch");
  const [organizer, setOrganizer] = useState("");
  const [eventTitle, setEventTitle] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [date, setDate] = useState("2026-12-04");
  const [serving, setServing] = useState<string>(SERVING_TIMES[1].time);
  const [guests, setGuests] = useState(65);
  const [zone, setZone] = useState<number>(ZONES[0].value);
  const [venue, setVenue] = useState("");
  const [checked, setChecked] = useState<boolean[]>([true, true, false, true]);
  const [spice, setSpice] = useState<string>(SPICES[0]);
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [bookingRef, setBookingRef] = useState<string | null>(null);

  const lines = useMemo(() => {
    const rows: { name: string; total: number }[] = [];
    checked.forEach((on, i) => {
      if (!on) return;
      const d = DISHES[i];
      // Same half-portion split as the design mock: per-guest dishes share plates.
      const total = d.perGuest ? Math.round(d.price * guests * 0.5) : d.price;
      rows.push({ name: d.name, total });
    });
    return rows;
  }, [checked, guests]);

  const subtotal = lines.reduce((s, l) => s + l.total, 0);
  const total = subtotal + zone;
  const deposit = Math.round(total * 0.7);

  function toggleDish(i: number) {
    setChecked((prev) => prev.map((v, j) => (j === i ? !v : v)));
  }

  function resetForm() {
    setOrganizer("");
    setEventTitle("");
    setPhone("");
    setEmail("");
    setVenue("");
    setNotes("");
    setGuests(65);
    setEventType("Corporate Lunch");
    setBookingRef(null);
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const time = SERVING_TIMES.find((s) => s.time === serving)?.time ?? "13:00";
      const eventDate = new Date(`${date}T${time}:00`).toISOString();
      const menuItems = lines.map((l) => l.name).join("\n");
      const fullNotes = [`Spice: ${spice}`, email ? `Email: ${email}` : null, notes.trim() || null]
        .filter(Boolean)
        .join(" | ");
      const res = await fetch("/api/catering", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          eventDate,
          eventType: eventTitle.trim() || eventType,
          guestCount: guests,
          name: organizer.trim(),
          phone: phone.trim(),
          company: organizer.trim(),
          venue: venue.trim(),
          address: venue.trim(),
          menuItems: menuItems || null,
          notes: fullNotes || null,
        }),
      });
      const data = (await res.json().catch(() => null)) as { booking?: { id: string; reference?: string | null }; error?: string } | null;
      if (!res.ok) throw new Error(data?.error ?? "Request failed");
      const b = data?.booking;
      setBookingRef(b?.reference ?? (b ? `CAT-${b.id.slice(-6).toUpperCase()}` : "received"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <>
      {/* HERO BANNER */}
      <section className="bg-brand-dark text-white rounded-2xl lg:rounded-3xl p-6 lg:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="max-w-2xl space-y-3">
          <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-yellow/20 text-brand-yellow font-label text-label-sm font-bold tracking-wider uppercase">
            <span className="material-symbols-outlined text-sm">outdoor_grill</span>
            Lumi&apos;s Bites Event Catering
          </span>
          <h1 className="font-display text-2xl lg:text-4xl font-extrabold text-white leading-tight">
            Book Fresh Hardwood-Grilled Nigerian Catering
          </h1>
          <p className="text-sm lg:text-base text-stone-300 leading-relaxed">
            From 20-person Lagos boardroom lunches to 300-guest wedding after-parties. Tell us your date and
            menu — Chef Lumi&apos;s desk sends a formal quote and invoice within 2 hours.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-2.5 shrink-0 bg-white/5 border border-white/10 rounded-2xl p-5 text-sm">
          {["Thermal van dispatch across Lagos", "Optional live flame-grill & servers", "70% deposit locks your event slot"].map(
            (t) => (
              <div key={t} className="flex items-center gap-2.5 text-stone-200">
                <span className="material-symbols-outlined text-brand-yellow text-lg">check_circle</span>
                <span>{t}</span>
              </div>
            ),
          )}
        </div>
      </section>

      <form onSubmit={submit} className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
        {/* LEFT: REQUEST FORM */}
        <div className="lg:col-span-8 space-y-6 lg:space-y-8">
          {/* STEP 1 */}
          <section className="bg-light-surface-container-low rounded-2xl p-5 lg:p-6 border border-light-outline-variant/60 space-y-5">
            <div className="space-y-1">
              <h2 className="font-headline text-lg lg:text-[22px] font-bold text-brand-dark">1. Event Type &amp; Organizer</h2>
              <p className="text-xs lg:text-sm text-stone-500">Tell us who we&apos;re cooking for and where to send your formal invoice.</p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {EVENT_TYPES.map((t) => {
                const active = eventType === t.value;
                return (
                  <button
                    key={t.value}
                    type="button"
                    onClick={() => setEventType(t.value)}
                    className={`p-3.5 rounded-xl border-2 font-label text-xs lg:text-sm font-bold flex flex-col items-start gap-2 transition-colors ${
                      active
                        ? "border-light-primary bg-light-primary-container/40 text-light-on-primary-container"
                        : "border border-light-outline-variant bg-white text-stone-600"
                    }`}
                  >
                    <span className={`material-symbols-outlined text-2xl ${active ? "text-light-primary" : "text-stone-400"}`}>
                      {t.icon}
                    </span>
                    <span>{t.value.replace(" / Reception", "").replace(" Lunch", " Event")}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Organizer / Company Name</label>
                <input required value={organizer} onChange={(e) => setOrganizer(e.target.value)} placeholder="e.g. Kuda Tech Hub — Femi Oladipo" className={inputCls} />
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Event Title</label>
                <input required value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="e.g. Year-End Product Showcase" className={inputCls} />
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">WhatsApp Phone Number</label>
                <input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+234 803 291 8840" className={inputCls} />
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Email Address (for Invoice)</label>
                <input required type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="femi@kudatech.ng" className={inputCls} />
              </div>
            </div>
          </section>

          {/* STEP 2 */}
          <section className="bg-light-surface-container-low rounded-2xl p-5 lg:p-6 border border-light-outline-variant/60 space-y-5">
            <div className="space-y-1">
              <h2 className="font-headline text-lg lg:text-[22px] font-bold text-brand-dark">2. Schedule, Guests &amp; Venue</h2>
              <p className="text-xs lg:text-sm text-stone-500">Help our dispatch marshals plan thermal van arrival.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Event Date</label>
                <input required type="date" value={date} onChange={(e) => setDate(e.target.value)} className={inputCls} />
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Serving Time</label>
                <select value={serving} onChange={(e) => setServing(e.target.value)} className={inputCls}>
                  {SERVING_TIMES.map((s) => (
                    <option key={s.time} value={s.time}>{s.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Number of Guests</label>
                <input
                  type="number" min={20} max={1000} value={guests}
                  onChange={(e) => setGuests(Math.max(20, Number(e.target.value) || 20))}
                  className={`${inputCls} font-bold tabular-nums`}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Lagos Zone</label>
                <select value={zone} onChange={(e) => setZone(Number(e.target.value))} className={inputCls}>
                  {ZONES.map((z) => (
                    <option key={z.value} value={z.value}>{z.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="font-label text-xs lg:text-sm font-semibold block mb-1.5">Venue Name &amp; Street Address</label>
                <input required value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. Plot 12, Adeola Odeku St, Victoria Island" className={inputCls} />
              </div>
            </div>
          </section>

          {/* STEP 3 */}
          <section className="bg-light-surface-container-low rounded-2xl p-5 lg:p-6 border border-light-outline-variant/60 space-y-5">
            <div className="space-y-1">
              <h2 className="font-headline text-lg lg:text-[22px] font-bold text-brand-dark">3. Select Catering Dishes &amp; Setup</h2>
              <p className="text-xs lg:text-sm text-stone-500">Choose one or more signature pots and grill stations.</p>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {DISHES.map((d, i) => {
                const on = checked[i];
                return (
                  <label
                    key={d.name}
                    className={`flex items-center gap-3.5 p-4 rounded-xl border-2 bg-white cursor-pointer transition-colors ${on ? "border-light-primary" : "border border-light-outline-variant"}`}
                  >
                    <input type="checkbox" checked={on} onChange={() => toggleDish(i)} className="w-4 h-4 rounded text-light-primary focus:ring-light-primary shrink-0" />
                    {d.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={d.image} alt={d.name} className="w-16 h-16 rounded-xl object-cover shrink-0" />
                    ) : (
                      <div className="w-16 h-16 rounded-xl bg-brand-dark text-brand-yellow flex items-center justify-center shrink-0">
                        <span className="material-symbols-outlined text-3xl">outdoor_grill</span>
                      </div>
                    )}
                    <div className="flex-1 min-w-0">
                      <p className="font-headline text-sm font-bold text-brand-dark">{d.name}</p>
                      <p className="text-xs text-stone-500 mt-0.5">{d.desc}</p>
                      <p className="font-label text-xs font-bold text-light-primary mt-1.5 tabular-nums">
                        {d.perGuest ? `₦${d.price.toLocaleString()} / guest` : `+₦${d.price.toLocaleString()} flat fee`}
                      </p>
                    </div>
                  </label>
                );
              })}
            </div>
            <div className="pt-2 space-y-3">
              <label className="font-label text-xs lg:text-sm font-semibold block">Spice Level &amp; Kitchen Notes</label>
              <div className="flex flex-wrap gap-2">
                {SPICES.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setSpice(s)}
                    className={`px-3.5 py-1.5 rounded-full font-label text-xs font-bold transition-colors ${
                      spice === s ? "bg-light-primary text-white" : "bg-white border border-light-outline-variant text-stone-600"
                    }`}
                  >
                    {s}
                  </button>
                ))}
              </div>
              <textarea
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Tell Chef Lumi about dietary needs, allergies, or exact venue arrival timing..."
                className={inputCls}
              />
            </div>
          </section>
          {error && <p className="text-sm text-red-600 font-bold">{error}</p>}
        </div>

        {/* RIGHT: STICKY ESTIMATE */}
        <aside className="lg:col-span-4 lg:sticky lg:top-24">
          <div className="bg-light-surface-container-low rounded-2xl p-5 lg:p-6 border border-light-outline-variant/60 space-y-5">
            <div className="pb-4 border-b border-light-outline-variant/50">
              <span className="font-label text-[11px] font-bold text-light-primary uppercase tracking-wider block">Live Quote Preview</span>
              <h3 className="font-display text-xl font-extrabold text-brand-dark mt-1">{eventTitle.trim() || eventType}</h3>
              <p className="text-xs text-stone-500 mt-0.5">
                {guests} Guests • {date ? new Date(`${date}T12:00:00`).toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric" }) : "Pick a date"}
              </p>
            </div>
            <div className="space-y-2.5 text-sm">
              {lines.map((l) => (
                <div key={l.name} className="flex items-center justify-between gap-2">
                  <span className="text-stone-600 font-medium">{l.name}</span>
                  <span className="font-semibold text-brand-dark tabular-nums">₦{l.total.toLocaleString()}</span>
                </div>
              ))}
              {!lines.length && <p className="text-xs text-stone-400">Select at least one dish to see your estimate.</p>}
            </div>
            <div className="pt-4 border-t border-light-outline-variant/50 space-y-2 text-sm">
              <div className="flex items-center justify-between text-stone-500">
                <span>Island Van Dispatch</span>
                <span className="font-semibold text-stone-700 tabular-nums">₦{zone.toLocaleString()}</span>
              </div>
              <div className="flex items-baseline justify-between pt-2">
                <span className="font-headline text-sm font-bold text-brand-dark">Estimated Total</span>
                <span className="font-display text-2xl lg:text-[32px] font-black text-light-primary tabular-nums">₦{total.toLocaleString()}</span>
              </div>
              <div className="flex items-center justify-between bg-light-secondary-container/60 px-3 py-2 rounded-xl text-light-on-secondary-container font-label text-xs font-bold">
                <span>70% Deposit to Lock Slot</span>
                <span className="tabular-nums">₦{deposit.toLocaleString()}</span>
              </div>
            </div>
            <button
              type="submit"
              disabled={submitting || !lines.length}
              className="w-full py-3.5 px-5 rounded-xl bg-light-primary hover:bg-brand-red text-white font-headline text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-60"
            >
              <span className="material-symbols-outlined text-xl">receipt_long</span>
              <span>{submitting ? "Sending…" : "Request Formal Quote & Invoice"}</span>
            </button>
            <p className="text-xs text-stone-500 text-center">No payment taken now. Formal invoice &amp; virtual account link sent within 2 hours.</p>
          </div>
        </aside>
      </form>

      {/* SUCCESS MODAL */}
      {bookingRef && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4" onClick={() => setBookingRef(null)}>
          <div className="bg-white rounded-3xl max-w-md w-full p-8 text-center space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto">
              <span className="material-symbols-outlined text-4xl">task_alt</span>
            </div>
            <h3 className="font-display text-2xl font-black text-brand-dark">Catering Request Received!</h3>
            <p className="text-sm text-stone-500">
              Booking Ref <span className="font-bold text-brand-dark">#{bookingRef}</span> has been routed to Chef
              Lumi&apos;s catering desk. We&apos;ll send your formal invoice and virtual account payment link within 2 hours.
            </p>
            <div className="flex gap-3 pt-2">
              <Link href="/app" className="flex-1 py-3 rounded-xl bg-brand-red text-white font-headline text-sm font-bold">
                Explore Today&apos;s Menu
              </Link>
              <button
                type="button"
                onClick={() => setBookingRef(null)}
                className="flex-1 py-3 rounded-xl border border-light-outline-variant text-stone-600 font-headline text-sm font-bold"
              >
                New Request
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

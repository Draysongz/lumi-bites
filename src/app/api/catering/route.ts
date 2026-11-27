import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin, requireUser } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import type { BookingStatus } from "@prisma/client";

export type CateringLineItemInput = {
  label: string;
  detail?: string | null;
  category?: string;
  quantity?: number;
  unitNaira?: number;
};

const VALID_CATEGORIES = new Set(["food", "service", "logistics"]);

/** Normalize + validate a line-items array; returns create payloads with sort order. */
export function normalizeLineItems(items: CateringLineItemInput[]) {
  return items.map((it, i) => {
    const label = (it.label ?? "").trim();
    if (!label) throw new Error("Each line item needs a label");
    const quantity = Math.max(1, Math.floor(it.quantity ?? 1));
    const unitKobo = Math.round((it.unitNaira ?? 0) * 100);
    if (unitKobo < 0) throw new Error("Line item price cannot be negative");
    return {
      label,
      detail: it.detail?.trim() || null,
      category: VALID_CATEGORIES.has(it.category ?? "") ? (it.category as string) : "food",
      quantity,
      unitKobo,
      sort: i,
    };
  });
}

/** Sum a normalized line-item list to kobo. */
export function sumLineItems(items: { quantity: number; unitKobo: number }[]) {
  return items.reduce((s, it) => s + it.quantity * it.unitKobo, 0);
}

/** POST /api/catering — submit a catering inquiry/booking. */
export async function POST(req: Request) {
  try {
    // Allow anonymous inquiries, but attach the user if signed in.
    const session = await requireUser().catch(() => null);
    const isAdmin = session?.role === "ADMIN";

    const body = (await req.json()) as {
      eventDate: string;
      eventType: string;
      guestCount: number;
      name?: string;
      phone?: string;
      company?: string;
      venue?: string;
      address?: string;
      menuItems?: string;
      notes?: string;
      quoteNaira?: number;
      items?: CateringLineItemInput[];
    };

    if (!body.eventDate || !body.eventType || !body.guestCount) {
      return NextResponse.json(
        { error: "eventDate, eventType, and guestCount are required" },
        { status: 400 },
      );
    }

    const eventDate = new Date(body.eventDate);
    if (isNaN(eventDate.getTime())) {
      return NextResponse.json({ error: "Invalid eventDate" }, { status: 400 });
    }

    // Catering inquiries must be tied to a user record — require sign-in for now.
    if (!session) {
      return NextResponse.json(
        { error: "Please sign in to submit a catering request" },
        { status: 401 },
      );
    }

    // Only admins may attach line items / quotes at creation.
    if (!isAdmin && (body.items?.length || body.quoteNaira != null)) {
      return NextResponse.json(
        { error: "Only admins can set quotes" },
        { status: 403 },
      );
    }

    // Admins creating from the catering desk can set a quote straight away.
    let status: BookingStatus = "INQUIRY";
    let quoteKobo: number | undefined;
    let normalized: ReturnType<typeof normalizeLineItems> | undefined;
    if (isAdmin && body.items?.length) {
      try {
        normalized = normalizeLineItems(body.items);
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : "Invalid line items" },
          { status: 400 },
        );
      }
      quoteKobo = sumLineItems(normalized);
      status = "QUOTED";
    } else if (isAdmin && body.quoteNaira != null && body.quoteNaira > 0) {
      status = "QUOTED";
      quoteKobo = Math.round(body.quoteNaira * 100);
    }

    // Keep the legacy free-text menuItems in sync when items are provided.
    const menuItems =
      body.menuItems?.trim() ||
      (normalized?.length
        ? normalized.map((it) => `${it.quantity}x ${it.label}`).join("\n")
        : null) ||
      null;

    const booking = await prisma.cateringBooking.create({
      data: {
        userId: session.id,
        eventDate,
        eventType: body.eventType,
        guestCount: Math.max(1, Math.floor(body.guestCount)),
        clientName: body.name?.trim() || body.company?.trim() || null,
        clientPhone: body.phone?.trim() || null,
        company: body.company?.trim() || null,
        venue: body.venue?.trim() || null,
        address: body.address?.trim() || null,
        menuItems,
        notes: body.notes?.trim() || null,
        status,
        quoteKobo,
        ...(normalized?.length ? { items: { create: normalized } } : {}),
      },
      include: { items: { orderBy: { sort: "asc" } } },
    });

    return NextResponse.json({ booking }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

/** GET /api/catering — list my bookings (customer) or ?all=1 (admin). */
export async function GET(req: Request) {
  try {
    const url = new URL(req.url);
    const all = url.searchParams.get("all") === "1";
    const user = all ? await requireAdmin() : await requireUser();

    const itemOrder = { items: { orderBy: { sort: "asc" } as const } };
    const bookings = await prisma.cateringBooking.findMany({
      where: all ? {} : { userId: user.id },
      orderBy: { createdAt: "desc" },
      include: all
        ? {
            user: { select: { id: true, name: true, email: true, phone: true } },
            ...itemOrder,
          }
        : itemOrder,
    });

    return NextResponse.json({ bookings });
  } catch (err) {
    return handleApiError(err);
  }
}

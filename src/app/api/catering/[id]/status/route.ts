import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/auth";
import { handleApiError } from "@/lib/api";
import { normalizeLineItems, sumLineItems } from "@/app/api/catering/route";
import type { BookingStatus, Prisma } from "@prisma/client";

const VALID: BookingStatus[] = [
  "INQUIRY",
  "QUOTED",
  "DEPOSIT_PAID",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
];

type Params = { params: Promise<{ id: string }> };

/** PATCH /api/catering/[id]/status — admin updates a booking (status, quote, deposit, line items). */
export async function PATCH(req: Request, { params }: Params) {
  try {
    await requireAdmin();
    const { id } = await params;
    const body = (await req.json()) as {
      status?: string;
      quoteNaira?: number;
      depositNaira?: number;
      items?: {
        label: string;
        detail?: string | null;
        category?: string;
        quantity?: number;
        unitNaira?: number;
      }[];
    };

    const data: {
      status?: BookingStatus;
      quoteKobo?: number;
      depositKobo?: number;
      menuItems?: string | null;
    } = {};

    if (body.status) {
      if (!VALID.includes(body.status as BookingStatus)) {
        return NextResponse.json({ error: "Invalid status" }, { status: 400 });
      }
      data.status = body.status as BookingStatus;
    }
    if (body.quoteNaira != null) data.quoteKobo = Math.round(body.quoteNaira * 100);
    if (body.depositNaira != null) {
      data.depositKobo = Math.round(body.depositNaira * 100);
    }

    let normalized: ReturnType<typeof normalizeLineItems> | undefined;
    if (body.items) {
      if (body.items.length === 0) {
        return NextResponse.json({ error: "items[] cannot be empty — send at least one line" }, { status: 400 });
      }
      try {
        normalized = normalizeLineItems(body.items);
      } catch (e) {
        return NextResponse.json(
          { error: e instanceof Error ? e.message : "Invalid line items" },
          { status: 400 },
        );
      }
      // Quote is always the sum of lines — single source of truth.
      data.quoteKobo = sumLineItems(normalized);
      data.menuItems = normalized.map((it) => `${it.quantity}x ${it.label}`).join("\n");
      // Setting lines on an INQUIRY auto-advances it to QUOTED.
      const current = await prisma.cateringBooking.findUnique({ where: { id }, select: { status: true } });
      if (!body.status && current?.status === "INQUIRY") data.status = "QUOTED";
    }

    const booking = normalized
      ? await prisma.$transaction(async (tx) => {
          await tx.cateringLineItem.deleteMany({ where: { bookingId: id } });
          const updateData: Prisma.CateringBookingUpdateInput = {
            ...data,
            items: { create: normalized },
          };
          return tx.cateringBooking.update({
            where: { id },
            data: updateData,
            include: {
              user: { select: { id: true, name: true, email: true } },
              items: { orderBy: { sort: "asc" } },
            },
          });
        })
      : await prisma.cateringBooking.update({
          where: { id },
          data,
          include: {
            user: { select: { id: true, name: true, email: true } },
            items: { orderBy: { sort: "asc" } },
          },
        });

    return NextResponse.json({ booking });
  } catch (err) {
    return handleApiError(err);
  }
}

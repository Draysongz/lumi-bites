-- Itemized catering quote lines (food, service, logistics).
CREATE TABLE "CateringLineItem" (
  "id" TEXT NOT NULL,
  "bookingId" TEXT NOT NULL,
  "label" TEXT NOT NULL,
  "detail" TEXT,
  "category" TEXT NOT NULL DEFAULT 'food',
  "quantity" INTEGER NOT NULL DEFAULT 1,
  "unitKobo" INTEGER NOT NULL,
  "sort" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "CateringLineItem_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CateringLineItem_bookingId_idx" ON "CateringLineItem"("bookingId");

ALTER TABLE "CateringLineItem" ADD CONSTRAINT "CateringLineItem_bookingId_fkey"
  FOREIGN KEY ("bookingId") REFERENCES "CateringBooking"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill: derive one summary line per existing quoted booking so quoteKobo stays explainable.
INSERT INTO "CateringLineItem" ("id", "bookingId", "label", "quantity", "unitKobo", "sort")
SELECT gen_random_uuid()::text, "id", 'Catering package — ' || "eventType", 1, "quoteKobo", 0
FROM "CateringBooking"
WHERE "quoteKobo" IS NOT NULL;

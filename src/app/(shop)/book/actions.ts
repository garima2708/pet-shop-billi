"use server";

import { asc, eq, inArray } from "drizzle-orm";
import { redirect } from "next/navigation";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { appointmentInput, bookAppointment } from "@/server/appointments";
import { ApiError } from "@/server/http";

export type BookingRequest = {
  slotId: number;
  visitType: string;
  catId: number;
  reason: string;
  concerns: string;
  medicines: string[]; // product slugs; each is booked in its first size
};

// The booking page's Confirm button. Uses the same service as POST /api/appointments.
export async function bookAction(req: BookingRequest): Promise<{ error: string }> {
  const user = await getCurrentUser();
  if (!user) redirect("/signin?next=/book");

  const variants = req.medicines.length
    ? await db
        .select({ slug: s.products.slug, sku: s.productVariants.sku })
        .from(s.productVariants)
        .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
        .where(inArray(s.products.slug, req.medicines))
        .orderBy(asc(s.productVariants.id))
    : [];
  const medicines = req.medicines.flatMap((slug) => {
    const v = variants.find((x) => x.slug === slug);
    return v ? [{ sku: v.sku, qty: 1 }] : [];
  });

  const parsed = appointmentInput.safeParse({ ...req, concerns: req.concerns.trim() || null, medicines });
  if (!parsed.success) return { error: "Pick a cat, a reason and a time, then try again." };

  let ref: string;
  try {
    ref = (await bookAppointment(user.id, parsed.data)).ref;
  } catch (err) {
    if (err instanceof ApiError) return { error: err.message };
    throw err;
  }
  redirect(`/appointments/${encodeURIComponent(ref)}?booked=1`);
}

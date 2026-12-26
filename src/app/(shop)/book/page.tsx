import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingForm } from "@/components/BookingForm";
import { getOpenDays } from "@/lib/account";
import { getCurrentUser } from "@/lib/auth";
import { getDoctors, getPicks, getVisitTypes } from "@/lib/catalog";
import { listCats } from "@/server/users";

export const metadata: Metadata = { title: "Book a doctor" };

export default function BookPage() {
  return (
    <Suspense fallback={<main className="mx-auto h-[1200px] max-w-[1280px] px-6 pt-12" aria-label="Loading booking" />}>
      <Booking />
    </Suspense>
  );
}

// Open slots change by the minute, so this part is read on every request.
async function Booking() {
  const user = await getCurrentUser();
  const [doctors, visitTypes, medicines, openDays, cats] = await Promise.all([
    getDoctors(),
    getVisitTypes(),
    getPicks("booking-medicines"),
    getOpenDays(),
    user ? listCats(user.id) : null,
  ]);
  return (
    <BookingForm
      doctors={doctors}
      visitTypes={visitTypes}
      medicines={medicines}
      openDays={openDays}
      cats={cats && cats.map((c) => ({ id: c.id, name: c.name }))}
    />
  );
}

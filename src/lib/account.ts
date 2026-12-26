// A customer's own data for the account page and Ask Billi, read from Postgres:
// cats with their health record, medicines and next visit; orders; regular buys.
// Not cached: it's per customer and changes as they use the site.
import { and, asc, desc, eq, gte, inArray, isNull, sql } from "drizzle-orm";
import { io } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { CLINIC_TZ, ensureSlots, LEAD_HOURS } from "@/server/availability";
import { recentOrdersWithLines } from "@/server/orders";
import type { AskData } from "@/components/AskBilli";
import { getDoctors, getPicks, getProducts, getVisitTypes, productsBySlugs } from "./catalog";
import type { Cat, Order, Product, RegularBuy } from "./catalog-types";

const TZ = CLINIC_TZ;
const day = (iso: string) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
const shortDay = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const dayTime = (d: Date) =>
  d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: TZ });
const orderDay = (d: Date) => d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", year: "numeric", timeZone: TZ });
const trackDay = (d: Date | null) => (d ? d.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ }) : "");

function ageText(birthday: string | null) {
  if (!birthday) return null;
  const months = Math.floor((Date.now() - new Date(`${birthday}T00:00:00Z`).getTime()) / (30.44 * 86_400_000));
  if (months < 12) return `${Math.max(months, 1)} ${months === 1 ? "month" : "months"} old`;
  const years = Math.floor(months / 12);
  return `${years} ${years === 1 ? "year" : "years"} old`;
}

export async function getAccountCats(userId: number): Promise<Cat[]> {
  await io(); // ages and "next visit" depend on today
  const cats = await db
    .select({ c: s.cats, usualFood: s.products.name })
    .from(s.cats)
    .leftJoin(s.products, eq(s.products.id, s.cats.usualFoodId))
    .where(eq(s.cats.userId, userId))
    .orderBy(asc(s.cats.createdAt), asc(s.cats.id));
  if (!cats.length) return [];
  const ids = cats.map(({ c }) => c.id);

  const [care, meds, visits] = await Promise.all([
    db.select().from(s.catCareEvents).where(inArray(s.catCareEvents.catId, ids)).orderBy(asc(s.catCareEvents.id)),
    db
      .select({ catId: s.catMedicines.catId, name: s.catMedicines.name, nextDoseOn: s.catMedicines.nextDoseOn, kind: s.products.artKind, tone: s.products.artTone })
      .from(s.catMedicines)
      .leftJoin(s.products, eq(s.products.id, s.catMedicines.productId))
      .where(and(inArray(s.catMedicines.catId, ids), eq(s.catMedicines.isActive, true)))
      .orderBy(asc(s.catMedicines.nextDoseOn), asc(s.catMedicines.id)),
    db
      .select({ ref: s.appointments.ref, catId: s.appointments.catId, startsAt: s.appointments.startsAt, reason: s.appointments.reason, visit: s.visitTypes.name, doctor: s.doctors.name })
      .from(s.appointments)
      .innerJoin(s.visitTypes, eq(s.visitTypes.id, s.appointments.visitTypeId))
      .innerJoin(s.doctors, eq(s.doctors.id, s.appointments.doctorId))
      .where(and(inArray(s.appointments.catId, ids), inArray(s.appointments.status, ["booked", "confirmed"]), gte(s.appointments.startsAt, new Date())))
      .orderBy(asc(s.appointments.startsAt)),
  ]);

  return cats.map(({ c, usualFood }) => {
    const events = care.filter((e) => e.catId === c.id);
    const lastCheckup = events.filter((e) => e.kind === "checkup" && e.doneOn).sort((a, b) => b.doneOn!.localeCompare(a.doneOn!))[0];
    const due = events.filter((e) => e.dueOn && !e.doneOn).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!));
    const health: [string, string][] = [
      ...(lastCheckup ? [["Last check-up", day(lastCheckup.doneOn!)] as [string, string]] : []),
      ...due.map((e) => [`${e.name} due`, day(e.dueOn!)] as [string, string]),
      ...(c.isNeutered === null ? [] : [["Spayed or neutered", c.isNeutered ? "Yes" : "Not yet"] as [string, string]]),
    ];
    const next = visits.find((v) => v.catId === c.id);
    const line = [c.description, ageText(c.birthday), c.livesIndoors === null ? null : c.livesIndoors ? "lives indoors" : "goes outdoors"]
      .filter(Boolean)
      .join(", ");
    return {
      id: c.id,
      name: c.name,
      coat: c.coat ?? "#9AA7B8",
      mark: c.markColour ?? "#5B6472",
      line: line ? line[0].toUpperCase() + line.slice(1) : "Add age, coat and home",
      facts: [
        ["Weight", c.weightKg ? `${Number(c.weightKg)} kg` : "Not weighed yet"],
        ["Birthday", c.birthday ? day(c.birthday) : "Not known"],
        ["Eats", usualFood ?? "Not set yet"],
        ["Avoids", c.avoids ?? "Nothing yet"],
      ],
      health,
      meds: meds
        .filter((m) => m.catId === c.id)
        .map((m) => ({ name: m.name, info: m.nextDoseOn ? `Next dose ${shortDay(m.nextDoseOn)}` : "As needed", kind: m.kind ?? "pills", tone: m.tone ?? "#5FAEF5" })),
      visit: next ? dayTime(next.startsAt) : "Nothing booked",
      visitInfo: next
        ? `${next.visit} with ${next.doctor}. Reason: ${next.reason.toLowerCase()}.`
        : due[0]
          ? `${due[0].name} is due on ${day(due[0].dueOn!)}.`
          : "Book a check-up to start a health record.",
      hasVisit: Boolean(next),
      visitRef: next?.ref,
    };
  });
}

const statusLabel: Record<string, Order["status"]> = {
  pending_payment: "Ordered",
  paid: "Ordered",
  packed: "Packed",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export async function getAccountOrders(userId: number, limit = 10): Promise<Order[]> {
  const recent = await recentOrdersWithLines(userId, limit);
  return recent.map((o) => ({
    id: o.ref,
    date: orderDay(o.createdAt),
    status: statusLabel[o.status],
    total: o.totalCents,
    // No packed time is kept: packed shows once it has shipped or is packed now.
    track: [trackDay(o.createdAt), o.status === "packed" ? "Packed" : trackDay(o.shippedAt), trackDay(o.shippedAt), trackDay(o.deliveredAt)],
    lines: o.lines.map(({ flavour, size, ...l }) => ({
      ...l,
      key: [l.slug, flavour, size].filter(Boolean).join("|"), // same as the cart's key
      kind: l.kind ?? "bag",
      tone: l.tone ?? "#F58A1F",
    })),
  }));
}

// What each cat usually gets, by cat name: products ordered for that cat (most
// recent first, with the pack size and flavour last bought) and its active medicines.
export async function getRegularBuys(userId: number): Promise<Record<string, RegularBuy[]>> {
  const [bought, meds, products] = await Promise.all([
    db
      .select({ cat: s.cats.name, slug: s.products.slug, flavour: s.productVariants.flavour, size: s.productVariants.sizeLabel })
      .from(s.orderItems)
      .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
      .innerJoin(s.cats, eq(s.cats.id, s.orderItems.catId))
      .innerJoin(s.productVariants, eq(s.productVariants.id, s.orderItems.variantId))
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(and(eq(s.orders.userId, userId), sql`${s.orders.status} <> 'cancelled'`))
      .orderBy(desc(s.orders.createdAt), asc(s.orderItems.id)),
    db
      .select({ cat: s.cats.name, slug: s.products.slug })
      .from(s.catMedicines)
      .innerJoin(s.cats, eq(s.cats.id, s.catMedicines.catId))
      .innerJoin(s.products, eq(s.products.id, s.catMedicines.productId))
      .where(and(eq(s.cats.userId, userId), eq(s.catMedicines.isActive, true)))
      .orderBy(asc(s.catMedicines.id)),
    getProducts(),
  ]);
  const out: Record<string, RegularBuy[]> = {};
  for (const b of [...bought, ...meds.map((m) => ({ ...m, flavour: null, size: null }))]) {
    const list = (out[b.cat] ??= []);
    if (list.some((r) => r.slug === b.slug)) continue;
    const p = products.find((x) => x.slug === b.slug);
    if (!p) continue; // no longer sold
    const size = b.size ? p.sizes.findIndex((x) => x.label === b.size) : -1;
    list.push({ slug: b.slug, ...(size > 0 ? { size } : {}), ...(b.flavour ? { flavour: b.flavour } : {}) });
  }
  return out;
}

// Free slots no appointment points at, from active doctors, past the lead time.
const freeSlots = () =>
  db
    .select({
      slotId: s.doctorSlots.id,
      doctor: s.doctors.slug,
      doctorName: s.doctors.name,
      startsAt: s.doctorSlots.startsAt,
      visitType: s.visitTypes.slug,
    })
    .from(s.doctorSlots)
    .innerJoin(s.doctors, eq(s.doctors.id, s.doctorSlots.doctorId))
    .leftJoin(s.appointments, eq(s.appointments.slotId, s.doctorSlots.id))
    .leftJoin(s.visitTypes, eq(s.visitTypes.id, s.doctorSlots.visitTypeId))
    .where(and(isNull(s.appointments.id), eq(s.doctors.isActive, true), gte(s.doctorSlots.startsAt, new Date(Date.now() + LEAD_HOURS * 3_600_000))))
    .orderBy(asc(s.doctorSlots.startsAt), asc(s.doctors.id));

// Open times for the chat's booking flow: the doctor with the soonest free slot, and
// up to `days` of their days with three times each (earliest, middle, latest).
export async function getFreeTimes(days = 3): Promise<{ doctorName: string | null; times: [string, string[]][] }> {
  await io(); // depends on the time now
  await ensureSlots();
  const free = await freeSlots().limit(2000);
  const doctor = free[0]?.doctor;
  const byDay = new Map<string, Date[]>();
  for (const f of free.filter((x) => x.doctor === doctor)) {
    const label = f.startsAt.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric", timeZone: TZ });
    byDay.set(label, [...(byDay.get(label) ?? []), f.startsAt]);
  }
  const time = (d: Date) => d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ });
  return {
    doctorName: free[0]?.doctorName ?? null,
    times: [...byDay]
      .slice(0, days)
      .map(([label, times]) => [label, unique([times[0], times[Math.floor(times.length / 2)], times.at(-1)!].map(time))]),
  };
}

const unique = <T,>(xs: T[]) => [...new Set(xs)];

// visitType: the only kind of visit this time is open to, or null for any.
export type OpenTime = { slotId: number; label: string; visitType: string | null };
export type OpenDay = { weekday: string; day: string; month: string; times: OpenTime[] };

// Free slots per doctor (by slug) for the next `count` days that have any, from
// doctor_slots with no appointment pointing at them.
export async function getOpenDays(count = 6): Promise<Record<string, OpenDay[]>> {
  await io(); // depends on the time now
  await ensureSlots();
  const free = await freeSlots();
  const part = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString("en-US", { ...o, timeZone: TZ });
  const out: Record<string, OpenDay[]> = {};
  for (const f of free) {
    const days = (out[f.doctor] ??= []);
    const key = { weekday: part(f.startsAt, { weekday: "short" }), day: part(f.startsAt, { day: "numeric" }), month: part(f.startsAt, { month: "short" }) };
    let d = days.find((x) => x.day === key.day && x.month === key.month);
    if (!d) {
      if (days.length >= count) continue;
      days.push((d = { ...key, times: [] }));
    }
    d.times.push({ slotId: f.slotId, label: f.startsAt.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: TZ }), visitType: f.visitType });
  }
  return out;
}

// Everything Ask Billi's chat states as fact. Signed-out visitors get the shop data
// (fees, free times, picks) but no cats or orders.
export async function getAskData(userId: number | null): Promise<AskData> {
  const topics = ["food", "treats", "litter", "toys", "pharmacy"] as const;
  const [doctors, visitTypes, freeTimes, pickLists, cats, orders, regularBuys] = await Promise.all([
    getDoctors(),
    getVisitTypes(),
    getFreeTimes(),
    Promise.all(topics.map((t) => getPicks(`ask-${t}`))),
    userId ? db.select({ name: s.cats.name }).from(s.cats).where(eq(s.cats.userId, userId)).orderBy(asc(s.cats.createdAt), asc(s.cats.id)) : [],
    userId ? getAccountOrders(userId, 5) : [],
    userId ? getRegularBuys(userId) : ({} as Record<string, RegularBuy[]>),
  ]);
  const latest = orders.find((o) => o.status !== "Cancelled");
  const products: Record<string, Product> = {};
  for (const p of pickLists.flat()) products[p.slug] = p;
  const regularSlugs = Object.values(regularBuys).flat().map((r) => r.slug);
  for (const p of await productsBySlugs(regularSlugs)) products[p.slug] = p;
  return {
    signedIn: userId !== null,
    cats,
    latestOrder: latest
      ? {
          ...latest,
          itemCount: latest.lines.reduce((n, l) => n + l.qty, 0),
          state: latest.status === "Delivered" ? "delivered" : latest.status === "On the way" ? "shipped" : "preparing",
        }
      : null,
    regularBuys,
    doctorName: freeTimes.doctorName ?? doctors[0]?.name ?? "one of our doctors",
    visitTypes,
    freeTimes: freeTimes.times,
    picks: Object.fromEntries(topics.map((t, i) => [t, pickLists[i].map((p) => p.slug)])) as AskData["picks"],
    products,
  };
}

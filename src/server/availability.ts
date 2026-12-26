// When doctors can be booked. Working hours live in doctor_hours (clinic time); the
// bookable times are rows of doctor_slots made from them for the next DAYS_AHEAD days.
// syncSlots keeps those rows in step with the hours:
// - adds missing slots inside working hours,
// - removes free future slots that no longer fit the hours,
// - never touches a slot that has an appointment, or one in the past.
// ensureSlots runs it at most once an hour, before free times are read.
import { and, asc, eq, gt, gte, inArray, isNull, lt, or, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { hoursSummary, WEEKDAY_KEYS } from "@/lib/hours";
import { badRequest, notFound } from "./http";

export const CLINIC_TZ = "America/Los_Angeles";
export const DAYS_AHEAD = 14;
export const LEAD_HOURS = 2; // the soonest a visit can be booked or changed

// ---------- Clinic time ----------

// Minutes to add to UTC to get clinic time at that instant (negative in the US).
function tzOffsetMinutes(at: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: CLINIC_TZ,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    })
      .formatToParts(at)
      .map((p) => [p.type, p.value]),
  );
  const asUtc = Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute);
  return Math.round((asUtc - Math.floor(at.getTime() / 60_000) * 60_000) / 60_000);
}

// A clinic date ("2026-12-28") and time ("09:30") as an instant.
export function clinicInstant(date: string, hhmm: string) {
  const [y, m, d] = date.split("-").map(Number);
  const [h, min] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, min);
  const first = guess - tzOffsetMinutes(new Date(guess)) * 60_000;
  // Re-check near a daylight-saving change.
  return new Date(guess - tzOffsetMinutes(new Date(first)) * 60_000);
}

// The clinic's calendar date at an instant, as "YYYY-MM-DD".
export const clinicDate = (at: Date) => at.toLocaleDateString("en-CA", { timeZone: CLINIC_TZ });

const addDays = (date: string, n: number) => {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const weekdayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();
const minutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};
const hhmm = (mins: number) => `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;

// ---------- Making slots from hours ----------

export async function syncSlots(database: Pick<typeof db, "select" | "transaction"> = db) {
  const now = new Date();
  const hours = await database
    .select({
      doctorId: s.doctorHours.doctorId,
      weekday: s.doctorHours.weekday,
      startsAt: s.doctorHours.startsAt,
      endsAt: s.doctorHours.endsAt,
      slotMinutes: s.doctorHours.slotMinutes,
      visitTypeId: s.doctorHours.visitTypeId,
    })
    .from(s.doctorHours)
    .innerJoin(s.doctors, eq(s.doctors.id, s.doctorHours.doctorId))
    .where(eq(s.doctors.isActive, true));

  const wanted: (typeof s.doctorSlots.$inferInsert)[] = [];
  const today = clinicDate(now);
  for (let i = 0; i < DAYS_AHEAD; i++) {
    const date = addDays(today, i);
    const weekday = weekdayOf(date);
    for (const h of hours.filter((x) => x.weekday === weekday)) {
      for (let t = minutes(h.startsAt); t + h.slotMinutes <= minutes(h.endsAt); t += h.slotMinutes) {
        const startsAt = clinicInstant(date, hhmm(t));
        if (startsAt <= now) continue;
        wanted.push({ doctorId: h.doctorId, startsAt, endsAt: new Date(startsAt.getTime() + h.slotMinutes * 60_000), visitTypeId: h.visitTypeId });
      }
    }
  }
  const key = (r: { doctorId: number; startsAt: Date; endsAt: Date; visitTypeId?: number | null }) =>
    `${r.doctorId}|${r.startsAt.getTime()}|${r.endsAt.getTime()}|${r.visitTypeId ?? ""}`;
  const wantedKeys = new Set(wanted.map(key));

  await database.transaction(async (tx) => {
    // One sync at a time; a second caller just skips.
    const [{ locked }] = await tx.execute<{ locked: boolean }>(sql`SELECT pg_try_advisory_xact_lock(hashtext('billi:sync-slots')) AS locked`).then((r) => r.rows);
    if (!locked) return;

    const free = await tx
      .select({ id: s.doctorSlots.id, doctorId: s.doctorSlots.doctorId, startsAt: s.doctorSlots.startsAt, endsAt: s.doctorSlots.endsAt, visitTypeId: s.doctorSlots.visitTypeId })
      .from(s.doctorSlots)
      .leftJoin(s.appointments, eq(s.appointments.slotId, s.doctorSlots.id))
      .where(and(gt(s.doctorSlots.startsAt, now), isNull(s.appointments.id)));
    const stale = free.filter((f) => !wantedKeys.has(key(f))).map((f) => f.id);
    for (let i = 0; i < stale.length; i += 1000) {
      await tx.delete(s.doctorSlots).where(inArray(s.doctorSlots.id, stale.slice(i, i + 1000)));
    }
    for (let i = 0; i < wanted.length; i += 1000) {
      await tx.insert(s.doctorSlots).values(wanted.slice(i, i + 1000)).onConflictDoNothing({ target: [s.doctorSlots.doctorId, s.doctorSlots.startsAt] });
    }
  });
}

const globalForSlots = globalThis as unknown as { billiSlotSync?: { at: number; running?: Promise<void> } };

// Keep slots topped up: runs syncSlots if it hasn't run in the last hour.
export async function ensureSlots() {
  const state = (globalForSlots.billiSlotSync ??= { at: 0 });
  if (state.running) return state.running;
  if (Date.now() - state.at < 3_600_000) return;
  state.running = syncSlots()
    .then(() => {
      state.at = Date.now();
    })
    .finally(() => {
      state.running = undefined;
    });
  return state.running;
}

// ---------- Reading ----------

export type DoctorHours = { weekday: (typeof WEEKDAY_KEYS)[number]; startsAt: string; endsAt: string; slotMinutes: number; visitType: string | null };

// Every active doctor's hours, by doctor id, in week order.
export async function hoursByDoctor() {
  const rows = await db
    .select({
      doctorId: s.doctorHours.doctorId,
      weekday: s.doctorHours.weekday,
      startsAt: s.doctorHours.startsAt,
      endsAt: s.doctorHours.endsAt,
      slotMinutes: s.doctorHours.slotMinutes,
      visitType: s.visitTypes.slug,
    })
    .from(s.doctorHours)
    .leftJoin(s.visitTypes, eq(s.visitTypes.id, s.doctorHours.visitTypeId))
    .orderBy(asc(s.doctorHours.doctorId), sql`(${s.doctorHours.weekday} + 6) % 7`, asc(s.doctorHours.startsAt));
  const map = new Map<number, { rows: typeof rows; hours: DoctorHours[] }>();
  for (const r of rows) {
    const entry = map.get(r.doctorId) ?? { rows: [], hours: [] };
    entry.rows.push(r);
    entry.hours.push({
      weekday: WEEKDAY_KEYS[r.weekday],
      startsAt: r.startsAt.slice(0, 5),
      endsAt: r.endsAt.slice(0, 5),
      slotMinutes: r.slotMinutes,
      visitType: r.visitType,
    });
    map.set(r.doctorId, entry);
  }
  return {
    hours: (doctorId: number) => map.get(doctorId)?.hours ?? [],
    summary: (doctorId: number) => hoursSummary(map.get(doctorId)?.rows ?? []),
  };
}

async function visitTypeId(slug: string | undefined) {
  if (!slug) return undefined;
  const [vt] = await db.select({ id: s.visitTypes.id }).from(s.visitTypes).where(eq(s.visitTypes.slug, slug));
  if (!vt) throw notFound("Visit type");
  return vt.id;
}

// Free slots: no appointment, past the lead time, open to the visit type.
function freeSlotFilter(opts: { from: Date; to: Date; visitTypeId?: number; doctorId?: number }) {
  return and(
    isNull(s.appointments.id),
    eq(s.doctors.isActive, true),
    gte(s.doctorSlots.startsAt, opts.from),
    lt(s.doctorSlots.startsAt, opts.to),
    opts.doctorId ? eq(s.doctorSlots.doctorId, opts.doctorId) : undefined,
    opts.visitTypeId ? or(isNull(s.doctorSlots.visitTypeId), eq(s.doctorSlots.visitTypeId, opts.visitTypeId)) : undefined,
  );
}

const leadCutoff = () => new Date(Date.now() + LEAD_HOURS * 3_600_000);
const windowEnd = () => clinicInstant(addDays(clinicDate(new Date()), DAYS_AHEAD), "00:00");

const doctorColumns = {
  id: s.doctors.id,
  slug: s.doctors.slug,
  name: s.doctors.name,
  specialty: s.doctors.specialty,
  description: s.doctors.description,
  yearsExperience: s.doctors.yearsExperience,
  photoUrl: s.doctors.photoUrl,
};

// Doctors with their hours and free times. With `date` ("YYYY-MM-DD", clinic time),
// only doctors with a free slot that day, with how many and the first one.
export async function listDoctorAvailability(opts: { date?: string; visitType?: string } = {}) {
  if (opts.date && !/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) throw badRequest("date must look like 2026-12-28.", "invalid_query");
  await ensureSlots();
  const vtId = await visitTypeId(opts.visitType);
  const cutoff = leadCutoff();
  const range = opts.date
    ? { from: new Date(Math.max(clinicInstant(opts.date, "00:00").getTime(), cutoff.getTime())), to: clinicInstant(addDays(opts.date, 1), "00:00") }
    : { from: cutoff, to: windowEnd() };

  const [doctors, hours, free] = await Promise.all([
    db.select(doctorColumns).from(s.doctors).where(eq(s.doctors.isActive, true)).orderBy(asc(s.doctors.id)),
    hoursByDoctor(),
    db
      .select({ doctorId: s.doctorSlots.doctorId, first: sql<Date>`min(${s.doctorSlots.startsAt})`.mapWith(s.doctorSlots.startsAt), count: sql<number>`count(*)::int` })
      .from(s.doctorSlots)
      .innerJoin(s.doctors, eq(s.doctors.id, s.doctorSlots.doctorId))
      .leftJoin(s.appointments, eq(s.appointments.slotId, s.doctorSlots.id))
      .where(freeSlotFilter({ ...range, visitTypeId: vtId }))
      .groupBy(s.doctorSlots.doctorId),
  ]);
  const freeBy = new Map(free.map((f) => [f.doctorId, f]));
  return doctors
    .filter((d) => !opts.date || freeBy.has(d.id))
    .map(({ id, ...d }) => ({
      ...d,
      hours: hours.hours(id),
      hoursSummary: hours.summary(id),
      timeZone: CLINIC_TZ,
      ...(opts.date
        ? { freeSlots: freeBy.get(id)?.count ?? 0, firstFreeAt: freeBy.get(id)?.first ?? null }
        : { nextFreeAt: freeBy.get(id)?.first ?? null }),
    }));
}

// One doctor: details, hours and every free slot in the booking window.
export async function getDoctorAvailability(slug: string, opts: { visitType?: string } = {}) {
  await ensureSlots();
  const [doctor] = await db.select(doctorColumns).from(s.doctors).where(and(eq(s.doctors.slug, slug), eq(s.doctors.isActive, true)));
  if (!doctor) throw notFound("Doctor");
  const vtId = await visitTypeId(opts.visitType);
  const [hours, slots] = await Promise.all([
    hoursByDoctor(),
    db
      .select({ id: s.doctorSlots.id, startsAt: s.doctorSlots.startsAt, endsAt: s.doctorSlots.endsAt, visitType: s.visitTypes.slug })
      .from(s.doctorSlots)
      .innerJoin(s.doctors, eq(s.doctors.id, s.doctorSlots.doctorId))
      .leftJoin(s.appointments, eq(s.appointments.slotId, s.doctorSlots.id))
      .leftJoin(s.visitTypes, eq(s.visitTypes.id, s.doctorSlots.visitTypeId))
      .where(freeSlotFilter({ from: leadCutoff(), to: windowEnd(), visitTypeId: vtId, doctorId: doctor.id }))
      .orderBy(asc(s.doctorSlots.startsAt)),
  ]);
  const { id, ...rest } = doctor;
  return { ...rest, hours: hours.hours(id), hoursSummary: hours.summary(id), timeZone: CLINIC_TZ, freeSlots: slots };
}


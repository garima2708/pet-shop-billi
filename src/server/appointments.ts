// Vet visits. Doctors publish time slots (doctor_slots); an appointment books one by
// pointing at it (appointments.slot_id is unique), and cancelling clears that link so
// the time can be booked again.
//
// - Book, change or cancel until LEAD_HOURS before the visit.
// - Changing keeps the same ref; moving to a slot of another doctor changes doctor.
// - The visit fee is copied at booking and paid at the visit, so nothing is charged
//   or refunded here.
// - Medicines asked for with the visit are noted for the doctor, who checks they suit
//   the cat; they are not charged or taken from stock here.
import { and, asc, desc, eq, gt, gte, inArray, isNull, lt, ne, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { badRequest, conflict, notFound } from "./http";
import { ensureSlots, LEAD_HOURS } from "./availability";
import { newRef, type Tx } from "./orders";

export { LEAD_HOURS };
const leadCutoff = () => new Date(Date.now() + LEAD_HOURS * 3_600_000);

// ---------- Visit types and free slots (public); doctors are in availability.ts ----------

export function listVisitTypes() {
  return db
    .select({
      slug: s.visitTypes.slug,
      name: s.visitTypes.name,
      info: s.visitTypes.info,
      mode: s.visitTypes.mode,
      feeCents: s.visitTypes.feeCents,
      durationMin: s.visitTypes.durationMin,
    })
    .from(s.visitTypes)
    .orderBy(asc(s.visitTypes.id));
}

export const slotQuery = z.object({
  doctor: z.string().trim().max(100).optional(), // doctors.slug
  visitType: z.string().trim().max(50).optional(), // visit_types.slug
  from: z.iso.datetime({ offset: true }).optional(),
  to: z.iso.datetime({ offset: true }).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
});

export function parseSlotQuery(params: URLSearchParams) {
  const parsed = slotQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw badRequest(`${issue.path.join(".") || "query"}: ${issue.message}`, "invalid_query");
  }
  return parsed.data;
}

// Free slots, soonest first. "Free" = in the future past the lead time, with no
// appointment pointing at it, from an active doctor, and open to the visit type.
export async function listFreeSlots(q: z.infer<typeof slotQuery>) {
  await ensureSlots();
  const cutoff = leadCutoff();
  const from = q.from && new Date(q.from) > cutoff ? new Date(q.from) : cutoff;
  const to = q.to ? new Date(q.to) : new Date(from.getTime() + 14 * 86_400_000);
  let visitTypeId: number | undefined;
  if (q.visitType) {
    const [vt] = await db.select({ id: s.visitTypes.id }).from(s.visitTypes).where(eq(s.visitTypes.slug, q.visitType));
    if (!vt) throw notFound("Visit type");
    visitTypeId = vt.id;
  }
  const rows = await db
    .select({
      id: s.doctorSlots.id,
      doctorSlug: s.doctors.slug,
      doctorName: s.doctors.name,
      startsAt: s.doctorSlots.startsAt,
      endsAt: s.doctorSlots.endsAt,
    })
    .from(s.doctorSlots)
    .innerJoin(s.doctors, eq(s.doctors.id, s.doctorSlots.doctorId))
    .leftJoin(s.appointments, eq(s.appointments.slotId, s.doctorSlots.id))
    .where(
      and(
        isNull(s.appointments.id),
        eq(s.doctors.isActive, true),
        gte(s.doctorSlots.startsAt, from),
        lt(s.doctorSlots.startsAt, to),
        q.doctor ? eq(s.doctors.slug, q.doctor) : undefined,
        visitTypeId ? or(isNull(s.doctorSlots.visitTypeId), eq(s.doctorSlots.visitTypeId, visitTypeId)) : undefined,
      ),
    )
    .orderBy(asc(s.doctorSlots.startsAt), asc(s.doctors.id))
    .limit(q.limit);
  return rows.map(({ doctorSlug, doctorName, ...r }) => ({ ...r, doctor: { slug: doctorSlug, name: doctorName } }));
}

// ---------- Input ----------

const medicinesInput = z
  .array(z.object({ sku: z.string().min(1).max(100), qty: z.number().int().min(1).max(10).default(1) }))
  .max(10);

export const appointmentInput = z.object({
  slotId: z.number().int().positive(),
  visitType: z.string().trim().min(1).max(50), // visit_types.slug: clinic | home | video
  catId: z.number().int().positive(),
  reason: z.string().trim().min(1).max(100),
  concerns: z.string().trim().max(2000).nullish(),
  homeAddress: z.string().trim().max(1000).nullish(), // home visits; defaults to the customer's address
  medicines: medicinesInput.optional(),
});

export const appointmentPatch = appointmentInput
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

export const cancelInput = z.object({ reason: z.string().trim().min(1).max(500).default("Cancelled by customer") });

// ---------- Booking, changing, cancelling ----------

async function lockFreeSlot(tx: Tx, slotId: number, visitTypeId: number, exceptAppointmentId?: number) {
  const [slot] = await tx
    .select({
      id: s.doctorSlots.id,
      doctorId: s.doctorSlots.doctorId,
      visitTypeId: s.doctorSlots.visitTypeId,
      startsAt: s.doctorSlots.startsAt,
      endsAt: s.doctorSlots.endsAt,
      doctorActive: s.doctors.isActive,
    })
    .from(s.doctorSlots)
    .innerJoin(s.doctors, eq(s.doctors.id, s.doctorSlots.doctorId))
    .where(eq(s.doctorSlots.id, slotId))
    .for("update", { of: s.doctorSlots });
  if (!slot || !slot.doctorActive) throw notFound("Slot");
  if (slot.startsAt < leadCutoff()) throw conflict(`Book at least ${LEAD_HOURS} hours ahead.`, "slot_too_soon");
  if (slot.visitTypeId && slot.visitTypeId !== visitTypeId) throw conflict("That time isn't open for this kind of visit.", "slot_wrong_visit_type");
  const [taken] = await tx
    .select({ id: s.appointments.id })
    .from(s.appointments)
    .where(and(eq(s.appointments.slotId, slotId), exceptAppointmentId ? ne(s.appointments.id, exceptAppointmentId) : undefined));
  if (taken) throw conflict("That time has just been taken. Pick another.", "slot_taken");
  return slot;
}

async function visitTypeBySlug(tx: Tx, slug: string) {
  const [vt] = await tx.select().from(s.visitTypes).where(eq(s.visitTypes.slug, slug));
  if (!vt) throw badRequest(`Unknown visit type "${slug}".`, "unknown_visit_type");
  return vt;
}

async function ownCat(tx: Tx, userId: number, catId: number) {
  const [cat] = await tx.select({ id: s.cats.id }).from(s.cats).where(and(eq(s.cats.id, catId), eq(s.cats.userId, userId)));
  if (!cat) throw badRequest("That cat isn't on your account.", "unknown_cat");
}

// Home visits need an address: the one given, else the customer's saved address.
async function homeAddressFor(tx: Tx, userId: number, slug: string, given: string | null | undefined) {
  if (slug !== "home") return null;
  if (given) return given;
  const [user] = await tx.select({ address: s.users.address }).from(s.users).where(eq(s.users.id, userId));
  if (!user?.address) throw badRequest("A home visit needs an address.", "address_required");
  return user.address;
}

async function setMedicines(tx: Tx, appointmentId: number, medicines: z.infer<typeof medicinesInput>) {
  await tx.delete(s.appointmentMedicines).where(eq(s.appointmentMedicines.appointmentId, appointmentId));
  if (!medicines.length) return;
  const qty = new Map<string, number>();
  for (const m of medicines) qty.set(m.sku, (qty.get(m.sku) ?? 0) + m.qty);
  const variants = await tx
    .select({ id: s.productVariants.id, sku: s.productVariants.sku, priceCents: s.productVariants.priceCents })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(and(inArray(s.productVariants.sku, [...qty.keys()]), eq(s.products.category, "pharmacy"), eq(s.products.isActive, true)));
  const missing = [...qty.keys()].filter((sku) => !variants.some((v) => v.sku === sku));
  if (missing.length) throw badRequest(`Not a pharmacy item we sell: ${missing.join(", ")}.`, "unknown_medicine");
  await tx
    .insert(s.appointmentMedicines)
    .values(variants.map((v) => ({ appointmentId, variantId: v.id, qty: qty.get(v.sku)!, priceCents: v.priceCents })));
}

export async function bookAppointment(userId: number, input: z.infer<typeof appointmentInput>) {
  const ref = await db.transaction(async (tx) => {
    const vt = await visitTypeBySlug(tx, input.visitType);
    await ownCat(tx, userId, input.catId);
    const slot = await lockFreeSlot(tx, input.slotId, vt.id);
    const [appt] = await tx
      .insert(s.appointments)
      .values({
        ref: newRef("AP"),
        userId,
        catId: input.catId,
        doctorId: slot.doctorId,
        visitTypeId: vt.id,
        slotId: slot.id,
        startsAt: slot.startsAt,
        endsAt: slot.endsAt,
        reason: input.reason,
        concerns: input.concerns ?? null,
        homeAddress: await homeAddressFor(tx, userId, vt.slug, input.homeAddress),
        feeCents: vt.feeCents,
      })
      .returning({ id: s.appointments.id, ref: s.appointments.ref });
    if (input.medicines) await setMedicines(tx, appt.id, input.medicines);
    return appt.ref;
  });
  return getAppointment({ ref, userId });
}

async function lockChangeable(tx: Tx, userId: number, ref: string) {
  const [appt] = await tx
    .select()
    .from(s.appointments)
    .where(and(eq(s.appointments.ref, ref), eq(s.appointments.userId, userId)))
    .for("update");
  if (!appt) throw notFound("Appointment");
  if (appt.status !== "booked" && appt.status !== "confirmed") {
    throw conflict(`This visit is ${appt.status.replace("_", " ")}, so it can't be changed.`, "not_changeable");
  }
  if (appt.startsAt < leadCutoff()) {
    throw conflict(`Visits can be changed or cancelled up to ${LEAD_HOURS} hours before they start.`, "too_late_to_change");
  }
  return appt;
}

export async function updateAppointment(userId: number, ref: string, patch: z.infer<typeof appointmentPatch>) {
  await db.transaction(async (tx) => {
    const appt = await lockChangeable(tx, userId, ref);
    const set: Partial<typeof s.appointments.$inferInsert> = {};

    const vt = patch.visitType
      ? await visitTypeBySlug(tx, patch.visitType)
      : (await tx.select().from(s.visitTypes).where(eq(s.visitTypes.id, appt.visitTypeId)))[0];
    if (patch.visitType && vt.id !== appt.visitTypeId) {
      set.visitTypeId = vt.id;
      set.feeCents = vt.feeCents;
    }
    // A new visit type must still fit the slot, so re-check the slot whenever either changes.
    if (patch.slotId || set.visitTypeId) {
      const slot = await lockFreeSlot(tx, patch.slotId ?? appt.slotId!, vt.id, appt.id);
      Object.assign(set, { slotId: slot.id, doctorId: slot.doctorId, startsAt: slot.startsAt, endsAt: slot.endsAt });
    }
    if (patch.catId) {
      await ownCat(tx, userId, patch.catId);
      set.catId = patch.catId;
    }
    if (patch.reason) set.reason = patch.reason;
    if (patch.concerns !== undefined) set.concerns = patch.concerns;
    if (patch.homeAddress !== undefined || set.visitTypeId) {
      set.homeAddress = await homeAddressFor(tx, userId, vt.slug, patch.homeAddress === undefined ? appt.homeAddress : patch.homeAddress);
    }
    if (Object.keys(set).length) await tx.update(s.appointments).set(set).where(eq(s.appointments.id, appt.id));
    if (patch.medicines) await setMedicines(tx, appt.id, patch.medicines);
  });
  return getAppointment({ ref, userId });
}

export async function cancelAppointment(userId: number, ref: string, reason: string) {
  await db.transaction(async (tx) => {
    const appt = await lockChangeable(tx, userId, ref);
    await tx
      .update(s.appointments)
      .set({ status: "cancelled", cancelledAt: new Date(), cancelledBy: "customer", cancelReason: reason, slotId: null })
      .where(eq(s.appointments.id, appt.id));
  });
  return getAppointment({ ref, userId });
}

// ---------- Reading ----------

const summaryColumns = {
  id: s.appointments.id,
  ref: s.appointments.ref,
  status: s.appointments.status,
  startsAt: s.appointments.startsAt,
  endsAt: s.appointments.endsAt,
  doctorSlug: s.doctors.slug,
  doctorName: s.doctors.name,
  visitTypeSlug: s.visitTypes.slug,
  visitTypeName: s.visitTypes.name,
  visitTypeMode: s.visitTypes.mode,
  catId: s.appointments.catId,
  catName: s.cats.name,
  reason: s.appointments.reason,
  feeCents: s.appointments.feeCents,
};

function summaryQuery() {
  return db
    .select(summaryColumns)
    .from(s.appointments)
    .innerJoin(s.doctors, eq(s.doctors.id, s.appointments.doctorId))
    .innerJoin(s.visitTypes, eq(s.visitTypes.id, s.appointments.visitTypeId))
    .innerJoin(s.cats, eq(s.cats.id, s.appointments.catId));
}

type SummaryRow = Awaited<ReturnType<ReturnType<typeof summaryQuery>["execute"]>>[number];

const toSummary = ({ id: _, doctorSlug, doctorName, visitTypeSlug, visitTypeName, visitTypeMode, catId, catName, ...a }: SummaryRow) => ({
  ...a,
  doctor: { slug: doctorSlug, name: doctorName },
  visitType: { slug: visitTypeSlug, name: visitTypeName, mode: visitTypeMode },
  cat: { id: catId, name: catName },
});

// upcoming: booked or confirmed visits that haven't started, soonest first.
// Otherwise every visit, latest first.
export async function listAppointments(userId: number, { upcoming = false } = {}) {
  const rows = await summaryQuery()
    .where(
      and(
        eq(s.appointments.userId, userId),
        upcoming ? inArray(s.appointments.status, ["booked", "confirmed"]) : undefined,
        upcoming ? gt(s.appointments.startsAt, new Date()) : undefined,
      ),
    )
    .orderBy(upcoming ? asc(s.appointments.startsAt) : desc(s.appointments.startsAt))
    .limit(100);
  return rows.map(toSummary);
}

export async function getAppointment({ ref, userId }: { ref: string; userId: number }) {
  const [row] = await summaryQuery().where(and(eq(s.appointments.ref, ref), eq(s.appointments.userId, userId)));
  if (!row) throw notFound("Appointment");
  const [[extra], medicines] = await Promise.all([
    db
      .select({
        concerns: s.appointments.concerns,
        homeAddress: s.appointments.homeAddress,
        meetingUrl: s.appointments.meetingUrl,
        cancelledAt: s.appointments.cancelledAt,
        cancelReason: s.appointments.cancelReason,
        createdAt: s.appointments.createdAt,
        updatedAt: s.appointments.updatedAt,
      })
      .from(s.appointments)
      .where(eq(s.appointments.id, row.id)),
    db
      .select({
        sku: s.productVariants.sku,
        productName: s.products.name,
        size: s.productVariants.sizeLabel,
        qty: s.appointmentMedicines.qty,
        priceCents: s.appointmentMedicines.priceCents,
      })
      .from(s.appointmentMedicines)
      .innerJoin(s.productVariants, eq(s.productVariants.id, s.appointmentMedicines.variantId))
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .where(eq(s.appointmentMedicines.appointmentId, row.id))
      .orderBy(asc(s.products.name)),
  ]);
  const canChange = (row.status === "booked" || row.status === "confirmed") && row.startsAt >= leadCutoff();
  return { ...toSummary(row), ...extra, medicines, canChange };
}

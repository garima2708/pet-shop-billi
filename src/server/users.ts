// Customers and their cats. Accounts themselves are created by Better Auth
// (lib/auth.ts); this covers profile details and cats. A customer can have any number of cats; orders, visits,
// prescriptions and reviews can each point at one of them.
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { conflict, notFound } from "./http";

// ---------- Input ----------

const hex = z.string().regex(/^#[0-9A-Fa-f]{6}$/, "Use a colour like #F58A1F.");
const isoDate = z.iso.date();

export const catInput = z.object({
  name: z.string().trim().min(1).max(100),
  birthday: isoDate.refine((d) => d <= new Date().toISOString().slice(0, 10), "Birthday can't be in the future.").nullish(),
  weightKg: z.number().positive().max(99.99).nullish(),
  coat: hex.nullish(),
  isNeutered: z.boolean().nullish(),
  avoids: z.string().trim().max(200).nullish(),
  description: z.string().trim().max(100).nullish(), // "Ginger tabby"
  livesIndoors: z.boolean().nullish(),
  markColour: hex.nullish(),
});
export const catPatch = catInput.partial().refine((v) => Object.keys(v).length > 0, "Nothing to change.");

const userFields = {
  name: z.string().trim().min(1).max(200),
  phone: z.string().trim().max(30).nullish(),
  address: z.string().trim().max(1000).nullish(),
};
export const userPatch = z
  .object(userFields)
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change.");

type CatInput = z.infer<typeof catInput>;

// numeric columns travel as strings.
const catValues = (c: Partial<CatInput>) => ({
  ...c,
  weightKg: c.weightKg === undefined ? undefined : c.weightKg === null ? null : c.weightKg.toFixed(2),
});

// ---------- Output ----------

const catColumns = {
  id: s.cats.id,
  name: s.cats.name,
  birthday: s.cats.birthday,
  weightKg: sql<number | null>`${s.cats.weightKg}::float8`,
  coat: s.cats.coat,
  isNeutered: s.cats.isNeutered,
  avoids: s.cats.avoids,
  description: s.cats.description,
  livesIndoors: s.cats.livesIndoors,
  markColour: s.cats.markColour,
  createdAt: s.cats.createdAt,
};
const userColumns = {
  id: s.users.id,
  name: s.users.name,
  email: s.users.email,
  phone: s.users.phone,
  address: s.users.address,
  createdAt: s.users.createdAt,
};

// ---------- Users ----------

export async function getUser(userId: number) {
  const [user] = await db.select(userColumns).from(s.users).where(eq(s.users.id, userId));
  if (!user) throw notFound("Customer");
  return { ...user, cats: await listCats(userId) };
}

export async function updateUser(userId: number, patch: z.infer<typeof userPatch>) {
  const [row] = await db.update(s.users).set(patch).where(eq(s.users.id, userId)).returning(userColumns);
  if (!row) throw notFound("Customer");
  return row;
}

// ---------- Cats ----------

export function listCats(userId: number) {
  return db.select(catColumns).from(s.cats).where(eq(s.cats.userId, userId)).orderBy(asc(s.cats.createdAt), asc(s.cats.id));
}

export async function getCat(userId: number, catId: number) {
  const [cat] = await db.select(catColumns).from(s.cats).where(and(eq(s.cats.id, catId), eq(s.cats.userId, userId)));
  if (!cat) throw notFound("Cat");
  return cat;
}

export async function addCat(userId: number, input: CatInput) {
  const [cat] = await db.insert(s.cats).values({ ...catValues(input), name: input.name, userId }).returning(catColumns);
  return cat;
}

export async function updateCat(userId: number, catId: number, patch: Partial<CatInput>) {
  const [cat] = await db
    .update(s.cats)
    .set(catValues(patch))
    .where(and(eq(s.cats.id, catId), eq(s.cats.userId, userId)))
    .returning(catColumns);
  if (!cat) throw notFound("Cat");
  return cat;
}

// Reviews and order lines let go of a removed cat; vet visits and prescriptions are
// medical records and keep it, so a cat with those can't be removed.
export async function removeCat(userId: number, catId: number) {
  await getCat(userId, catId);
  const [[visit], [rx]] = await Promise.all([
    db.select({ id: s.appointments.id }).from(s.appointments).where(eq(s.appointments.catId, catId)).limit(1),
    db.select({ id: s.prescriptions.id }).from(s.prescriptions).where(eq(s.prescriptions.catId, catId)).limit(1),
  ]);
  if (visit || rx) throw conflict("This cat has vet visits or prescriptions on file, so it can't be removed.", "cat_has_records");
  const deleted = await db
    .delete(s.cats)
    .where(and(eq(s.cats.id, catId), eq(s.cats.userId, userId)))
    .returning({ id: s.cats.id });
  if (!deleted.length) throw notFound("Cat");
}

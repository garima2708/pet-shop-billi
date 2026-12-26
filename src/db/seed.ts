// Loads the initial rows in src/db/seed-data into Postgres: the catalogue, doctors,
// sample people, cats, orders and reviews. The app never reads seed-data itself; it
// reads Postgres. Run `npm run db:seed` to (re)apply them, for example after losing
// the database. It EMPTIES EVERY TABLE first, including real orders and accounts.
// The data files are shaped like the tables; this only swaps slugs (and emails,
// cat names) for ids.
import "dotenv/config";
import { hashPassword } from "better-auth/crypto";
import productSources from "../../public/products/sources.json";
import { db, pool } from "./index";
import * as s from "./schema";
import { syncSlots } from "../server/availability";
import { WEEKDAY_KEYS } from "../lib/hours";
import { benefits } from "./seed-data/benefits";
import { brands } from "./seed-data/brands";
import { categories } from "./seed-data/categories";
import { appointments, doctors, visitTypes } from "./seed-data/doctors";
import { doctorHours } from "./seed-data/doctor-hours";
import { foodTypes } from "./seed-data/food-types";
import { sampleOrders } from "./seed-data/orders";
import { cats, users } from "./seed-data/people";
import { picks } from "./seed-data/picks";
import { products } from "./seed-data/products";
import { reviewers, sampleReviews } from "./seed-data/reviews";

const sources: Record<string, { name: string; url: string; ingredientLabels?: string[] }> = productSources;

// Look up an inserted row's id by a key, failing loudly on a typo in the data.
const idBy = <T extends { id: number }>(rows: T[], key: (r: T) => string, what: string) => {
  const map = new Map(rows.map((r) => [key(r), r.id]));
  return (k: string) => {
    const id = map.get(k);
    if (id === undefined) throw new Error(`Unknown ${what}: ${k}`);
    return id;
  };
};

async function wipe() {
  const { rows } = await pool.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  await pool.query(`TRUNCATE ${rows.map((r) => `"public"."${r.tablename}"`).join(", ")} RESTART IDENTITY CASCADE`);
}

async function main() {
  await wipe();

  // ---------- Catalogue ----------
  await db.insert(s.categories).values(categories.map((c, sortOrder) => ({ ...c, sortOrder })));
  const brandId = idBy(await db.insert(s.brands).values(brands).returning(), (r) => r.slug, "brand");
  const foodTypeId = idBy(
    await db
      .insert(s.foodTypes)
      // art is page-only (the table has no art columns); sort order is the list order.
      .values(
        foodTypes.map((t, sortOrder) => ({
          slug: t.slug,
          name: t.name,
          description: t.description,
          greatFor: t.greatFor,
          imageUrl: t.imageUrl,
          imageCredit: t.imageCredit,
          artKind: t.art.kind,
          artTone: t.art.tone,
          sortOrder,
        })),
      )
      .returning(),
    (r) => r.slug,
    "food type",
  );
  const benefitId = idBy(await db.insert(s.benefits).values(benefits).returning(), (r) => r.slug, "benefit");

  const productIds = new Map<string, number>();
  for (const { brand, foodType, lifeStages, benefits: needs, variants, pharmacy, litter, toy, ...row } of products) {
    const [p] = await db
      .insert(s.products)
      .values({
        ...row,
        brandId: brandId(brand),
        foodTypeId: foodType ? foodTypeId(foodType) : null,
        sourceName: sources[row.slug]?.name ?? null,
        sourceUrl: sources[row.slug]?.url ?? null,
        labelImageUrls: sources[row.slug]?.ingredientLabels ?? null,
      })
      .returning();
    const productId = p.id;
    productIds.set(p.slug, productId);

    await db.insert(s.productVariants).values(variants.map((v) => ({ ...v, productId })));
    if (lifeStages?.length) await db.insert(s.productLifeStages).values(lifeStages.map((stage) => ({ productId, stage })));
    if (needs?.length) await db.insert(s.productBenefits).values(needs.map((b) => ({ productId, benefitId: benefitId(b) })));
    if (pharmacy) await db.insert(s.pharmacyDetails).values({ ...pharmacy, productId });
    if (litter) {
      const { features, materials, ...details } = litter;
      await db.insert(s.litterDetails).values({ ...details, productId });
      if (features.length) await db.insert(s.litterFeatures).values(features.map((feature) => ({ productId, feature })));
      if (materials.length) await db.insert(s.litterMaterials).values(materials.map((material) => ({ productId, material })));
    }
    if (toy) {
      const { materials, ...details } = toy;
      await db.insert(s.toyDetails).values({ ...details, productId });
      if (materials.length) await db.insert(s.toyMaterials).values(materials.map((material) => ({ productId, material })));
    }
  }

  const productId = (slug: string) => {
    const id = productIds.get(slug);
    if (id === undefined) throw new Error(`Unknown product: ${slug}`);
    return id;
  };

  // ---------- Product picks ----------
  await db.insert(s.productPicks).values(
    Object.entries(picks).flatMap(([list, slugs]) => slugs.map((slug, position) => ({ list, productId: productId(slug), position }))),
  );

  // ---------- People and cats ----------
  // The sample customer signs in with SAMPLE_PASSWORD (default below), for local testing only.
  // Passwords are Better Auth "credential" accounts, hashed the way Better Auth does.
  const userRows = await db.insert(s.users).values(users).returning();
  const userId = idBy(userRows, (r) => r.email, "user");
  const password = await hashPassword(process.env.SAMPLE_PASSWORD || "billi-sample-cat");
  await db.insert(s.accounts).values(userRows.map((u) => ({ userId: u.id, providerId: "credential", accountId: String(u.id), password })));

  const catId = idBy(
    await db
      .insert(s.cats)
      .values(cats.map(({ owner, usualFood, care: _c, medicines: _m, ...c }) => ({ ...c, userId: userId(owner), usualFoodId: usualFood ? productId(usualFood) : null })))
      .returning(),
    (r) => `${r.userId}|${r.name}`,
    "cat",
  );
  const catKey = (owner: string, name: string) => catId(`${userId(owner)}|${name}`);
  const care = cats.flatMap((c) => (c.care ?? []).map((e) => ({ ...e, catId: catKey(c.owner, c.name) })));
  if (care.length) await db.insert(s.catCareEvents).values(care);
  const meds = cats.flatMap((c) =>
    (c.medicines ?? []).map((m) => ({ catId: catKey(c.owner, c.name), name: m.name, productId: m.product ? productId(m.product) : null, nextDoseOn: m.nextDoseOn ?? null })),
  );
  if (meds.length) await db.insert(s.catMedicines).values(meds);

  // ---------- Sample orders (paid, with a simulated payment) ----------
  const variantIds = await db.select({ id: s.productVariants.id, sku: s.productVariants.sku }).from(s.productVariants);
  const address = { shipName: "Asha Verma", shipLine1: "1420 Larkin St", shipLine2: "Apt 3B", shipCity: "San Francisco", shipState: "CA", shipPostalCode: "94109" };
  for (const o of sampleOrders) {
    const lines = o.lines.map((l) => {
      const p = products.find((x) => x.slug === l.product);
      if (!p) throw new Error(`Unknown product: ${l.product}`);
      const sizeLabel = [...new Set(p.variants.map((v) => v.sizeLabel))][l.size ?? 0];
      // The named flavour, else the first flavour sold in that size (as the shop picks it).
      const v = p.variants.find((x) => x.sizeLabel === sizeLabel && (!l.flavour || x.flavour === l.flavour));
      if (!v) throw new Error(`No ${l.flavour ?? ""} ${sizeLabel} variant of ${l.product}`);
      return { l, p, v };
    });
    const subtotalCents = lines.reduce((sum, { l, v }) => sum + v.priceCents * (l.qty ?? 1), 0);
    const shippingCents = subtotalCents >= 4900 ? 0 : 495;
    const placedAt = new Date(o.placedAt);
    const [order] = await db
      .insert(s.orders)
      .values({
        ref: o.ref,
        userId: userId(o.owner),
        status: o.status,
        subtotalCents,
        shippingCents,
        totalCents: subtotalCents + shippingCents,
        ...address,
        carrier: o.shippedAt ? "UPS" : null,
        trackingNumber: o.shippedAt ? `1Z999AA1${o.ref.slice(3)}0000` : null,
        paidAt: placedAt,
        shippedAt: o.shippedAt ? new Date(o.shippedAt) : null,
        deliveredAt: o.deliveredAt ? new Date(o.deliveredAt) : null,
        createdAt: placedAt,
      })
      .returning();
    await db.insert(s.orderItems).values(
      lines.map(({ l, p, v }) => ({
        orderId: order.id,
        variantId: variantIds.find((x) => x.sku === v.sku)!.id,
        catId: l.cat ? catKey(o.owner, l.cat) : null,
        sku: v.sku,
        productName: p.name,
        variantLabel: [v.flavour, v.strength, v.sizeLabel].filter(Boolean).join(", "),
        unitPriceCents: v.priceCents,
        qty: l.qty ?? 1,
      })),
    );
    await db.insert(s.payments).values({ orderId: order.id, provider: "simulated", status: "succeeded", amountCents: order.totalCents, createdAt: placedAt });
  }

  // ---------- Sample reviews (fictional customers, see src/data/reviews.ts) ----------
  const reviewerId = idBy(
    await db
      .insert(s.users)
      .values(reviewers.map((r) => ({ name: r.name, email: r.email })))
      .returning(),
    (r) => r.email,
    "reviewer",
  );
  const reviewRows = sampleReviews(products).map(({ product, reviewer, ...r }) => ({ ...r, productId: productId(product), userId: reviewerId(reviewer) }));
  for (let i = 0; i < reviewRows.length; i += 1000) await db.insert(s.productReviews).values(reviewRows.slice(i, i + 1000));

  // ---------- Doctors and bookings ----------
  const doctorRows = await db.insert(s.doctors).values(doctors).returning();
  const doctorId = idBy(doctorRows, (r) => r.slug, "doctor");
  const visitTypeId = idBy(await db.insert(s.visitTypes).values(visitTypes).returning(), (r) => r.slug, "visit type");

  // Weekly hours, then the free slots made from them (the next 14 days).
  await db.insert(s.doctorHours).values(
    doctorHours.flatMap(({ doctor, days, visitType, ...h }) =>
      days.map((day) => ({ ...h, doctorId: doctorId(doctor), weekday: WEEKDAY_KEYS.indexOf(day), visitTypeId: visitType ? visitTypeId(visitType) : null })),
    ),
  );
  await syncSlots();
  const slotRows = await db.select().from(s.doctorSlots);

  for (const { owner, cat, doctor, visitType, ...a } of appointments) {
    const uid = userId(owner);
    const did = doctorId(doctor);
    const slot = slotRows.find((x) => x.doctorId === did && x.startsAt.getTime() === new Date(a.startsAt).getTime());
    await db.insert(s.appointments).values({
      ...a,
      userId: uid,
      catId: catId(`${uid}|${cat}`),
      doctorId: did,
      visitTypeId: visitTypeId(visitType),
      slotId: slot?.id ?? null, // pointing at the slot is what books it
    });
  }

  const { rows } = await pool.query(`
    SELECT (SELECT count(*) FROM products) products, (SELECT count(*) FROM product_variants) variants,
           (SELECT count(*) FROM brands) brands, (SELECT count(*) FROM doctor_hours) doctor_hours, (SELECT count(*) FROM doctor_slots) slots,
           (SELECT count(*) FROM appointments) appointments, (SELECT count(*) FROM product_reviews) reviews,
           (SELECT count(*) FROM orders) orders, (SELECT count(*) FROM product_picks) picks, (SELECT count(*) FROM categories) categories`);
  console.log(rows[0]);
}

main()
  .then(() => pool.end())
  .catch(async (e) => {
    console.error(e);
    await pool.end();
    process.exit(1);
  });

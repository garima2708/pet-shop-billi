// The catalogue, read from Postgres: categories, products, food types, doctors and
// visit types. Cached (tag CATALOG_TAG): after changing catalogue rows, call
// updateTag(CATALOG_TAG) or wait up to an hour for pages to pick them up.
import { and, asc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { hoursByDoctor } from "@/server/availability";
import {
  AGE_LABEL,
  TEXTURE_LABEL,
  type Category,
  type CategorySlug,
  type Doctor,
  type FoodType,
  type Product,
  type VisitType,
} from "./catalog-types";

export const CATALOG_TAG = "catalog";

const unique = <T,>(xs: T[]) => [...new Set(xs)];
const groupBy = <T,>(rows: T[], key: (r: T) => number) => {
  const map = new Map<number, T[]>();
  for (const r of rows) map.set(key(r), [...(map.get(key(r)) ?? []), r]);
  return map;
};

// Every product on sale, in catalogue order, in the shape the pages use.
export async function getProducts(): Promise<Product[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);

  const [rows, variants, stages, needs, pharmacy, litter, toys] = await Promise.all([
    db
      .select({ p: s.products, foodType: s.foodTypes.slug })
      .from(s.products)
      .leftJoin(s.foodTypes, eq(s.foodTypes.id, s.products.foodTypeId))
      .where(eq(s.products.isActive, true))
      .orderBy(asc(s.products.id)),
    db
      .select({ productId: s.productVariants.productId, flavour: s.productVariants.flavour, sizeLabel: s.productVariants.sizeLabel, priceCents: s.productVariants.priceCents })
      .from(s.productVariants)
      .orderBy(asc(s.productVariants.id)),
    db.select().from(s.productLifeStages).orderBy(asc(s.productLifeStages.productId), asc(s.productLifeStages.stage)),
    db
      .select({ productId: s.productBenefits.productId, name: s.benefits.name })
      .from(s.productBenefits)
      .innerJoin(s.benefits, eq(s.benefits.id, s.productBenefits.benefitId))
      .orderBy(asc(s.productBenefits.productId), asc(s.benefits.id)),
    db.select().from(s.pharmacyDetails),
    db.select().from(s.litterDetails),
    db.select().from(s.toyDetails),
  ]);

  const variantsBy = groupBy(variants, (v) => v.productId);
  const stagesBy = groupBy(stages, (v) => v.productId!);
  const needsBy = groupBy(needs, (v) => v.productId!);
  const pharmacyBy = new Map(pharmacy.map((r) => [r.productId, r]));
  const litterBy = new Map(litter.map((r) => [r.productId, r]));
  const toyBy = new Map(toys.map((r) => [r.productId, r]));

  return rows.map(({ p, foodType }) => {
    const vs = variantsBy.get(p.id) ?? [];
    const rx = pharmacyBy.get(p.id);
    const lit = litterBy.get(p.id);
    const toy = toyBy.get(p.id);
    const flavours = unique(vs.flatMap((v) => (v.flavour ? [v.flavour] : [])));
    // One price per pack size (every flavour costs the same today).
    const sizes = unique(vs.map((v) => v.sizeLabel)).map((label) => ({ label, price: vs.find((v) => v.sizeLabel === label)!.priceCents }));
    const stage = stagesBy.get(p.id)?.[0]?.stage;
    const age = stage ? AGE_LABEL[stage] : undefined;
    // Treats have no texture; their kind (Crunchy, Lickable…) is the filter.
    const texture = p.texture ? TEXTURE_LABEL[p.texture] : foodType === "treats" ? (p.subtype ?? undefined) : undefined;
    const need = needsBy.get(p.id)?.[0]?.name;
    const isMeal = p.category === "food" && foodType !== "treats";
    // The buy box shows a short subtitle above the price.
    const firstSentence = p.description.split(/(?<!\bDr)\. /, 1)[0].replace(/\.$/, "");
    const ingredients = p.category === "pharmacy" && rx?.activeIngredients ? [rx.activeIngredients, p.ingredients].filter(Boolean).join(". ") : p.ingredients;
    const howTo =
      p.feedingInstructions ??
      (rx && [rx.dosageInstructions, rx.storageInstructions].filter(Boolean).join(" ")) ??
      (lit && [lit.usageInstructions, lit.disposalInstructions].filter(Boolean).join(" ")) ??
      toy?.instructions ??
      undefined;
    return {
      slug: p.slug,
      name: p.name,
      category: p.category,
      subtype: p.subtype ?? "",
      info: isMeal ? [age, (need ?? texture)?.toLowerCase()].filter(Boolean).join(", ") || firstSentence : firstSentence,
      kind: p.artKind ?? "bag",
      tone: p.artTone ?? "#F58A1F",
      sizes,
      flavours: flavours.length ? flavours : undefined,
      foodType: foodType ?? undefined,
      age,
      texture,
      need,
      isVetDiet: p.isVetDiet || undefined,
      rx: p.category === "pharmacy" ? (rx?.prescriptionRequired ?? false) : undefined,
      description: p.description,
      ingredients: ingredients ?? undefined,
      howTo: howTo || undefined,
      imageUrl: p.imageUrl,
      source:
        p.sourceName && p.sourceUrl
          ? { name: p.sourceName, url: p.sourceUrl, ...(p.labelImageUrls?.length ? { ingredientLabels: p.labelImageUrls } : {}) }
          : undefined,
    } satisfies Product;
  });
}

export async function getProduct(slug: string) {
  return (await getProducts()).find((p) => p.slug === slug);
}

export async function productsIn(category: CategorySlug) {
  return (await getProducts()).filter((p) => p.category === category);
}

// Products by slug, in the order given, skipping any not on sale.
export async function productsBySlugs(slugs: string[]) {
  const all = await getProducts();
  return slugs.flatMap((slug) => all.find((p) => p.slug === slug) ?? []);
}

// A hand-picked list (product_picks), in order: "home-food", "home-toys",
// "booking-medicines", "ask-food", "ask-treats", "ask-litter", "ask-toys", "ask-pharmacy".
export async function getPicks(list: string) {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const rows = await db
    .select({ slug: s.products.slug })
    .from(s.productPicks)
    .innerJoin(s.products, eq(s.products.id, s.productPicks.productId))
    .where(and(eq(s.productPicks.list, list), eq(s.products.isActive, true)))
    .orderBy(asc(s.productPicks.position));
  return productsBySlugs(rows.map((r) => r.slug));
}

export async function getCategories(): Promise<Category[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const rows = await db.select().from(s.categories).orderBy(asc(s.categories.sortOrder));
  return rows.map((c) => ({ slug: c.slug, name: c.name, title: c.title, blurb: c.blurb, shelfBlurb: c.shelfBlurb, filterLabel: c.filterLabel, art: { kind: c.artKind, tone: c.artTone } }));
}

export async function getCategory(slug: CategorySlug) {
  const category = (await getCategories()).find((c) => c.slug === slug);
  if (!category) throw new Error(`Category ${slug} is missing from the categories table.`);
  return category;
}

export async function getFoodTypes(): Promise<FoodType[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const rows = await db.select().from(s.foodTypes).orderBy(asc(s.foodTypes.sortOrder), asc(s.foodTypes.id));
  return rows.map((t) => ({
    slug: t.slug,
    name: t.name,
    description: t.description,
    greatFor: t.greatFor,
    imageUrl: t.imageUrl,
    imageCredit: t.imageCredit,
    art: { kind: t.artKind ?? "bag", tone: t.artTone ?? "#F58A1F" },
  }));
}

export async function getDoctors(): Promise<Doctor[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  const [rows, hours] = await Promise.all([
    db
      .select({
        id: s.doctors.id,
        slug: s.doctors.slug,
        name: s.doctors.name,
        description: s.doctors.description,
        specialty: s.doctors.specialty,
        photoUrl: s.doctors.photoUrl,
        yearsExperience: s.doctors.yearsExperience,
      })
      .from(s.doctors)
      .where(eq(s.doctors.isActive, true))
      .orderBy(asc(s.doctors.id)),
    hoursByDoctor(),
  ]);
  return rows.map(({ id, ...d }) => ({ ...d, hours: hours.summary(id) }));
}

export async function getVisitTypes(): Promise<VisitType[]> {
  "use cache";
  cacheLife("hours");
  cacheTag(CATALOG_TAG);
  return db
    .select({ slug: s.visitTypes.slug, name: s.visitTypes.name, info: s.visitTypes.info, feeCents: s.visitTypes.feeCents, mode: s.visitTypes.mode })
    .from(s.visitTypes)
    .orderBy(asc(s.visitTypes.id));
}

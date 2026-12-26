// The catalogue for API clients: search and list products with their buyable
// variants (SKUs, prices, stock), and one product in full. Read live from Postgres,
// so stock is current. The website's pages use lib/catalog.ts instead.
import { and, asc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { badRequest, notFound } from "./http";

export const productQuery = z.object({
  q: z.string().trim().max(100).optional(),
  category: z.enum(s.productCategory.enumValues).optional(),
  foodType: z.string().trim().max(50).optional(), // food_types.slug: wet, dry, treats…
  lifeStage: z.enum(s.lifeStage.enumValues).optional(),
  inStock: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export function parseProductQuery(params: URLSearchParams) {
  const parsed = productQuery.safeParse(Object.fromEntries(params));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    throw badRequest(`${issue.path.join(".") || "query"}: ${issue.message}`, "invalid_query");
  }
  return parsed.data;
}

const escapeLike = (v: string) => v.replace(/[\\%_]/g, (c) => `\\${c}`);

const summaryColumns = {
  id: s.products.id,
  slug: s.products.slug,
  name: s.products.name,
  brand: s.brands.name,
  category: s.products.category,
  foodType: s.foodTypes.slug,
  subtype: s.products.subtype,
  isVetDiet: s.products.isVetDiet,
  prescriptionRequired: sql<boolean>`coalesce(${s.pharmacyDetails.prescriptionRequired}, false)`,
  imageUrl: s.products.imageUrl,
  ratingAverage: sql<number | null>`(
    SELECT round(avg(r.rating)::numeric, 1)::float8 FROM product_reviews r
    WHERE r.product_id = "products"."id" AND r.status = 'published')`,
  ratingCount: sql<number>`(
    SELECT count(*)::int FROM product_reviews r WHERE r.product_id = "products"."id" AND r.status = 'published')`,
};

function baseQuery() {
  return db
    .select(summaryColumns)
    .from(s.products)
    .innerJoin(s.brands, eq(s.brands.id, s.products.brandId))
    .leftJoin(s.foodTypes, eq(s.foodTypes.id, s.products.foodTypeId))
    .leftJoin(s.pharmacyDetails, eq(s.pharmacyDetails.productId, s.products.id));
}

async function variantsFor(productIds: number[]) {
  if (!productIds.length) return new Map<number, Variant[]>();
  const rows = await db
    .select({
      productId: s.productVariants.productId,
      sku: s.productVariants.sku,
      flavour: s.productVariants.flavour,
      strength: s.productVariants.strength,
      size: s.productVariants.sizeLabel,
      priceCents: s.productVariants.priceCents,
      listPriceCents: s.productVariants.listPriceCents,
      stock: s.productVariants.stock,
    })
    .from(s.productVariants)
    .where(inArray(s.productVariants.productId, productIds))
    .orderBy(asc(s.productVariants.id));
  const map = new Map<number, Variant[]>();
  for (const { productId, ...v } of rows) {
    const list = map.get(productId) ?? [];
    list.push({ ...v, inStock: v.stock > 0 });
    map.set(productId, list);
  }
  return map;
}

type Variant = {
  sku: string;
  flavour: string | null;
  strength: string | null;
  size: string;
  priceCents: number;
  listPriceCents: number | null;
  stock: number;
  inStock: boolean;
};
type SummaryRow = Awaited<ReturnType<ReturnType<typeof baseQuery>["execute"]>>[number];

const toSummary = ({ id: _, ratingAverage, ratingCount, ...p }: SummaryRow, variants: Variant[]) => ({
  ...p,
  url: `/product/${p.slug}`,
  rating: { average: ratingAverage, count: ratingCount },
  priceFromCents: variants.length ? Math.min(...variants.map((v) => v.priceCents)) : null,
  inStock: variants.some((v) => v.inStock),
  variants,
});

export async function listProducts(query: z.infer<typeof productQuery>) {
  const where: (SQL | undefined)[] = [eq(s.products.isActive, true)];
  if (query.category) where.push(eq(s.products.category, query.category));
  if (query.foodType) where.push(eq(s.foodTypes.slug, query.foodType));
  if (query.lifeStage) {
    where.push(sql`EXISTS (SELECT 1 FROM product_life_stages ls WHERE ls.product_id = "products"."id" AND ls.stage = ${query.lifeStage})`);
  }
  if (query.inStock !== undefined) {
    where.push(
      sql`${query.inStock ? sql`` : sql`NOT`} EXISTS (SELECT 1 FROM product_variants v WHERE v.product_id = "products"."id" AND v.stock > 0)`,
    );
  }
  // Every word must appear in the name, brand, subtype or description.
  const words = (query.q ?? "").split(/\s+/).filter(Boolean).slice(0, 8);
  for (const w of words) {
    const like = `%${escapeLike(w)}%`;
    where.push(
      sql`(${s.products.name} ILIKE ${like} OR ${s.brands.name} ILIKE ${like} OR coalesce(${s.products.subtype}, '') ILIKE ${like} OR ${s.products.description} ILIKE ${like})`,
    );
  }
  const filter = and(...where);
  // Name matches rank above description-only matches.
  const nameHits = words.length
    ? sql`(${sql.join(words.map((w) => sql`(${s.products.name} || ' ' || ${s.brands.name}) ILIKE ${`%${escapeLike(w)}%`}`), sql` AND `)}) DESC`
    : sql`1`;

  const [rows, [{ total }]] = await Promise.all([
    baseQuery().where(filter).orderBy(nameHits, asc(s.products.id)).limit(query.limit).offset(query.offset),
    db
      .select({ total: sql<number>`count(*)::int` })
      .from(s.products)
      .innerJoin(s.brands, eq(s.brands.id, s.products.brandId))
      .leftJoin(s.foodTypes, eq(s.foodTypes.id, s.products.foodTypeId))
      .where(filter),
  ]);
  const variants = await variantsFor(rows.map((r) => r.id));
  const next = query.offset + rows.length;
  return {
    products: rows.map((r) => toSummary(r, variants.get(r.id) ?? [])),
    total,
    nextOffset: next < total ? next : null,
  };
}

export async function getProductDetail(slug: string) {
  const [row] = await baseQuery()
    .where(and(eq(s.products.slug, slug), eq(s.products.isActive, true)))
    .limit(1);
  if (!row) throw notFound("Product");
  const [variants, [extra], stages, benefits] = await Promise.all([
    variantsFor([row.id]),
    db
      .select({
        description: s.products.description,
        ingredients: s.products.ingredients,
        feedingInstructions: s.products.feedingInstructions,
        texture: s.products.texture,
        form: s.pharmacyDetails.form,
        activeIngredients: s.pharmacyDetails.activeIngredients,
        dosageInstructions: s.pharmacyDetails.dosageInstructions,
      })
      .from(s.products)
      .leftJoin(s.pharmacyDetails, eq(s.pharmacyDetails.productId, s.products.id))
      .where(eq(s.products.id, row.id)),
    db.select({ stage: s.productLifeStages.stage }).from(s.productLifeStages).where(eq(s.productLifeStages.productId, row.id)),
    db
      .select({ name: s.benefits.name })
      .from(s.productBenefits)
      .innerJoin(s.benefits, eq(s.benefits.id, s.productBenefits.benefitId))
      .where(eq(s.productBenefits.productId, row.id)),
  ]);
  const stageOrder = s.lifeStage.enumValues as readonly string[];
  return {
    ...toSummary(row, variants.get(row.id) ?? []),
    ...extra,
    lifeStages: stages.map((x) => x.stage!).sort((a, b) => stageOrder.indexOf(a) - stageOrder.indexOf(b)),
    benefits: benefits.map((b) => b.name),
  };
}

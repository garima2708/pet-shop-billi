// Reading product reviews from Postgres. Cached per product and tagged, so posting a
// review (see app/(shop)/product/[slug]/actions.ts) shows up straight away.
import { and, desc, eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";

export const reviewsTag = (slug: string) => `reviews:${slug}`;

export type Review = {
  id: number;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  verifiedPurchase: boolean;
  createdAt: string; // ISO
  cat: string | null; // "Miso, 4 yrs"
};

export type ReviewSummary = {
  count: number;
  average: number; // 0 when there are no reviews
  byRating: Record<1 | 2 | 3 | 4 | 5, number>;
};

export type ProductReviews = {
  summary: ReviewSummary;
  reviews: Review[];
  // Which review each customer wrote, so the page can find the signed-in
  // customer's own (the cached result is the same for everyone).
  reviewIdByUser: Record<number, number>;
};

const catLabel = (name: string | null, birthday: string | null) => {
  if (!name) return null;
  if (!birthday) return name;
  const months = Math.floor((Date.now() - new Date(`${birthday}T00:00:00Z`).getTime()) / (30.44 * 86_400_000));
  if (months < 12) return `${name}, ${Math.max(months, 1)} mo`;
  const years = Math.floor(months / 12);
  return `${name}, ${years} ${years === 1 ? "yr" : "yrs"}`;
};

export async function getProductReviews(slug: string): Promise<ProductReviews> {
  "use cache";
  cacheLife("hours");
  cacheTag(reviewsTag(slug));

  const rows = await db
    .select({
      id: s.productReviews.id,
      authorName: s.productReviews.authorName,
      rating: s.productReviews.rating,
      title: s.productReviews.title,
      body: s.productReviews.body,
      verifiedPurchase: s.productReviews.verifiedPurchase,
      createdAt: s.productReviews.createdAt,
      catName: s.cats.name,
      catBirthday: s.cats.birthday,
      userId: s.productReviews.userId,
    })
    .from(s.productReviews)
    .innerJoin(s.products, eq(s.products.id, s.productReviews.productId))
    .innerJoin(s.users, eq(s.users.id, s.productReviews.userId))
    .leftJoin(s.cats, eq(s.cats.id, s.productReviews.catId))
    .where(and(eq(s.products.slug, slug), eq(s.productReviews.status, "published")))
    .orderBy(desc(s.productReviews.createdAt));

  const byRating: ReviewSummary["byRating"] = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  const reviewIdByUser: Record<number, number> = {};
  const reviews = rows.map((r) => {
    byRating[r.rating as 1 | 2 | 3 | 4 | 5]++;
    const review: Review = {
      id: r.id,
      authorName: r.authorName,
      rating: r.rating,
      title: r.title,
      body: r.body,
      verifiedPurchase: r.verifiedPurchase,
      createdAt: r.createdAt.toISOString(),
      cat: catLabel(r.catName, r.catBirthday),
    };
    reviewIdByUser[r.userId] = r.id;
    return review;
  });
  const total = rows.reduce((sum, r) => sum + r.rating, 0);

  return {
    summary: { count: rows.length, average: rows.length ? Math.round((total / rows.length) * 10) / 10 : 0, byRating },
    reviews,
    reviewIdByUser,
  };
}

// The product's id, or null when the slug isn't in the database.
export async function productIdBySlug(slug: string) {
  const [row] = await db.select({ id: s.products.id }).from(s.products).where(eq(s.products.slug, slug));
  return row?.id ?? null;
}

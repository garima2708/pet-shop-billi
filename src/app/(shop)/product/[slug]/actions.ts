"use server";

// Posting a product review. Reviews can't be edited or replaced once posted: this
// only inserts, the table allows one review per customer per product, and a database
// trigger rejects any change to what was written.
import { and, eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { db } from "@/db";
import * as s from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { productIdBySlug, reviewsTag } from "@/lib/reviews";

export type ReviewFormState = {
  status: "idle" | "posted" | "error";
  message?: string;
  fieldErrors?: Partial<Record<"rating" | "title" | "body", string>>;
};

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v.trim() : "");

export async function submitReview(_prev: ReviewFormState, formData: FormData): Promise<ReviewFormState> {
  const slug = text(formData.get("slug"));
  const rating = Number(text(formData.get("rating")));
  const title = text(formData.get("title"));
  const body = text(formData.get("body"));
  const catName = text(formData.get("cat"));

  const fieldErrors: ReviewFormState["fieldErrors"] = {};
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) fieldErrors.rating = "Choose a star rating.";
  if (title.length > 120) fieldErrors.title = "Keep the headline under 120 characters.";
  if (body.length < 10) fieldErrors.body = "Write at least 10 characters.";
  else if (body.length > 4000) fieldErrors.body = "Keep the review under 4,000 characters.";
  if (Object.keys(fieldErrors).length) return { status: "error", fieldErrors };

  const [user, productId] = await Promise.all([getCurrentUser(), productIdBySlug(slug)]);
  if (!user) return { status: "error", message: "Please sign in to write a review." };
  const userId = user.id;
  if (!productId) return { status: "error", message: "We couldn't find this product." };

  // Only the customer's own cats can be tagged.
  let catId: number | null = null;
  if (catName) {
    const [cat] = await db
      .select({ id: s.cats.id })
      .from(s.cats)
      .where(and(eq(s.cats.userId, userId), eq(s.cats.name, catName)));
    catId = cat?.id ?? null;
  }

  // Bought it on an order that was paid for and not cancelled.
  const [bought] = await db
    .select({ id: s.orderItems.id })
    .from(s.orderItems)
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.orderItems.variantId))
    .where(and(eq(s.orders.userId, userId), eq(s.productVariants.productId, productId), inArray(s.orders.status, ["paid", "packed", "shipped", "delivered"])))
    .limit(1);

  const [first, last = ""] = user.name.trim().split(/\s+/);
  const inserted = await db
    .insert(s.productReviews)
    .values({
      productId,
      userId,
      catId,
      authorName: last ? `${first} ${last[0]}.` : first,
      rating,
      title: title || null,
      body,
      verifiedPurchase: Boolean(bought),
    })
    .onConflictDoNothing({ target: [s.productReviews.productId, s.productReviews.userId] })
    .returning({ id: s.productReviews.id });

  if (!inserted.length) {
    return { status: "error", message: "You've already reviewed this product. Reviews can't be changed once they're posted." };
  }

  updateTag(reviewsTag(slug));
  return { status: "posted" };
}

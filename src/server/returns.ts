// Returns. A customer sends back some or all of a delivered order within
// RETURN_WINDOW_DAYS. There is no back office, so the return is refunded at once
// (simulated, like payments), in the same transaction that records it.
//
// The refund is the returned lines' price, less their share of any order discount.
// Shipping isn't refunded.
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { badRequest, conflict, notFound } from "./http";
import { newRef, type Tx } from "./orders";
import { issueRefund } from "./refunds";

export const RETURN_WINDOW_DAYS = 30;

export const returnInput = z.object({
  orderRef: z.string().min(1).max(20),
  reason: z.enum(s.returnReason.enumValues),
  details: z.string().trim().max(1000).nullish(),
  items: z
    .array(z.object({ orderItemId: z.number().int().positive(), qty: z.number().int().min(1) }))
    .min(1)
    .max(50),
});

export async function requestReturn(userId: number, input: z.infer<typeof returnInput>) {
  const ref = await db.transaction(async (tx) => {
    // Locking the order stops two return requests claiming the same items.
    const [order] = await tx
      .select({ id: s.orders.id, status: s.orders.status, deliveredAt: s.orders.deliveredAt })
      .from(s.orders)
      .where(and(eq(s.orders.ref, input.orderRef), eq(s.orders.userId, userId)))
      .for("update");
    if (!order) throw notFound("Order");
    if (order.status !== "delivered" || !order.deliveredAt) throw conflict("Only delivered orders can be returned.", "not_returnable");
    const deadline = order.deliveredAt.getTime() + RETURN_WINDOW_DAYS * 86_400_000;
    if (Date.now() > deadline) throw conflict(`Returns close ${RETURN_WINDOW_DAYS} days after delivery.`, "return_window_closed");

    const wanted = new Map<number, number>();
    for (const i of input.items) wanted.set(i.orderItemId, (wanted.get(i.orderItemId) ?? 0) + i.qty);

    const lines = await tx
      .select({
        id: s.orderItems.id,
        qty: s.orderItems.qty,
        productName: s.orderItems.productName,
        held: sql<number>`(
          SELECT coalesce(sum(ri.qty), 0)::int FROM return_items ri WHERE ri.order_item_id = "order_items"."id")`,
      })
      .from(s.orderItems)
      .where(and(eq(s.orderItems.orderId, order.id), inArray(s.orderItems.id, [...wanted.keys()])));
    if (lines.length !== wanted.size) throw badRequest("Some of those items aren't on this order.", "unknown_item");
    for (const line of lines) {
      const left = line.qty - line.held;
      if (wanted.get(line.id)! > left) {
        throw conflict(
          left > 0 ? `You can return at most ${left} of ${line.productName}.` : `${line.productName} has already been returned.`,
          "too_many",
        );
      }
    }

    const [ret] = await tx
      .insert(s.returns)
      .values({ ref: newRef("RT"), orderId: order.id, userId, reason: input.reason, details: input.details ?? null })
      .returning({ id: s.returns.id, ref: s.returns.ref });
    await tx.insert(s.returnItems).values([...wanted].map(([orderItemId, qty]) => ({ returnId: ret.id, orderItemId, qty })));
    await issueRefund(
      { orderId: order.id, returnId: ret.id, amountCents: await returnValue(tx, ret.id), reason: `Return ${ret.ref}`, capToRemaining: true },
      tx,
    );
    return ret.ref;
  });
  return getReturn({ ref, userId });
}

// Returned lines' price less their share of the order discount.
async function returnValue(tx: Tx, returnId: number) {
  const [row] = await tx
    .select({
      value: sql<number>`sum(${s.orderItems.unitPriceCents} * ${s.returnItems.qty})::int`,
      subtotal: s.orders.subtotalCents,
      discount: s.orders.discountCents,
    })
    .from(s.returnItems)
    .innerJoin(s.orderItems, eq(s.orderItems.id, s.returnItems.orderItemId))
    .innerJoin(s.orders, eq(s.orders.id, s.orderItems.orderId))
    .where(eq(s.returnItems.returnId, returnId))
    .groupBy(s.orders.id);
  if (!row) return 0;
  const discountShare = row.subtotal > 0 ? Math.round((row.discount * row.value) / row.subtotal) : 0;
  return row.value - discountShare;
}

// ---------- Reading ----------

export async function getReturn({ ref, userId }: { ref: string; userId?: number }) {
  const [ret] = await db
    .select({
      id: s.returns.id,
      ref: s.returns.ref,
      orderRef: s.orders.ref,
      reason: s.returns.reason,
      details: s.returns.details,
      createdAt: s.returns.createdAt,
    })
    .from(s.returns)
    .innerJoin(s.orders, eq(s.orders.id, s.returns.orderId))
    .where(and(eq(s.returns.ref, ref), userId ? eq(s.returns.userId, userId) : undefined));
  if (!ret) throw notFound("Return");

  const [items, refunds] = await Promise.all([
    db
      .select({
        orderItemId: s.returnItems.orderItemId,
        productName: s.orderItems.productName,
        variantLabel: s.orderItems.variantLabel,
        unitPriceCents: s.orderItems.unitPriceCents,
        qty: s.returnItems.qty,
      })
      .from(s.returnItems)
      .innerJoin(s.orderItems, eq(s.orderItems.id, s.returnItems.orderItemId))
      .where(eq(s.returnItems.returnId, ret.id))
      .orderBy(asc(s.orderItems.id)),
    db
      .select({ id: s.refunds.id, amountCents: s.refunds.amountCents, status: s.refunds.status, processedAt: s.refunds.processedAt })
      .from(s.refunds)
      .where(eq(s.refunds.returnId, ret.id)),
  ]);
  const { id: _, ...rest } = ret;
  return { ...rest, items, refunds };
}

export async function listReturns(userId: number) {
  return db
    .select({ ref: s.returns.ref, orderRef: s.orders.ref, reason: s.returns.reason, createdAt: s.returns.createdAt })
    .from(s.returns)
    .innerJoin(s.orders, eq(s.orders.id, s.returns.orderId))
    .where(eq(s.returns.userId, userId))
    .orderBy(desc(s.returns.id));
}

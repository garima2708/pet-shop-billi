// Giving money back. Every refund is against the order's one successful payment, and
// the refunds on a payment never add up to more than was paid (failed ones don't count).
import { and, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import * as s from "@/db/schema";
import { conflict } from "./http";
import type { Tx } from "./orders";

type RefundRequest = {
  orderId: number;
  returnId?: number;
  amountCents?: number;
  reason: string;
  // Refund what's left instead of refusing when amountCents is more than that.
  capToRemaining?: boolean;
};

const refundColumns = {
  id: s.refunds.id,
  amountCents: s.refunds.amountCents,
  reason: s.refunds.reason,
  status: s.refunds.status,
  failureReason: s.refunds.failureReason,
  createdAt: s.refunds.createdAt,
  processedAt: s.refunds.processedAt,
};

// No payment gateway yet, so a refund is recorded as done straight away ("simulated").
// Pass tx to make the refund part of a bigger transaction.
export async function issueRefund({ orderId, returnId, amountCents, reason, capToRemaining }: RefundRequest, outer?: Tx) {
  const run = async (tx: Tx) => {
    // Locking the payment makes concurrent refunds on one order take turns.
    const [payment] = await tx
      .select({ id: s.payments.id, amountCents: s.payments.amountCents })
      .from(s.payments)
      .where(and(eq(s.payments.orderId, orderId), eq(s.payments.status, "succeeded")))
      .for("update");
    if (!payment) throw conflict("This order has no payment to refund.", "nothing_to_refund");

    const [{ refunded }] = await tx
      .select({ refunded: sql<number>`coalesce(sum(${s.refunds.amountCents}), 0)::int` })
      .from(s.refunds)
      .where(and(eq(s.refunds.paymentId, payment.id), ne(s.refunds.status, "failed")));
    const remaining = payment.amountCents - refunded;
    let amount = amountCents ?? remaining;
    if (capToRemaining) amount = Math.min(amount, remaining);
    if (remaining <= 0 || amount <= 0) throw conflict("This order has already been refunded in full.", "nothing_to_refund");
    if (amount > remaining) throw conflict(`Only ${remaining} cents can still be refunded on this order.`, "refund_too_large");

    const [refund] = await tx
      .insert(s.refunds)
      .values({ paymentId: payment.id, orderId, returnId, amountCents: amount, reason, status: "succeeded", processedAt: new Date() })
      .returning(refundColumns);
    return refund;
  };
  return outer ? run(outer) : db.transaction(run);
}

export function listRefunds(userId: number) {
  return db
    .select({ ...refundColumns, orderRef: s.orders.ref, returnRef: s.returns.ref })
    .from(s.refunds)
    .innerJoin(s.orders, eq(s.orders.id, s.refunds.orderId))
    .leftJoin(s.returns, eq(s.returns.id, s.refunds.returnId))
    .where(eq(s.orders.userId, userId))
    .orderBy(sql`${s.refunds.id} DESC`);
}

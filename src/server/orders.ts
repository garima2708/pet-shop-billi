// Orders and paying for them.
//
// Life of an order:
//   pending_payment ─pay─▶ paid ─▶ packed ─▶ shipped ─▶ delivered
//         │                 │        │
//         └──── cancel ─────┴────────┘   (stock goes back; a paid order is refunded)
//
// Placing an order takes the items out of stock straight away, so two customers can
// never buy the last bag. Prices, names and sizes are copied onto the order lines.
import { randomInt } from "node:crypto";
import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import * as s from "@/db/schema";
import { badRequest, conflict, notFound } from "./http";
import { issueRefund } from "./refunds";

// ---------- Pricing rules ----------

export const FREE_SHIPPING_FROM_CENTS = 4900;
export const SHIPPING_CENTS = 495; // same as the cart page
// Sales tax depends on the ship-to state and isn't charged yet.
const taxFor = (_subtotalCents: number, _state: string) => 0;

const refAlphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"; // no 0/O, 1/I/L
export const newRef = (prefix: string) =>
  `${prefix}-${Array.from({ length: 8 }, () => refAlphabet[randomInt(refAlphabet.length)]).join("")}`;

// ---------- Input ----------

export const shippingInput = z.object({
  name: z.string().trim().min(1).max(200),
  line1: z.string().trim().min(1).max(200),
  line2: z.string().trim().max(200).nullish(),
  city: z.string().trim().min(1).max(100),
  state: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use the two-letter state code."),
  postalCode: z.string().trim().regex(/^\d{5}(-\d{4})?$/, "Use a 5-digit ZIP code."),
  phone: z.string().trim().max(30).nullish(),
});

export const orderInput = z.object({
  items: z
    .array(
      z.object({
        sku: z.string().min(1).max(100),
        qty: z.number().int().min(1).max(99),
        catId: z.number().int().positive().nullish(), // which of your cats it's for
        prescriptionId: z.number().int().positive().nullish(), // needed for prescription medicines
      }),
    )
    .min(1)
    .max(50),
  shipping: shippingInput,
  notes: z.string().trim().max(500).nullish(),
});

type OrderInput = z.infer<typeof orderInput>;
export type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

// ---------- Placing an order ----------

// `then` runs inside the same transaction, after the order is written (checkout
// uses it to pay, so an order is never left half-done).
export async function createOrder(
  userId: number,
  input: OrderInput,
  then?: (tx: Tx, order: { id: number; totalCents: number }) => Promise<void>,
) {
  // The same SKU for the same cat is one line.
  const lines = new Map<string, OrderInput["items"][number]>();
  for (const item of input.items) {
    const key = `${item.sku}|${item.catId ?? ""}|${item.prescriptionId ?? ""}`;
    const prev = lines.get(key);
    lines.set(key, prev ? { ...prev, qty: prev.qty + item.qty } : { ...item });
  }
  const items = [...lines.values()];

  return db.transaction(async (tx) => {
    const skus = [...new Set(items.map((i) => i.sku))];
    const variants = await tx
      .select({
        id: s.productVariants.id,
        sku: s.productVariants.sku,
        productId: s.products.id,
        productName: s.products.name,
        isActive: s.products.isActive,
        flavour: s.productVariants.flavour,
        strength: s.productVariants.strength,
        sizeLabel: s.productVariants.sizeLabel,
        priceCents: s.productVariants.priceCents,
        needsPrescription: sql<boolean>`coalesce(${s.pharmacyDetails.prescriptionRequired}, false)`,
      })
      .from(s.productVariants)
      .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
      .leftJoin(s.pharmacyDetails, eq(s.pharmacyDetails.productId, s.products.id))
      .where(inArray(s.productVariants.sku, skus));
    const bySku = new Map(variants.map((v) => [v.sku, v]));

    const fields: Record<string, string> = {};
    items.forEach((item, i) => {
      const v = bySku.get(item.sku);
      if (!v || !v.isActive) fields[`items.${i}.sku`] = `We no longer sell ${v?.productName ?? item.sku}.`;
      else if (v.needsPrescription && !item.prescriptionId) {
        fields[`items.${i}.prescriptionId`] = `${v.productName} needs a prescription from a vet, so it can't be bought from the cart yet.`;
      }
    });
    if (Object.keys(fields).length) throw Object.assign(badRequest("Some items can't be ordered.", "invalid_items"), { fields });

    // Cats must be the customer's own.
    const catIds = [...new Set(items.flatMap((i) => (i.catId ? [i.catId] : [])))];
    if (catIds.length) {
      const owned = await tx.select({ id: s.cats.id }).from(s.cats).where(and(eq(s.cats.userId, userId), inArray(s.cats.id, catIds)));
      if (owned.length !== catIds.length) throw badRequest("One of those cats isn't on your account.", "unknown_cat");
    }

    // Prescriptions must be approved, in date, for one of the customer's cats, and cover the medicine.
    for (const item of items.filter((i) => i.prescriptionId)) {
      const v = bySku.get(item.sku)!;
      const [rx] = await tx
        .select({ id: s.prescriptions.id, catId: s.prescriptions.catId })
        .from(s.prescriptions)
        .innerJoin(s.cats, eq(s.cats.id, s.prescriptions.catId))
        .innerJoin(s.prescriptionItems, eq(s.prescriptionItems.prescriptionId, s.prescriptions.id))
        .where(
          and(
            eq(s.prescriptions.id, item.prescriptionId!),
            eq(s.cats.userId, userId),
            eq(s.prescriptions.status, "approved"),
            sql`(${s.prescriptions.validUntil} IS NULL OR ${s.prescriptions.validUntil} >= current_date)`,
            eq(s.prescriptionItems.productId, v.productId),
          ),
        )
        .limit(1);
      if (!rx) throw badRequest(`No valid prescription covers ${v.productName}.`, "prescription_invalid");
      if (item.catId && item.catId !== rx.catId) throw badRequest("That prescription is for a different cat.", "prescription_invalid");
      item.catId = rx.catId;
    }

    // Take stock, in id order so concurrent orders can't deadlock.
    const qtyByVariant = new Map<number, number>();
    for (const item of items) {
      const id = bySku.get(item.sku)!.id;
      qtyByVariant.set(id, (qtyByVariant.get(id) ?? 0) + item.qty);
    }
    for (const [variantId, qty] of [...qtyByVariant].sort(([a], [b]) => a - b)) {
      const taken = await tx
        .update(s.productVariants)
        .set({ stock: sql`${s.productVariants.stock} - ${qty}` })
        .where(and(eq(s.productVariants.id, variantId), sql`${s.productVariants.stock} >= ${qty}`))
        .returning({ id: s.productVariants.id });
      if (!taken.length) {
        const v = variants.find((x) => x.id === variantId)!;
        throw conflict(`Not enough ${v.productName} (${v.sizeLabel}) in stock.`, "out_of_stock");
      }
    }

    const subtotalCents = items.reduce((sum, i) => sum + bySku.get(i.sku)!.priceCents * i.qty, 0);
    const discountCents = 0; // offers aren't applied at checkout yet
    const shippingCents = subtotalCents - discountCents >= FREE_SHIPPING_FROM_CENTS ? 0 : SHIPPING_CENTS;
    const taxCents = taxFor(subtotalCents - discountCents, input.shipping.state);
    const { shipping } = input;

    const [order] = await tx
      .insert(s.orders)
      .values({
        ref: newRef("BL"),
        userId,
        subtotalCents,
        discountCents,
        shippingCents,
        taxCents,
        totalCents: subtotalCents - discountCents + shippingCents + taxCents,
        shipName: shipping.name,
        shipLine1: shipping.line1,
        shipLine2: shipping.line2 ?? null,
        shipCity: shipping.city,
        shipState: shipping.state,
        shipPostalCode: shipping.postalCode,
        shipPhone: shipping.phone ?? null,
        notes: input.notes ?? null,
      })
      .returning({ id: s.orders.id, ref: s.orders.ref, totalCents: s.orders.totalCents });

    await tx.insert(s.orderItems).values(
      items.map((i) => {
        const v = bySku.get(i.sku)!;
        return {
          orderId: order.id,
          variantId: v.id,
          catId: i.catId ?? null,
          prescriptionId: i.prescriptionId ?? null,
          sku: v.sku,
          productName: v.productName,
          variantLabel: [v.flavour, v.strength, v.sizeLabel].filter(Boolean).join(", "),
          unitPriceCents: v.priceCents,
          qty: i.qty,
        };
      }),
    );
    await then?.(tx, order);
    return order.ref;
  });
}

// The browser cart keys a line as "slug|flavour|size" (flavour only when the
// product has flavours; see lib/cart-line.ts). Turn those into SKUs.
export async function skusForCart(lines: { key: string; qty: number }[]) {
  const parsed = lines.map((l) => {
    const parts = l.key.split("|");
    return { slug: parts[0], flavour: parts.length === 3 ? parts[1] : null, size: parts.at(-1)!, qty: l.qty };
  });
  const rows = await db
    .select({ sku: s.productVariants.sku, slug: s.products.slug, flavour: s.productVariants.flavour, size: s.productVariants.sizeLabel, name: s.products.name })
    .from(s.productVariants)
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(inArray(s.products.slug, [...new Set(parsed.map((p) => p.slug))]))
    .orderBy(asc(s.productVariants.id));
  return parsed.map((p) => {
    const match = rows.find((r) => r.slug === p.slug && r.size === p.size && (p.flavour === null || r.flavour === p.flavour));
    if (!match) throw badRequest("Something in your cart is no longer sold. Remove it and try again.", "unknown_cart_item");
    return { sku: match.sku, qty: p.qty };
  });
}

// ---------- Paying ----------
// There is no payment gateway: pressing Pay records a simulated payment that
// succeeds at once. The order row lock means a double click can't pay twice.

const paymentColumns = {
  id: s.payments.id,
  status: s.payments.status,
  amountCents: s.payments.amountCents,
  currency: s.payments.currency,
  createdAt: s.payments.createdAt,
};

async function markPaid(tx: Tx, order: { id: number; status: string; totalCents: number }) {
  if (order.status === "cancelled") throw conflict("This order was cancelled.", "not_payable");
  if (order.status !== "pending_payment") throw conflict("This order is already paid.", "already_paid");
  const [payment] = await tx
    .insert(s.payments)
    .values({ orderId: order.id, provider: "simulated", status: "succeeded", amountCents: order.totalCents })
    .returning(paymentColumns);
  await tx.update(s.orders).set({ status: "paid", paidAt: new Date() }).where(eq(s.orders.id, order.id));
  return payment;
}

export async function payOrder(userId: number, ref: string) {
  return db.transaction(async (tx) => markPaid(tx, await lockOrder(tx, { ref, userId })));
}

async function lockOrder(tx: Tx, where: { ref: string; userId?: number }) {
  const [order] = await tx
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.ref, where.ref), where.userId ? eq(s.orders.userId, where.userId) : undefined))
    .for("update");
  if (!order) throw notFound("Order");
  return order;
}

// Place the order and pay for it in one go: the Pay button.
export async function checkout(userId: number, input: OrderInput) {
  const ref = await createOrder(userId, input, async (tx, order) => {
    await markPaid(tx, { ...order, status: "pending_payment" });
  });
  return getOrder({ ref, userId });
}
// ---------- Cancelling ----------

const cancellable = ["pending_payment", "paid"] as const;

// A customer can cancel until the order is packed. Stock goes back, and a paid order
// is refunded in full.
export async function cancelOrder(ref: string, userId: number, reason: string) {
  await db.transaction(async (tx) => {
    const order = await lockOrder(tx, { ref, userId });
    if (!(cancellable as readonly string[]).includes(order.status)) {
      throw conflict(
        order.status === "cancelled" ? "This order is already cancelled." : `An order that is ${order.status.replace("_", " ")} can't be cancelled.`,
        "not_cancellable",
      );
    }
    await tx.update(s.orders).set({ status: "cancelled", cancelledAt: new Date(), cancelReason: reason }).where(eq(s.orders.id, order.id));
    await restock(tx, (await tx.select().from(s.orderItems).where(eq(s.orderItems.orderId, order.id))));
    if (order.status !== "pending_payment") {
      await issueRefund({ orderId: order.id, reason: `Order cancelled: ${reason}`, capToRemaining: true }, tx);
    }
  });
  return getOrder({ ref, userId });
}

export async function restock(tx: Tx, items: { variantId: number; qty: number }[]) {
  for (const { variantId, qty } of [...items].sort((a, b) => a.variantId - b.variantId)) {
    await tx.update(s.productVariants).set({ stock: sql`${s.productVariants.stock} + ${qty}` }).where(eq(s.productVariants.id, variantId));
  }
}

// ---------- Reading ----------

const orderSummaryColumns = {
  ref: s.orders.ref,
  status: s.orders.status,
  totalCents: s.orders.totalCents,
  itemCount: sql<number>`(SELECT coalesce(sum(oi.qty), 0)::int FROM order_items oi WHERE oi.order_id = "orders"."id")`,
  createdAt: s.orders.createdAt,
};

export async function listOrders(userId: number, { status, limit: wanted = 20, before }: { status?: string; limit?: number; before?: string }) {
  const limit = Number.isInteger(wanted) ? Math.min(Math.max(wanted, 1), 100) : 20;
  const statuses = s.orderStatus.enumValues as readonly string[];
  if (status && !statuses.includes(status)) throw badRequest(`status must be one of ${statuses.join(", ")}.`);
  const rows = await db
    .select({ ...orderSummaryColumns, id: s.orders.id })
    .from(s.orders)
    .where(
      and(
        eq(s.orders.userId, userId),
        status ? eq(s.orders.status, status as (typeof s.orderStatus.enumValues)[number]) : undefined,
        before ? sql`${s.orders.id} < (SELECT id FROM orders WHERE ref = ${before})` : undefined,
      ),
    )
    .orderBy(desc(s.orders.id))
    .limit(limit + 1);
  const page = rows.slice(0, limit).map(({ id: _, ...o }) => o);
  return { orders: page, nextBefore: rows.length > limit ? page.at(-1)!.ref : null };
}

// Everything about one order: lines (with how many can still be returned), payment
// attempts, refunds and returns. Pass userId to restrict to that customer's orders.
export async function getOrder({ ref, userId }: { ref: string; userId?: number }) {
  const [order] = await db
    .select()
    .from(s.orders)
    .where(and(eq(s.orders.ref, ref), userId ? eq(s.orders.userId, userId) : undefined));
  if (!order) throw notFound("Order");

  const [items, payments, refunds, returns] = await Promise.all([
    db
      .select({
        id: s.orderItems.id,
        sku: s.orderItems.sku,
        productName: s.orderItems.productName,
        variantLabel: s.orderItems.variantLabel,
        unitPriceCents: s.orderItems.unitPriceCents,
        qty: s.orderItems.qty,
        catId: s.orderItems.catId,
        catName: s.cats.name,
        returnedQty: sql<number>`(
          SELECT coalesce(sum(ri.qty), 0)::int FROM return_items ri WHERE ri.order_item_id = "order_items"."id")`,
      })
      .from(s.orderItems)
      .leftJoin(s.cats, eq(s.cats.id, s.orderItems.catId))
      .where(eq(s.orderItems.orderId, order.id))
      .orderBy(asc(s.orderItems.id)),
    db.select(paymentColumns).from(s.payments).where(eq(s.payments.orderId, order.id)).orderBy(asc(s.payments.id)),
    db
      .select({ id: s.refunds.id, amountCents: s.refunds.amountCents, reason: s.refunds.reason, status: s.refunds.status, createdAt: s.refunds.createdAt })
      .from(s.refunds)
      .where(eq(s.refunds.orderId, order.id))
      .orderBy(asc(s.refunds.id)),
    db
      .select({ ref: s.returns.ref, reason: s.returns.reason, createdAt: s.returns.createdAt })
      .from(s.returns)
      .where(eq(s.returns.orderId, order.id))
      .orderBy(asc(s.returns.id)),
  ]);

  return {
    ref: order.ref,
    status: order.status,
    subtotalCents: order.subtotalCents,
    discountCents: order.discountCents,
    shippingCents: order.shippingCents,
    taxCents: order.taxCents,
    totalCents: order.totalCents,
    shipping: {
      name: order.shipName,
      line1: order.shipLine1,
      line2: order.shipLine2,
      city: order.shipCity,
      state: order.shipState,
      postalCode: order.shipPostalCode,
      phone: order.shipPhone,
    },
    notes: order.notes,
    carrier: order.carrier,
    trackingNumber: order.trackingNumber,
    createdAt: order.createdAt,
    paidAt: order.paidAt,
    shippedAt: order.shippedAt,
    deliveredAt: order.deliveredAt,
    cancelledAt: order.cancelledAt,
    cancelReason: order.cancelReason,
    items: items.map(({ catId, catName, returnedQty, ...i }) => ({
      ...i,
      lineTotalCents: i.unitPriceCents * i.qty,
      cat: catId ? { id: catId, name: catName } : null,
      returnableQty: order.status === "delivered" ? i.qty - returnedQty : 0,
    })),
    payments,
    refunds,
    returns,
  };
}

// The customer's recent orders with their lines, for the account page.
export async function recentOrdersWithLines(userId: number, limit = 10) {
  const orders = await db
    .select({
      id: s.orders.id,
      ref: s.orders.ref,
      status: s.orders.status,
      totalCents: s.orders.totalCents,
      createdAt: s.orders.createdAt,
      shippedAt: s.orders.shippedAt,
      deliveredAt: s.orders.deliveredAt,
    })
    .from(s.orders)
    .where(eq(s.orders.userId, userId))
    .orderBy(desc(s.orders.id))
    .limit(limit);
  if (!orders.length) return [];
  const lines = await db
    .select({
      orderId: s.orderItems.orderId,
      slug: s.products.slug,
      name: s.orderItems.productName,
      info: s.orderItems.variantLabel,
      flavour: s.productVariants.flavour,
      size: s.productVariants.sizeLabel,
      kind: s.products.artKind,
      tone: s.products.artTone,
      price: s.orderItems.unitPriceCents,
      qty: s.orderItems.qty,
    })
    .from(s.orderItems)
    .innerJoin(s.productVariants, eq(s.productVariants.id, s.orderItems.variantId))
    .innerJoin(s.products, eq(s.products.id, s.productVariants.productId))
    .where(inArray(s.orderItems.orderId, orders.map((o) => o.id)))
    .orderBy(asc(s.orderItems.id));
  return orders.map(({ id, ...o }) => ({ ...o, lines: lines.filter((l) => l.orderId === id).map(({ orderId: _, ...l }) => l) }));
}

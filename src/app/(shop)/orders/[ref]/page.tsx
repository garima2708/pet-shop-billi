import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { requireCurrentUser } from "@/lib/auth";
import { dollars } from "@/lib/format";
import { ApiError } from "@/server/http";
import { getOrder } from "@/server/orders";
import { cancelOrderAction } from "./actions";

export const metadata: Metadata = { title: "Your order" };

export default function OrderPage({ params, searchParams }: PageProps<"/orders/[ref]">) {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <Suspense fallback={<div className="h-[640px] rounded-[14px] bg-mist" aria-label="Loading your order" />}>
        <Order params={params} searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

const statusText: Record<string, string> = {
  pending_payment: "Waiting for payment",
  paid: "Paid, getting it ready",
  packed: "Packed",
  shipped: "On the way",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

const when = (d: Date) =>
  d.toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit", timeZone: "America/New_York" });

async function Order({ params, searchParams }: Pick<PageProps<"/orders/[ref]">, "params" | "searchParams">) {
  const { ref } = await params;
  const { placed, problem } = await searchParams;
  const user = await requireCurrentUser(`/orders/${ref}`);
  const order = await getOrder({ ref, userId: user.id }).catch((err) => {
    if (err instanceof ApiError && err.status === 404) notFound();
    throw err;
  });
  const canCancel = order.status === "paid" || order.status === "pending_payment";
  const refunded = order.refunds.filter((r) => r.status === "succeeded").reduce((sum, r) => sum + r.amountCents, 0);

  return (
    <>
      {placed && order.status === "paid" && (
        <div role="status" className="mb-8 rounded-[14px] bg-sky p-7">
          <p className="m-0 font-display text-[32px] leading-tight font-extrabold">Thanks, {user.name.split(" ")[0]}! Your order is paid.</p>
          <p className="mt-2 mb-0 text-lg">We&apos;ll pack it soon. You can follow it here or from your account.</p>
        </div>
      )}
      {typeof problem === "string" && (
        <p role="alert" className="mt-0 mb-8 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
          {problem}
        </p>
      )}

      <div className="flex flex-wrap items-baseline justify-between gap-4">
        <h1 className="m-0 font-display text-[clamp(40px,5vw,64px)] leading-none font-extrabold tracking-[-0.04em]">Order {order.ref}</h1>
        <span className={`rounded-full px-4 py-1.5 font-bold ${order.status === "cancelled" || order.status === "delivered" ? "bg-mist" : "bg-sky text-blue-dark"}`}>
          {statusText[order.status]}
        </span>
      </div>
      <p className="mt-3 text-muted">Placed {when(order.createdAt)}</p>

      <div className="mt-8 flex flex-wrap items-start gap-10">
        <section aria-label="Items" className="min-w-0 flex-[2_1_520px]">
          <ul className="m-0 list-none p-0">
            {order.items.map((i) => (
              <li key={i.id} className="flex flex-wrap items-center justify-between gap-4 border-b border-line py-5">
                <span className="min-w-0 flex-1">
                  <strong className="block text-lg">{i.productName}</strong>
                  <span className="text-muted">
                    {i.variantLabel} · {i.qty} × {dollars(i.unitPriceCents)}
                    {i.cat && <> · for {i.cat.name}</>}
                  </span>
                </span>
                <span className="text-lg font-bold">{dollars(i.lineTotalCents)}</span>
              </li>
            ))}
          </ul>
          {order.carrier && (
            <p className="mt-6">
              Shipped with {order.carrier}, tracking number <strong>{order.trackingNumber}</strong>.
            </p>
          )}
        </section>

        <aside className="min-w-0 flex-[1_1_320px] rounded-[14px] bg-mist p-7">
          <dl className="m-0">
            <div className="flex justify-between py-2">
              <dt>Items</dt>
              <dd className="m-0 font-semibold">{dollars(order.subtotalCents)}</dd>
            </div>
            <div className="flex justify-between py-2">
              <dt>Delivery</dt>
              <dd className="m-0 font-semibold">{order.shippingCents ? dollars(order.shippingCents) : "Free"}</dd>
            </div>
            <div className="mt-2 flex justify-between border-t border-edge pt-4 text-xl font-bold">
              <dt>{order.paidAt ? "Paid" : "Total"}</dt>
              <dd className="m-0">{dollars(order.totalCents)}</dd>
            </div>
            {refunded > 0 && (
              <div className="flex justify-between py-2 font-semibold text-blue-dark">
                <dt>Refunded</dt>
                <dd className="m-0">{dollars(refunded)}</dd>
              </div>
            )}
          </dl>
          <h2 className="mt-6 mb-1 text-lg font-bold">Delivering to</h2>
          <address className="not-italic">
            {order.shipping.name}
            <br />
            {order.shipping.line1}
            {order.shipping.line2 && (
              <>
                <br />
                {order.shipping.line2}
              </>
            )}
            <br />
            {order.shipping.city}, {order.shipping.state} {order.shipping.postalCode}
          </address>
          {canCancel && (
            <form action={cancelOrderAction} className="mt-6">
              <input type="hidden" name="ref" value={order.ref} />
              <button type="submit" className="press min-h-12 w-full cursor-pointer rounded-lg bg-white px-5 font-bold">
                Cancel this order
              </button>
              <p className="mt-2 mb-0 text-[15px] text-muted">You can cancel until we pack it. You&apos;ll get a full refund.</p>
            </form>
          )}
          {order.cancelReason && <p className="mt-6 mb-0 text-muted">{order.cancelReason}.</p>}
        </aside>
      </div>

      <p className="mt-10">
        <Link href="/account" className="font-bold">
          See all your orders
        </Link>
      </p>
    </>
  );
}

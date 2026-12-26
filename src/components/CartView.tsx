"use client";

import Link from "next/link";
import { dollars } from "@/lib/format";
import { useCart } from "./cart";
import { ProductImage } from "./ProductImage";

// US cents: free delivery from $49, otherwise $4.95.
const FREE_DELIVERY_FROM = 4900;
const DELIVERY_FEE = 495;

export function CartView() {
  const { lines, total, setQty } = useCart();
  const delivery = total >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;

  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">Your cart</h1>

      {lines.length === 0 ? (
        <div className="mt-10 rounded-[14px] bg-mist p-10">
          <p className="m-0 text-2xl">Your cart is empty. So is the bowl.</p>
          <Link href="/food" className="press mt-6 inline-block rounded-lg bg-blue px-7 py-3.5 font-bold text-white no-underline hover:text-white">
            Shop cat food
          </Link>
        </div>
      ) : (
        <div className="mt-10 flex flex-wrap items-start gap-10">
          <ul className="m-0 min-w-0 flex-[2_1_560px] list-none p-0">
            {lines.map((l) => (
              <li key={l.key} className="flex flex-wrap items-center gap-6 border-b border-line py-6">
                <Link href={`/product/${l.slug}`} aria-label={l.name} className="block w-[120px] shrink-0 rounded-[10px] bg-mist p-3">
                  <ProductImage imageUrl={l.imageUrl} kind={l.kind} tone={l.tone} alt={l.name} sizes="120px" />
                </Link>
                <div className="min-w-0 flex-[1_1_180px]">
                  <h2 className="m-0 text-xl font-bold">{l.name}</h2>
                  <p className="mt-0.5 text-muted">{l.info}</p>
                </div>
                <div className="flex items-center rounded-lg bg-mist" role="group" aria-label={`Quantity of ${l.name}`}>
                  <button type="button" aria-label={l.qty === 1 ? `Remove ${l.name}` : "One fewer"} onClick={() => setQty(l.key, l.qty - 1)} className="size-12 cursor-pointer text-2xl font-bold">
                    −
                  </button>
                  <span className="min-w-8 text-center text-lg font-bold">{l.qty}</span>
                  <button type="button" aria-label="One more" onClick={() => setQty(l.key, l.qty + 1)} className="size-12 cursor-pointer text-2xl font-bold">
                    +
                  </button>
                </div>
                <span className="min-w-24 text-right text-xl font-bold">{dollars(l.price * l.qty)}</span>
              </li>
            ))}
          </ul>

          <aside aria-label="Order summary" className="min-w-0 flex-[1_1_300px] rounded-[14px] bg-mist p-7">
            <dl className="m-0">
              <div className="flex justify-between py-2">
                <dt>Items</dt>
                <dd className="m-0 font-semibold">{dollars(total)}</dd>
              </div>
              <div className="flex justify-between py-2">
                <dt>Delivery</dt>
                <dd className="m-0 font-semibold">{delivery ? dollars(delivery) : "Free"}</dd>
              </div>
              <div className="mt-2 flex justify-between border-t border-edge pt-4 text-xl font-bold">
                <dt>Total</dt>
                <dd className="m-0">{dollars(total + delivery)}</dd>
              </div>
            </dl>
            <Link href="/checkout" className="press mt-6 flex min-h-14 w-full items-center justify-center rounded-lg bg-blue text-lg font-bold text-white no-underline hover:text-white">
              Go to checkout
            </Link>
          </aside>
        </div>
      )}
    </main>
  );
}

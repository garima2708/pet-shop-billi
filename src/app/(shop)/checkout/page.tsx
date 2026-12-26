import type { Metadata } from "next";
import { Suspense } from "react";
import { CheckoutForm } from "@/components/CheckoutForm";
import { requireCurrentUser } from "@/lib/auth";
import { getUser } from "@/server/users";

export const metadata: Metadata = { title: "Checkout" };

export default function CheckoutPage() {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-12 pb-20">
      <h1 className="m-0 font-display text-[clamp(44px,5.4vw,72px)] leading-none font-extrabold tracking-[-0.04em]">Checkout</h1>
      <Suspense fallback={<div className="mt-10 h-[560px] rounded-[14px] bg-mist" aria-label="Loading checkout" />}>
        <Checkout />
      </Suspense>
    </main>
  );
}

// Signed-in only: visitors sign in first and come straight back here.
async function Checkout() {
  const session = await requireCurrentUser("/checkout");
  const user = await getUser(session.id);
  return <CheckoutForm name={user.name} phone={user.phone} />;
}

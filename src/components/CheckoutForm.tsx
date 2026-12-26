"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { placeOrderAction, type ShippingField } from "@/app/(shop)/checkout/actions";
import { dollars } from "@/lib/format";
import { useCart } from "./cart";
import { ProductImage } from "./ProductImage";

// Same delivery rule as the cart page and server/orders.ts.
const FREE_DELIVERY_FROM = 4900;
const DELIVERY_FEE = 495;

const STATES = [
  ["AL", "Alabama"], ["AK", "Alaska"], ["AZ", "Arizona"], ["AR", "Arkansas"], ["CA", "California"], ["CO", "Colorado"],
  ["CT", "Connecticut"], ["DE", "Delaware"], ["DC", "District of Columbia"], ["FL", "Florida"], ["GA", "Georgia"],
  ["HI", "Hawaii"], ["ID", "Idaho"], ["IL", "Illinois"], ["IN", "Indiana"], ["IA", "Iowa"], ["KS", "Kansas"],
  ["KY", "Kentucky"], ["LA", "Louisiana"], ["ME", "Maine"], ["MD", "Maryland"], ["MA", "Massachusetts"], ["MI", "Michigan"],
  ["MN", "Minnesota"], ["MS", "Mississippi"], ["MO", "Missouri"], ["MT", "Montana"], ["NE", "Nebraska"], ["NV", "Nevada"],
  ["NH", "New Hampshire"], ["NJ", "New Jersey"], ["NM", "New Mexico"], ["NY", "New York"], ["NC", "North Carolina"],
  ["ND", "North Dakota"], ["OH", "Ohio"], ["OK", "Oklahoma"], ["OR", "Oregon"], ["PA", "Pennsylvania"], ["RI", "Rhode Island"],
  ["SC", "South Carolina"], ["SD", "South Dakota"], ["TN", "Tennessee"], ["TX", "Texas"], ["UT", "Utah"], ["VT", "Vermont"],
  ["VA", "Virginia"], ["WA", "Washington"], ["WV", "West Virginia"], ["WI", "Wisconsin"], ["WY", "Wyoming"],
] as const;

const control = "min-h-14 w-full rounded-lg bg-white px-4 text-lg shadow-[inset_0_0_0_1px_#8A94A1] aria-invalid:shadow-[inset_0_0_0_2px_#B85A00]";

export function CheckoutForm({ name, phone }: { name: string; phone: string | null }) {
  const { lines, total, clear } = useCart();
  const router = useRouter();
  const [paying, startPaying] = useTransition();
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<ShippingField, string>>>({});
  const delivery = total >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;

  if (lines.length === 0) {
    return (
      <div className="mt-10 rounded-[14px] bg-mist p-10">
        <p className="m-0 text-2xl">Your cart is empty, so there&apos;s nothing to pay for yet.</p>
        <Link href="/food" className="press mt-6 inline-block rounded-lg bg-blue px-7 py-3.5 font-bold text-white no-underline hover:text-white">
          Shop cat food
        </Link>
      </div>
    );
  }

  // onSubmit rather than <form action>: React resets an action form afterwards,
  // which would wipe the address when there's an error to fix.
  const submit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const get = (k: string) => String(form.get(k) ?? "");
    startPaying(async () => {
      const result = await placeOrderAction({
        lines: lines.map((l) => ({ key: l.key, qty: l.qty })),
        shipping: {
          name: get("name"),
          line1: get("line1"),
          line2: get("line2") || null,
          city: get("city"),
          state: get("state"),
          postalCode: get("postalCode"),
          phone: get("phone") || null,
        },
      });
      if (result.ok) {
        clear();
        router.push(`/orders/${result.ref}?placed=1`);
        return;
      }
      if (result.signedOut) return router.push("/signin?next=/checkout");
      setError(result.error);
      setFieldErrors(result.fieldErrors ?? {});
    });
  };

  const field = (key: ShippingField, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="block">
      <span className="mb-2 block font-bold">{label}</span>
      <input
        name={key}
        aria-invalid={fieldErrors[key] ? true : undefined}
        aria-describedby={fieldErrors[key] ? `${key}-error` : undefined}
        className={control}
        {...props}
      />
      {fieldErrors[key] && (
        <span id={`${key}-error`} className="mt-2 block font-semibold text-rust">
          {fieldErrors[key]}
        </span>
      )}
    </label>
  );

  return (
    <form onSubmit={submit} noValidate className="mt-10 flex flex-wrap items-start gap-10">
      <fieldset className="m-0 flex min-w-0 flex-[2_1_520px] flex-col gap-5 border-0 p-0">
        <legend className="mb-5 text-2xl font-bold">Where should we deliver?</legend>
        {field("name", "Full name", { autoComplete: "name", defaultValue: name, required: true })}
        {field("line1", "Street address", { autoComplete: "address-line1", required: true })}
        {field("line2", "Apartment, suite or unit (optional)", { autoComplete: "address-line2" })}
        <div className="flex flex-wrap gap-5">
          <div className="min-w-0 flex-[2_1_220px]">{field("city", "City", { autoComplete: "address-level2", required: true })}</div>
          <label className="block min-w-0 flex-[1_1_180px]">
            <span className="mb-2 block font-bold">State</span>
            <select
              name="state"
              autoComplete="address-level1"
              required
              defaultValue=""
              aria-invalid={fieldErrors.state ? true : undefined}
              aria-describedby={fieldErrors.state ? "state-error" : undefined}
              className={control}
            >
              <option value="" disabled>
                Choose…
              </option>
              {STATES.map(([code, label]) => (
                <option key={code} value={code}>
                  {label}
                </option>
              ))}
            </select>
            {fieldErrors.state && (
              <span id="state-error" className="mt-2 block font-semibold text-rust">
                {fieldErrors.state}
              </span>
            )}
          </label>
          <div className="min-w-0 flex-[1_1_140px]">
            {field("postalCode", "ZIP code", { autoComplete: "postal-code", inputMode: "numeric", required: true })}
          </div>
        </div>
        {field("phone", "Phone (optional, for the courier)", { autoComplete: "tel", type: "tel", defaultValue: phone ?? "" })}
      </fieldset>

      <aside aria-label="Order summary" className="min-w-0 flex-[1_1_320px] rounded-[14px] bg-mist p-7">
        <h2 className="m-0 text-xl font-bold">Your order</h2>
        <ul className="m-0 mt-4 list-none p-0">
          {lines.map((l) => (
            <li key={l.key} className="flex items-center gap-3 border-b border-edge py-3">
              <span className="block w-12 shrink-0">
                <ProductImage imageUrl={l.imageUrl} kind={l.kind} tone={l.tone} alt="" sizes="48px" />
              </span>
              <span className="min-w-0 flex-1">
                <strong className="block leading-tight">{l.name}</strong>
                <span className="text-[15px] text-muted">
                  {l.info} × {l.qty}
                </span>
              </span>
              <span className="font-semibold">{dollars(l.price * l.qty)}</span>
            </li>
          ))}
        </ul>
        <dl className="m-0 mt-3">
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
        {error && (
          <p role="alert" className="mt-5 mb-0 rounded-lg bg-[#FFF1E3] px-4 py-3 font-semibold text-rust">
            {error}
          </p>
        )}
        <button type="submit" disabled={paying} className="press mt-6 min-h-14 w-full cursor-pointer rounded-lg bg-blue text-lg font-bold text-white disabled:opacity-60">
          {paying ? "Placing your order…" : `Pay ${dollars(total + delivery)}`}
        </button>
        <p className="mt-3 mb-0 text-[15px] text-muted">No card needed for now: your order is marked paid when you press Pay.</p>
      </aside>
    </form>
  );
}

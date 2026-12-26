"use client";

import type { CartLine } from "./cart";
import { useCart } from "./cart";

// − / + control for one cart line (a product in one flavour and size). The number
// is how many are in the cart: + adds, − removes, and at 0 the − is disabled.
// Used in place of Add buttons everywhere.
export function CartStepper({
  line,
  name,
  large,
  small,
  onWhite = true,
}: {
  line: Omit<CartLine, "qty">;
  name: string;
  large?: boolean;
  // Narrow version for tight spaces such as the Ask Billi sidebar.
  small?: boolean;
  // false when the stepper sits on a grey (mist) background, so it stands out.
  onWhite?: boolean;
}) {
  const { lines, add, setQty } = useCart();
  const qty = lines.find((l) => l.key === line.key)?.qty ?? 0;
  const btn = `press flex ${large ? "size-12 text-2xl" : small ? "h-11 w-8 text-lg" : "size-11 text-xl"} cursor-pointer items-center justify-center rounded-lg font-bold disabled:cursor-default disabled:opacity-40`;

  const less = () => {
    setQty(line.key, qty - 1);
  };
  const more = () => {
    if (qty === 0) add(line);
    else setQty(line.key, qty + 1);
  };

  return (
    <div role="group" aria-label={`Quantity of ${name} in cart`} className={`flex shrink-0 items-center ${small ? "" : "gap-1"} rounded-lg ${onWhite ? "bg-mist" : "bg-white"}`}>
      <button type="button" aria-label={`One less ${name}`} disabled={qty === 0} onClick={less} className={btn}>
        −
      </button>
      <span aria-live="polite" className={`${large ? "min-w-8" : small ? "min-w-5" : "min-w-7"} text-center text-lg font-bold`}>
        {qty}
      </span>
      <button type="button" aria-label={`One more ${name}`} onClick={more} className={btn}>
        +
      </button>
    </div>
  );
}

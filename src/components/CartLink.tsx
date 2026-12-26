"use client";

import Link from "next/link";
import { useCart } from "./cart";

export function CartLink() {
  const { count, bumps } = useCart();
  return (
    <Link
      key={bumps}
      href="/cart"
      className={`rounded-lg bg-mist px-5 py-2.5 font-bold text-ink no-underline ${bumps ? "bump" : ""}`}
    >
      Cart ({count})
    </Link>
  );
}

"use client";

import Link from "next/link";
import { useState } from "react";
import { flavourTones, type Product } from "@/lib/catalog-types";
import { cartLineFor } from "@/lib/cart-line";
import { dollars } from "@/lib/format";
import { CartStepper } from "./CartStepper";
import { ProductImage } from "./ProductImage";

// One line per option set (flavours, then sizes); scrolls sideways if it doesn't fit.
const row = "-m-1 flex gap-1.5 overflow-x-auto p-1 [scrollbar-width:none]";
const chip = (on: boolean) =>
  `shrink-0 whitespace-nowrap min-h-11 rounded-lg px-3.5 text-[15px] font-semibold cursor-pointer ${on ? "bg-blue text-white" : "bg-mist text-ink"}`;
const sizeChip = (on: boolean) =>
  `shrink-0 whitespace-nowrap min-h-11 rounded-lg px-3.5 text-[15px] font-semibold cursor-pointer text-ink ${
    on ? "bg-sky shadow-[inset_0_0_0_2px_#1F6FEB]" : "bg-white shadow-[inset_0_0_0_1px_#8A94A1]"
  }`;

export function ProductCard({
  product,
  preferFlavour,
  headingLevel = "h3",
  blocked,
}: {
  product: Product;
  preferFlavour?: string[];
  headingLevel?: "h2" | "h3";
  // When set, this message replaces the quantity stepper (e.g. "Needs a prescription").
  blocked?: string;
}) {
  const p = product;
  const startFlavour = Math.max(0, p.flavours?.findIndex((f) => preferFlavour?.includes(f)) ?? 0);
  const [f, setF] = useState(startFlavour);
  const [z, setZ] = useState(0);

  const flavour = p.flavours?.[f];
  const size = p.sizes[z];
  const tone = flavour ? flavourTones[flavour] : p.tone;
  const Heading = headingLevel;

  const line = cartLineFor(p, flavour, z);

  return (
    <article className="card flex flex-col gap-3">
      <Link href={`/product/${p.slug}`} aria-label={p.name} className="block rounded-[10px] bg-mist p-5">
        <div className="pic mx-auto max-w-[190px]">
          <ProductImage imageUrl={p.imageUrl} kind={p.kind} tone={tone} alt={p.name} />
        </div>
      </Link>
      <div className="flex-1">
        <Heading className="m-0 text-[19px] leading-[1.3] font-bold">{p.name}</Heading>
        <p className="mt-0.5 line-clamp-3 text-[15px] text-muted">{p.description}</p>
      </div>
      {p.flavours && p.flavours.length > 1 && (
        <div role="group" aria-label="Flavour" className={row}>
          {p.flavours.map((label, i) => (
            <button
              key={label}
              type="button"
              aria-pressed={i === f}
              className={chip(i === f)}
              onClick={() => {
                setF(i);
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {p.sizes.length > 1 && (
        <div role="group" aria-label="Pack size" className={row}>
          {p.sizes.map((s, i) => (
            <button
              key={s.label}
              type="button"
              aria-pressed={i === z}
              className={sizeChip(i === z)}
              onClick={() => {
                setZ(i);
              }}
            >
              {s.label}
            </button>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-3">
        <span aria-live="polite" className="text-xl font-bold">
          {dollars(size.price)}
        </span>
        {blocked ? (
          <span className="text-right text-[15px] font-semibold text-muted">{blocked}</span>
        ) : (
          <CartStepper line={line} name={p.name} />
        )}
      </div>
    </article>
  );
}

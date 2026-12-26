"use client";

import Link from "next/link";
import { useState } from "react";
import { flavourTones, type Product } from "@/lib/catalog-types";
import { cartLineFor } from "@/lib/cart-line";
import { dollars } from "@/lib/format";
import { useCart } from "./cart";
import { CartStepper } from "./CartStepper";
import { ProductImage } from "./ProductImage";

// rating: the star summary under the name, rendered on the server (see ProductReviews).
export function ProductBuyBox({ product: p, rating }: { product: Product; rating?: React.ReactNode }) {
  const { lines } = useCart();
  const [f, setF] = useState(0);
  const [z, setZ] = useState(0);
  const flavour = p.flavours?.[f];
  const size = p.sizes[z];
  const tone = flavour ? flavourTones[flavour] : p.tone;
  const line = cartLineFor(p, flavour, z);
  const inCart = lines.find((l) => l.key === line.key)?.qty ?? 0;

  return (
    <div className="mt-4 flex flex-wrap items-start gap-12">
      <div className="min-w-0 flex-[1_1_420px] rounded-[14px] bg-mist p-[clamp(24px,5vw,72px)]">
        <div className="mx-auto max-w-[420px]">
          <ProductImage imageUrl={p.imageUrl} kind={p.kind} tone={tone} alt={p.name} sizes="420px" />
          {p.source && (
            <p className="mt-3 text-center text-xs text-muted">
              {p.imageUrl ? "Photo from " : "Product information from "}
              <a href={p.source.url} target="_blank" rel="noopener noreferrer">
                {p.source.name}
              </a>
            </p>
          )}
        </div>
      </div>

      <div className="flex min-w-0 flex-[1_1_420px] flex-col gap-7">
        <div>
          <h1 className="m-0 font-display text-[clamp(40px,4.4vw,60px)] leading-none font-extrabold tracking-[-0.035em]">{p.name}</h1>
          <p className="mt-3 text-xl text-muted">{p.info}</p>
          {rating}
          <p aria-live="polite" className="mt-5 font-display text-[40px] leading-none font-extrabold">
            {dollars(size.price)}
          </p>
        </div>

        {p.flavours && (
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2.5 font-bold">Flavour</legend>
            <div className="flex flex-wrap gap-2">
              {p.flavours.map((label, i) => (
                <button
                  key={label}
                  type="button"
                  aria-pressed={i === f}
                  onClick={() => {
                    setF(i);
                  }}
                  className={`flex min-h-12 cursor-pointer items-center gap-2 rounded-lg px-[18px] font-semibold ${i === f ? "bg-blue text-white" : "bg-mist text-ink"}`}
                >
                  <span aria-hidden="true" className="size-3.5 rounded-full" style={{ background: flavourTones[label] }} />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {p.sizes.length > 1 && (
          <fieldset className="m-0 border-0 p-0">
            <legend className="mb-2.5 font-bold">Pack size</legend>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2">
              {p.sizes.map((s, i) => (
                <button
                  key={s.label}
                  type="button"
                  aria-pressed={i === z}
                  onClick={() => {
                    setZ(i);
                  }}
                  className={`flex min-h-16 cursor-pointer flex-col items-center justify-center rounded-lg ${
                    i === z ? "bg-sky shadow-[inset_0_0_0_2px_#1F6FEB]" : "bg-white shadow-[inset_0_0_0_1px_#8A94A1]"
                  }`}
                >
                  <span className="font-bold">{s.label}</span>
                  <span className="text-[15px] text-muted">{dollars(s.price)}</span>
                </button>
              ))}
            </div>
          </fieldset>
        )}

        {p.rx || p.isVetDiet ? (
          <div className="rounded-[10px] bg-sky px-6 py-5">
            <strong>{p.isVetDiet ? "This diet requires veterinary authorization." : "This medicine needs a prescription."}</strong> Add one in the{" "}
            <Link href="/pharmacy" className="font-bold">
              pharmacy
            </Link>{" "}
            and our doctors check it first.
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-5">
            <CartStepper line={line} name={p.name} large />
            {inCart > 0 && (
              <Link href="/cart" className="font-bold">
                Go to cart
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

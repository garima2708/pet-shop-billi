"use client";

import Link from "next/link";
import { useState } from "react";
import type { Category, Product } from "@/lib/catalog-types";
import { ProductCard } from "./ProductCard";

// Litter, toys and pharmacy: one row of filter chips over a product grid.
export function CategoryBrowser({ category, products: all }: { category: Category; products: Product[] }) {
  const slug = category.slug;
  const subtypes = [...new Set(all.map((p) => p.subtype))];
  const [pick, setPick] = useState<string | null>(null);
  const [rxFile, setRxFile] = useState<string | null>(null);
  const list = pick ? all.filter((p) => p.subtype === pick) : all;
  const isPharmacy = slug === "pharmacy";

  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-8 pb-20">
      <div role="group" aria-label={category.filterLabel} className="mb-10 flex flex-wrap gap-2">
        {[null, ...subtypes].map((s) => (
          <button
            key={s ?? "all"}
            type="button"
            aria-pressed={pick === s}
            onClick={() => setPick(s)}
            className={`press min-h-12 cursor-pointer rounded-lg px-5 font-bold ${pick === s ? "bg-blue text-white" : "bg-mist text-ink"}`}
          >
            {s ?? "All"}
          </button>
        ))}
      </div>

      {isPharmacy && (
        <div className="mb-10 flex flex-wrap items-center justify-between gap-6 rounded-[14px] bg-sky px-7 py-6">
          <div className="max-w-[40em]">
            <h2 className="m-0 text-xl font-bold">Prescription medicine</h2>
            <p className="mt-1">
              Add a prescription from your doctor and our doctors check it before we send anything. The dose depends on weight, and human medicine is never safe for a cat.
            </p>
            {rxFile && (
              <p className="mt-2 font-semibold" aria-live="polite">
                Added: {rxFile}. You can now add prescription medicine.
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-3">
            <label className="press inline-flex min-h-12 cursor-pointer items-center rounded-lg bg-blue px-6 font-bold text-white">
              {rxFile ? "Change prescription" : "Add a prescription"}
              <input type="file" accept="image/*,.pdf" className="sr-only" onChange={(e) => setRxFile(e.target.files?.[0]?.name ?? null)} />
            </label>
            <Link href="/book" className="press inline-flex min-h-12 items-center rounded-lg bg-white px-6 font-bold text-ink no-underline">
              No prescription? Book a doctor
            </Link>
          </div>
        </div>
      )}

      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-x-5 gap-y-11">
        {list.map((p) => (
          <ProductCard key={p.slug} product={p} headingLevel="h2" blocked={p.rx && !rxFile ? "Needs a prescription" : undefined} />
        ))}
      </div>
    </main>
  );
}

"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo, useState } from "react";
import type { FoodType, Product } from "@/lib/catalog-types";
import { ProductArt } from "./ProductArt";
import { ProductCard } from "./ProductCard";

const groups: { title: string; field: "age" | "flavours" | "texture" | "need"; options: string[] }[] = [
  { title: "Age", field: "age", options: ["Kitten", "Adult", "Senior"] },
  { title: "Flavour", field: "flavours", options: ["Chicken", "Tuna", "Salmon", "Turkey", "Beef"] },
  { title: "Texture", field: "texture", options: [] }, // filled from the products shown
  { title: "Health need", field: "need", options: ["Hairball", "Weight control", "Sensitive stomach", "Urinary care", "Kidney care"] },
];

const PAGE = 9;

export function FoodBrowser({ products: all, foodTypes }: { products: Product[]; foodTypes: FoodType[] }) {
  const [type, setType] = useState<string | null>(null);
  const [on, setOn] = useState<Record<string, string[]>>({});
  const [sort, setSort] = useState<"pick" | "low" | "high">("pick");
  const [showAll, setShowAll] = useState(false);

  const list = useMemo(() => {
    const hit = (field: string, values: (string | undefined)[]) => {
      const active = on[field] ?? [];
      return active.length === 0 || values.some((v) => v && active.includes(v));
    };
    const found = all.filter(
      (p) =>
        (!type || p.foodType === type) &&
        hit("age", [p.age]) &&
        hit("flavours", p.flavours ?? []) &&
        hit("texture", [p.texture]) &&
        hit("need", [p.need]),
    );
    if (sort === "pick") return found;
    return [...found].sort((a, b) => (sort === "low" ? a.sizes[0].price - b.sizes[0].price : b.sizes[0].price - a.sizes[0].price));
  }, [all, type, on, sort]);

  // Texture options follow the chosen kind of food (treats are Crunchy, Lickable…).
  const textures = [...new Set(all.filter((p) => !type || p.foodType === type).flatMap((p) => (p.texture ? [p.texture] : [])))];
  const filterGroups = groups.map((g) => (g.field === "texture" ? { ...g, options: textures } : g));

  const filtered = Object.values(on).some((v) => v.length > 0);
  const shown = showAll ? list : list.slice(0, PAGE);
  const toggle = (field: string, value: string) =>
    setOn((x) => {
      const cur = x[field] ?? [];
      return { ...x, [field]: cur.includes(value) ? cur.filter((v) => v !== value) : [...cur, value] };
    });

  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-8 pb-20">
      <div role="group" aria-label="Kind of food" className="-mx-1 mb-12 flex snap-x snap-mandatory scroll-px-1 gap-4 overflow-x-auto px-1 pt-1 pb-4">
        {foodTypes.map((t) => {
          const selected = type === t.slug;
          const body = (
            <>
              <div className="relative h-[150px] overflow-hidden bg-mist">
                {t.imageUrl ? (
                  <Image src={t.imageUrl} alt="" fill sizes="300px" className="object-cover" />
                ) : (
                  <div className="pic mx-auto h-full w-[140px] py-2">
                    <ProductArt kind={t.art.kind} tone={t.art.tone} />
                  </div>
                )}
              </div>
              <div className="flex flex-1 flex-col p-5 text-left">
                <span className="text-[22px] leading-tight font-bold">{t.name}</span>
                <span className="mt-1.5 text-muted">{t.description}</span>
                <span className="mt-4 font-bold">Great for:</span>
                <span>{t.greatFor}</span>
                {t.imageCredit && <span className="mt-3 text-xs text-muted">Photo: {t.imageCredit}</span>}
              </div>
            </>
          );
          const cls = `card flex w-[260px] shrink-0 snap-start flex-col overflow-hidden rounded-[14px] bg-white text-ink no-underline cursor-pointer ${
            selected ? "shadow-[0_0_0_3px_#1F6FEB]" : "shadow-[0_0_0_1px_#D5DAE1]"
          }`;
          return (
            <button
              key={t.slug}
              type="button"
              aria-pressed={selected}
              className={cls}
              onClick={() => {
                setType(selected ? null : t.slug);
                setOn((x) => ({ ...x, texture: [] }));
                setShowAll(false);
              }}
            >
              {body}
            </button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-start gap-10">
        <aside aria-label="Filters" className="min-w-0 flex-[1_1_220px]">
          {filterGroups.map((g) => (
            <details key={g.title} open className="border-t border-line py-3">
              <summary className="cursor-pointer py-1.5 font-bold">{g.title}</summary>
              <div className="py-1">
                {g.options.map((o) => (
                  <label key={o} className="flex min-h-11 cursor-pointer items-center gap-3">
                    <input
                      type="checkbox"
                      checked={(on[g.field] ?? []).includes(o)}
                      onChange={() => toggle(g.field, o)}
                      className="m-0 size-5 accent-ink"
                    />
                    {o}
                  </label>
                ))}
              </div>
            </details>
          ))}
        </aside>

        <div className="min-w-0 flex-[999_1_640px]">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <span aria-live="polite">
                {list.length} {list.length === 1 ? "product" : "products"}
                {type && <> in {foodTypes.find((t) => t.slug === type)?.name.toLowerCase()}</>}
              </span>
              {(filtered || type) && (
                <button
                  type="button"
                  onClick={() => {
                    setOn({});
                    setType(null);
                  }}
                  className="min-h-11 cursor-pointer font-bold underline"
                >
                  Clear filters
                </button>
              )}
            </div>
            <label className="flex items-center gap-2.5 font-semibold">
              Sort by
              <select
                value={sort}
                onChange={(e) => setSort(e.target.value as typeof sort)}
                className="min-h-11 rounded-lg bg-mist px-3.5"
              >
                <option value="pick">Our picks</option>
                <option value="low">Price, low to high</option>
                <option value="high">Price, high to low</option>
              </select>
            </label>
          </div>

          {type === "vet-diet" && (
            <div className="mb-6 rounded-[10px] bg-mist px-6 py-5">
              <strong>Vet diets are for cats with a diagnosed condition.</strong> Not sure?{" "}
              <Link href="/book" className="font-bold">
                Ask a cat doctor first
              </Link>
            </div>
          )}

          {list.length === 0 ? (
            <p className="m-0 rounded-[10px] bg-mist p-10 text-xl">Nothing matches all of those. Clear a filter to see more.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-x-5 gap-y-11">
              {shown.map((p) => (
                <ProductCard key={p.slug} product={p} preferFlavour={on.flavours} headingLevel="h2" blocked={p.isVetDiet ? "Needs veterinary authorization" : undefined} />
              ))}
            </div>
          )}

          {list.length > shown.length && (
            <div className="mt-12 text-center">
              <button type="button" onClick={() => setShowAll(true)} className="press min-h-12 cursor-pointer rounded-lg bg-mist px-7 font-bold">
                Show all {list.length} products
              </button>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

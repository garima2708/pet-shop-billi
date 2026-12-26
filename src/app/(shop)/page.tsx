import Link from "next/link";
import { io } from "next/cache";
import { AskBilliHome } from "@/components/AskBilli";
import { ProductArt } from "@/components/ProductArt";
import { ProductCard } from "@/components/ProductCard";
import { getCategories, getPicks, getVisitTypes, productsIn } from "@/lib/catalog";
import { dollars } from "@/lib/format";

// Categories, picks (product_picks), visit fees and prices come from
// Postgres (cached, see lib/catalog.ts).
export default async function Home() {
  await io();
  const [categories, foods, toys, visitTypes, pharmacy] = await Promise.all([
    getCategories(),
    getPicks("home-food"),
    getPicks("home-toys"),
    getVisitTypes(),
    productsIn("pharmacy"),
  ]);

  return (
    <main>
      <AskBilliHome />

      <section aria-labelledby="shop" className="mx-auto max-w-[1280px] px-6">
        <h2 id="shop" className="sr-only">
          Shop by section
        </h2>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
          {categories.map((c) => (
            <Link
              key={c.slug}
              href={`/${c.slug}`}
              className={`press card flex flex-col gap-1 rounded-[14px] p-6 text-ink no-underline ${c.slug === "pharmacy" ? "bg-sky" : "bg-mist"}`}
            >
              <div className={`pic mx-auto mb-2 w-full max-w-[180px] ${c.slug === "pharmacy" ? "rounded-[10px] bg-white p-3.5" : ""}`}>
                <ProductArt kind={c.art.kind} tone={c.art.tone} />
              </div>
              <span className="font-display text-[28px] leading-[1.1] font-extrabold tracking-[-0.03em]">{c.name}</span>
              <span>{c.shelfBlurb}</span>
            </Link>
          ))}
        </div>
      </section>

      <Shelf title="Fill the bowl" href="/food" more="See all cat food">
        {foods.map((p) => (
          <ProductCard key={p.slug} product={p} />
        ))}
      </Shelf>

      <section className="bg-mist">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-12 px-6 py-[72px]">
          <div className="min-w-0 flex-[1_1_400px]">
            <h2 className="m-0 font-display text-[42px] leading-[1.05] font-extrabold tracking-[-0.03em]">Off their food? Hiding? Ask a cat doctor.</h2>
            <p className="mt-5 mb-7 max-w-[32em] text-[19px]">
              Tell us what&apos;s wrong, pick a doctor and choose a time. If your cat needs medicine, our pharmacy delivers it.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link href="/book" className="press rounded-lg bg-blue px-7 py-[13px] text-lg font-bold text-white no-underline hover:text-white">
                Book a doctor
              </Link>
              <Link href="/pharmacy" className="press rounded-lg bg-white px-7 py-[13px] text-lg font-bold text-ink no-underline">
                Visit the pharmacy
              </Link>
            </div>
          </div>
          <div className="min-w-0 flex-[1_1_440px] rounded-[10px] bg-white px-7 py-2">
            {[...visitTypes.map((v) => ({ label: v.name, info: v.info, price: dollars(v.feeCents) })), { label: "Pharmacy", info: "Medicine to your door, prescriptions checked", price: `From ${dollars(Math.min(...pharmacy.map((p) => p.sizes[0].price)))}` }].map(
              (row, i, all) => (
                <div key={row.label} className={`flex justify-between gap-5 py-[22px] ${i < all.length - 1 ? "border-b border-line" : ""}`}>
                  <div>
                    <h3 className="m-0 text-xl font-bold">{row.label}</h3>
                    <p className="mt-0.5 text-muted">{row.info}</p>
                  </div>
                  <span className="text-xl font-bold whitespace-nowrap">{row.price}</span>
                </div>
              ),
            )}
          </div>
        </div>
      </section>

      <Shelf title="For the 3 am zoomies" href="/toys" more="See all cat toys">
        {toys.map((p) => (
          <ProductCard key={p.slug} product={p} />
        ))}
      </Shelf>
    </main>
  );
}

function Shelf({ title, href, more, children }: { title: string; href: string; more: string; children: React.ReactNode }) {
  return (
    <section className="mx-auto max-w-[1280px] px-6 py-[72px]">
      <div className="mb-7 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="m-0 font-display text-[42px] leading-[1.1] font-extrabold tracking-[-0.03em]">{title}</h2>
        <Link href={href} className="py-2.5 font-bold">
          {more}
        </Link>
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,270px),1fr))] gap-x-5 gap-y-8">{children}</div>
    </section>
  );
}

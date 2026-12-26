import type { Metadata } from "next";
import { io } from "next/cache";
import { CategoryBrowser } from "@/components/CategoryBrowser";
import { PageTitle } from "@/components/PageTitle";
import { getCategory, productsIn } from "@/lib/catalog";

export const metadata: Metadata = { title: "Pharmacy" };

// Category and products come from Postgres (cached, see lib/catalog.ts).
export default async function Page() {
  await io();
  const [c, products] = await Promise.all([getCategory("pharmacy"), productsIn("pharmacy")]);
  return (
    <>
      <PageTitle title={c.title} blurb={c.blurb} />
      <CategoryBrowser category={c} products={products} />
    </>
  );
}

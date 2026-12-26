import type { Metadata } from "next";
import { io } from "next/cache";
import { FoodBrowser } from "@/components/FoodBrowser";
import { PageTitle } from "@/components/PageTitle";
import { getCategory, getFoodTypes, productsIn } from "@/lib/catalog";

export const metadata: Metadata = { title: "Cat food" };

// Category, food types and products come from Postgres (cached, see lib/catalog.ts).
export default async function FoodPage() {
  await io();
  const [c, foodTypes, products] = await Promise.all([getCategory("food"), getFoodTypes(), productsIn("food")]);
  return (
    <>
      <PageTitle title={c.title} blurb={c.blurb} />
      <FoodBrowser products={products} foodTypes={foodTypes} />
    </>
  );
}

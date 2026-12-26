import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { ProductBuyBox } from "@/components/ProductBuyBox";
import { ProductReviews, RatingSummaryLink } from "@/components/ProductReviews";
import { getCategory, getProduct, getProducts } from "@/lib/catalog";

const INGREDIENTS_TITLE = { pharmacy: "Active ingredients", litter: "Materials", toys: "Materials" } as const;
const HOW_TO_TITLE = { food: "Feeding instructions", pharmacy: "Dosage and storage", litter: "How to use", toys: "How to play" } as const;
const DELIVERY =
  "Free delivery on orders over $49, otherwise $4.95. Orders placed by 2 pm ship the same day and usually arrive in 1 to 3 business days. Changed your mind? Return unopened items within 30 days for a full refund. If your cat won't eat a food, we'll take it back opened too.";
const RX_DELIVERY =
  "Prescription items ship once our pharmacy team has checked the prescription with your vet, usually within 1 business day. Delivery is free on orders over $49, otherwise $4.95. For safety, prescription medicine can't be returned once it has shipped.";

// Built from the products table, so the build needs the database.
export async function generateStaticParams() {
  return (await getProducts()).map((p) => ({ slug: p.slug }));
}

export async function generateMetadata({ params }: PageProps<"/product/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: (await getProduct(slug))?.name ?? "Product" };
}

export default function ProductPage({ params }: PageProps<"/product/[slug]">) {
  return (
    <main className="mx-auto max-w-[1280px] px-6 pt-8 pb-20">
      <Suspense fallback={<div className="h-[640px] rounded-[14px] bg-mist" aria-label="Loading product" />}>
        <ProductDetails params={params} />
      </Suspense>
    </main>
  );
}

async function ProductDetails({ params }: { params: PageProps<"/product/[slug]">["params"] }) {
  const { slug } = await params;
  const product = await getProduct(slug);
  if (!product) notFound();
  const category = await getCategory(product.category);

  return (
    <>
      <Link href={`/${category.slug}`} className="inline-block py-2.5 font-bold">
        ← Back to {category.title.toLowerCase()}
      </Link>
      <ProductBuyBox
        product={product}
        rating={
          <Suspense fallback={<span className="mt-3 block h-6" />}>
            <RatingSummaryLink slug={product.slug} />
          </Suspense>
        }
      />

      <div className="mt-16 flex flex-wrap items-start gap-10">
        <div className="min-w-0 flex-[2_1_520px]">
          <details open className="border-t border-line py-4">
            <summary className="cursor-pointer py-1 text-xl font-bold">Description</summary>
            <p className="mt-3 whitespace-pre-line text-muted">{product.description}</p>
            {product.category === "food" && product.ingredients && (
              <div className="mt-5">
                <h3 className="text-base font-bold">Ingredients</h3>
                <p className="mt-2 whitespace-pre-line text-muted">{product.ingredients}</p>
                {product.source?.ingredientLabels?.map((url, index, labels) => (
                  <a key={url} href={url} target="_blank" rel="noopener noreferrer" className="mt-2 block text-sm font-semibold">
                    {labels.length === 1 ? "Manufacturer ingredient label" : `Manufacturer ingredient label ${index + 1}`}
                  </a>
                ))}
              </div>
            )}
          </details>
          {[
            ...(product.category === "food" ? [] : [[INGREDIENTS_TITLE[product.category], product.ingredients]]),
            [HOW_TO_TITLE[product.category], product.howTo],
            ["Delivery and returns", product.rx || product.isVetDiet ? RX_DELIVERY : DELIVERY],
          ]
            .filter((row): row is [string, string] => Boolean(row[1]))
            .map(([title, text]) => (
              <details key={title} open={product.category === "litter" && title === "Materials"} className="border-t border-line py-4">
                <summary className="cursor-pointer py-1 text-xl font-bold">{title}</summary>
                <p className="mt-3 text-muted">{text}</p>
              </details>
            ))}
        </div>
        <aside className="min-w-0 flex-[1_1_300px] rounded-[14px] bg-mist p-7">
          <h2 className="m-0 text-xl font-bold">
            {product.category === "food" ? "Changing your cat's food?" : "Not sure it suits your cat?"}
          </h2>
          <p className="mt-2 mb-5">Ask a cat doctor about diet and allergies on a video call.</p>
          <Link href="/book" className="press inline-block rounded-lg bg-blue px-6 py-3 font-bold text-white no-underline hover:text-white">
            Book a doctor
          </Link>
        </aside>
      </div>

      <Suspense fallback={<div className="mt-16 h-80 rounded-[14px] bg-mist" aria-label="Loading reviews" />}>
        <ProductReviews slug={product.slug} productName={product.name} />
      </Suspense>
    </>
  );
}

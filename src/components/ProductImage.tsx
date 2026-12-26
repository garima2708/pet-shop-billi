import Image from "next/image";
import { ProductArt } from "./ProductArt";

// A real photo when one is set, otherwise the drawn product art.
export function ProductImage({
  imageUrl,
  kind,
  tone,
  alt,
  sizes = "270px",
}: {
  imageUrl?: string | null;
  kind: string;
  tone: string;
  alt: string;
  sizes?: string;
}) {
  if (imageUrl) {
    // Older saved carts may still reference the original product JPEGs.
    const src = imageUrl.replace(/^(\/products\/[a-z0-9-]+)\.jpg$/, "$1.webp");
    return (
      <div className="relative aspect-square w-full overflow-hidden rounded-lg bg-white">
        <Image src={src} alt={alt} fill sizes={sizes} className="object-contain" />
      </div>
    );
  }
  return <ProductArt kind={kind} tone={tone} />;
}

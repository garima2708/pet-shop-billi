import { flavourTones, type Product } from "@/lib/catalog-types";
import type { CartLine } from "@/components/cart";

// The cart line for one product, flavour and pack size.
export function cartLineFor(p: Product, flavour: string | undefined, sizeIndex: number): Omit<CartLine, "qty"> {
  const size = p.sizes[sizeIndex];
  return {
    key: [p.slug, flavour, size.label].filter(Boolean).join("|"),
    slug: p.slug,
    name: p.name,
    info: [flavour, p.sizes.length > 1 || flavour ? size.label : p.info].filter(Boolean).join(", "),
    kind: p.kind,
    category: p.category,
    tone: flavour ? flavourTones[flavour] : p.tone,
    imageUrl: p.imageUrl,
    price: size.price,
  };
}

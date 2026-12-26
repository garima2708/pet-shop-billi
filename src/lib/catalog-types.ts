// Shapes the pages use for catalogue and account data, plus page-only presentation
// constants. Safe to import from client components: no data, no database.
// The data itself is read from Postgres by lib/catalog.ts and lib/account.ts.

export type CategorySlug = "food" | "litter" | "toys" | "pharmacy";

export type Category = {
  slug: CategorySlug;
  name: string;
  title: string;
  blurb: string;
  shelfBlurb: string;
  filterLabel: string;
  art: { kind: string; tone: string };
};

// price is in US cents.
export type Size = { label: string; price: number };

export type Product = {
  slug: string;
  name: string;
  category: CategorySlug;
  subtype: string;
  info: string;
  kind: string;
  tone: string;
  sizes: Size[];
  flavours?: string[];
  foodType?: string;
  age?: "Kitten" | "Adult" | "Senior";
  texture?: string;
  need?: string;
  isVetDiet?: boolean;
  rx?: boolean;
  // Short paragraph about the product, shown above the ingredients.
  description: string;
  // Main ingredients and guaranteed analysis (food), active ingredients (pharmacy)
  // or materials (everything else), shown on the product page.
  ingredients?: string;
  // Feeding guide (food), dosage and storage (pharmacy), or how to use and care for it.
  howTo?: string;
  imageUrl?: string | null;
  source?: { name: string; url: string; ingredientLabels?: string[] };
};

export type FoodType = {
  slug: string;
  name: string;
  description: string;
  greatFor: string | null;
  imageUrl: string | null;
  imageCredit: string | null;
  art: { kind: string; tone: string };
};

export type Doctor = {
  slug: string;
  name: string;
  description: string;
  specialty: string | null;
  photoUrl: string | null;
  yearsExperience: number | null;
  hours: string; // working hours, e.g. "Mon–Fri 9am–12pm, 1pm–5pm"
};

export type VisitType = { slug: string; name: string; info: string | null; feeCents: number; mode: "online" | "offline" };

// ---------- Account ----------

export type Cat = {
  id?: number;
  name: string;
  coat: string;
  mark: string;
  line: string;
  facts: [string, string][];
  health: [string, string][];
  meds: { name: string; info: string; kind: string; tone: string }[];
  visit: string;
  visitInfo: string;
  hasVisit: boolean;
  visitRef?: string; // the next visit, to manage it at /appointments/{ref}
};

export type OrderLine = { key?: string; slug: string; name: string; info: string; kind: string; tone: string; price: number; qty: number };

export type Order = {
  id: string; // ref, e.g. "BL-7K2M9QXA"
  date: string;
  status: "Ordered" | "Packed" | "On the way" | "Delivered" | "Cancelled";
  total: number;
  lines: OrderLine[];
  // Dates for the tracking bar: ordered, packed, shipped, delivered ("" when not yet).
  track: [string, string, string, string];
};

// What a cat usually gets: a product, and the pack size (index) and flavour last bought.
export type RegularBuy = { slug: string; size?: number; flavour?: string };

// ---------- Presentation (not data) ----------

export const categoryHref = (slug: CategorySlug) => `/${slug}`;

// Drawing colour for each flavour on product cards.
export const flavourTones: Record<string, string> = {
  Chicken: "#F58A1F",
  Tuna: "#5FAEF5",
  Salmon: "#FFB56B",
  Lamb: "#F2A7B5",
  Turkey: "#FFD25A",
  Duck: "#9FDCF0",
  Beef: "#E98A7B",
  Trout: "#5FAEF5",
  Shrimp: "#F2A7B5",
  Whitefish: "#9FDCF0",
};

export const TEXTURE_LABEL: Record<string, string> = {
  kibble: "Kibble",
  pate: "Pâté",
  chunks_in_gravy: "Chunks in gravy",
  shreds: "Shreds",
  flakes: "Flakes",
  mousse: "Mousse",
  broth: "Broth",
  freeze_dried: "Freeze-dried",
  raw: "Raw",
  puree: "Purée",
};

export const AGE_LABEL = { kitten: "Kitten", adult: "Adult", senior: "Senior" } as const;

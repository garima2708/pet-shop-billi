// SAMPLE DATA: the sample customer's past orders (the ones My account and Ask Billi
// used to show), as real orders. Lines name a product, its pack size (index into the
// product's sizes) and the cat it was for; the seed prices them from the variants.
// Each cat's "regular buys" are worked out from these lines and its medicines.
export type SampleOrderLine = { product: string; size?: number; flavour?: string; cat?: string; qty?: number };
export type SampleOrder = {
  ref: string;
  owner: string; // users.email
  placedAt: string;
  status: "paid" | "shipped" | "delivered";
  shippedAt?: string;
  deliveredAt?: string;
  lines: SampleOrderLine[];
};

export const sampleOrders: SampleOrder[] = [
  {
    ref: "BL-1873",
    owner: "asha@example.com",
    placedAt: "2026-10-18T09:12:00-07:00",
    status: "delivered",
    shippedAt: "2026-10-19T15:00:00-07:00",
    deliveredAt: "2026-10-21T13:30:00-07:00",
    lines: [
      { product: "fancy-feast-kitten", flavour: "Turkey", cat: "Tara" },
      { product: "smartykat-skitter-critters", cat: "Tara" },
    ],
  },
  {
    ref: "BL-1911",
    owner: "asha@example.com",
    placedAt: "2026-11-09T10:05:00-08:00",
    status: "delivered",
    shippedAt: "2026-11-10T14:00:00-08:00",
    deliveredAt: "2026-11-12T12:10:00-08:00",
    lines: [
      { product: "purina-one-plus-hairball", size: 1, cat: "Miso" },
      { product: "royal-canin-kitten", size: 1, cat: "Tara" },
    ],
  },
  {
    ref: "BL-1986",
    owner: "asha@example.com",
    placedAt: "2026-12-02T08:40:00-08:00",
    status: "delivered",
    shippedAt: "2026-12-03T15:20:00-08:00",
    deliveredAt: "2026-12-05T11:00:00-08:00",
    lines: [
      { product: "dr-elsey-s-ultra-clumping-litter", cat: "Miso" },
      { product: "inaba-churu-chicken-puree", cat: "Miso" },
    ],
  },
  {
    ref: "BL-2048",
    owner: "asha@example.com",
    placedAt: "2026-12-20T18:25:00-08:00",
    status: "shipped",
    shippedAt: "2026-12-22T10:00:00-08:00",
    lines: [
      { product: "purina-one-plus-hairball", size: 1, cat: "Miso" },
      { product: "fancy-feast-classic-pate" },
      { product: "frisco-bird-teaser-wand", cat: "Miso" },
    ],
  },
];

// Rows of the benefits table (the "Health need" filter on /food).
import type * as s from "@/db/schema";

export type BenefitData = Omit<(typeof s.benefits)["$inferInsert"], "id">;

export const benefits: BenefitData[] = [
  { slug: "hairball", name: "Hairball" },
  { slug: "weight-control", name: "Weight control" },
  { slug: "urinary-care", name: "Urinary care" },
  { slug: "kidney-care", name: "Kidney care" },
  { slug: "sensitive-stomach", name: "Sensitive stomach" },
];

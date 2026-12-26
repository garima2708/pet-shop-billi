// Initial rows of users and cats, plus each cat's health record and medicines: the
// sample customer and her cats.
// Links use natural keys (owner email, product slug); the seed swaps them for ids.
// The sample customer signs in with SAMPLE_PASSWORD (see src/db/seed.ts).
import type * as s from "@/db/schema";

export type UserData = Omit<(typeof s.users)["$inferInsert"], "id" | "createdAt">;
export type CatData = Omit<(typeof s.cats)["$inferInsert"], "id" | "userId" | "usualFoodId"> & {
  owner: string; // users.email
  usualFood?: string; // products.slug
  care?: Omit<(typeof s.catCareEvents)["$inferInsert"], "id" | "catId" | "createdAt">[];
  medicines?: { name: string; product?: string; nextDoseOn?: string }[];
};

export const users: UserData[] = [
  { name: "Asha Verma", email: "asha@example.com", phone: "(415) 555-0137", address: "1420 Larkin St, Apt 3B, San Francisco, CA 94109" },
];

export const cats: CatData[] = [
  {
    owner: "asha@example.com",
    name: "Miso",
    birthday: "2022-05-08",
    weightKg: "4.6",
    coat: "#F58A1F",
    markColour: "#B85A00",
    description: "Ginger tabby",
    livesIndoors: true,
    isNeutered: true,
    avoids: "Beef",
    usualFood: "purina-one-plus-hairball",
    care: [
      { kind: "checkup", name: "Check-up", doneOn: "2026-09-02" },
      { kind: "vaccine", name: "Rabies vaccine", dueOn: "2027-03-14" },
      { kind: "deworming", name: "Deworming", dueOn: "2027-01-10" },
    ],
    medicines: [
      { name: "Flea and tick drops", product: "frontline-plus-for-cats", nextDoseOn: "2027-01-05" },
      { name: "Deworming tablets", product: "elanco-tapeworm-dewormer", nextDoseOn: "2027-01-10" },
    ],
  },
  {
    owner: "asha@example.com",
    name: "Tara",
    birthday: "2026-05-19",
    weightKg: "2.3",
    coat: "#9AA7B8",
    markColour: "#627188",
    description: "Grey kitten",
    livesIndoors: true,
    isNeutered: false,
    avoids: null,
    usualFood: "royal-canin-kitten",
    care: [
      { kind: "checkup", name: "Check-up", doneOn: "2026-11-20" },
      { kind: "vaccine", name: "Second vaccine", dueOn: "2027-01-05" },
      { kind: "deworming", name: "Deworming", dueOn: "2027-01-08" },
    ],
    medicines: [{ name: "Deworming tablets", product: "elanco-tapeworm-dewormer", nextDoseOn: "2027-01-08" }],
  },
];

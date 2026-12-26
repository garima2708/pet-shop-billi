// Rows of the food_types table: the cards on the Food page, used to group food products.
// Copy is original to billi. Set imageUrl (and imageCredit) when a licensed photo
// is available; until then the card shows drawn product art.

import type * as s from "@/db/schema";

// A row of the food_types table (sort_order is the position in this list), plus the
// drawn art the card shows until a photo is set. The table has no art columns.
export type FoodType = Omit<(typeof s.foodTypes)["$inferInsert"], "id" | "sortOrder"> & {
  art: { kind: string; tone: string };
};

export const foodTypes: FoodType[] = [
  {
    slug: "wet",
    name: "Wet food",
    description: "Pâté, chunks and shreds in gravy or broth, soft enough for any age.",
    greatFor: "Cats who don't drink much, fussy appetites",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "can", tone: "#5FAEF5" },
  },
  {
    slug: "dry",
    name: "Dry food",
    description: "Crunchy kibble that stays fresh in the bag and keeps teeth busy.",
    greatFor: "Everyday meals, a bowl left out to nibble",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "bag", tone: "#F58A1F" },
  },
  {
    slug: "toppers",
    name: "Food toppers",
    description: "Broth, gravy and crumbles to spoon over the usual meal.",
    greatFor: "Tempting a bored eater, extra protein",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "tube", tone: "#FFD25A" },
  },
  {
    slug: "freeze-dried",
    name: "Freeze-dried",
    description: "Real meat with the water taken out: light, shelf-stable and very meaty.",
    greatFor: "High-protein meals, a topper or treat",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "tub", tone: "#9FDCF0" },
  },
  {
    slug: "raw",
    name: "Raw food",
    description: "Uncooked meat recipes, freeze-dried so they keep without a freezer.",
    greatFor: "Cats on a raw diet (ask a doctor first)",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "tub", tone: "#E98A7B" },
  },
  {
    slug: "trial",
    name: "Trial size",
    description: "Small packs and small bags to try a flavour before the big pack.",
    greatFor: "Picky eaters, switching foods slowly",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "pouch", tone: "#FFB56B" },
  },
  {
    slug: "vet-diet",
    name: "Vet diets",
    description: "Recipes for a diagnosed condition, like kidney or urinary care.",
    greatFor: "Cats a doctor has put on a special diet",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "bag", tone: "#9CC3E8" },
  },
  {
    slug: "treats",
    name: "Cat treats",
    description: "Crunchy, soft and lickable rewards they'll come running for.",
    greatFor: "Training, rewards, a bit of fuss",
    imageUrl: null,
    imageCredit: null,
    art: { kind: "biscuit", tone: "#F58A1F" },
  },
];

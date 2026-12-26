// Initial rows of the categories table (sort_order is the position in this list).
import type * as s from "@/db/schema";

export type CategoryData = Omit<(typeof s.categories)["$inferInsert"], "sortOrder">;

export const categories: CategoryData[] = [
  { slug: "food", name: "Food", title: "Cat food", blurb: "Dry, wet, raw and more, for every age and appetite.", shelfBlurb: "Dry, wet, raw, vet diets and treats", filterLabel: "Kind of food", artKind: "bag", artTone: "#F58A1F" },
  { slug: "litter", name: "Litter and accessories", title: "Litter and accessories", blurb: "Litter, boxes, bowls, beds, carriers and brushes.", shelfBlurb: "Boxes, bowls, beds, carriers", filterLabel: "Show", artKind: "tray", artTone: "#F58A1F" },
  { slug: "toys", name: "Toys", title: "Cat toys", blurb: "Something to chase, something to bite, somewhere to hide.", shelfBlurb: "Chase, bite and hide", filterLabel: "How they play", artKind: "wand", artTone: "#F58A1F" },
  { slug: "pharmacy", name: "Pharmacy", title: "Pharmacy", blurb: "Everyday care, and prescription medicine checked by our doctors.", shelfBlurb: "Everyday care and prescriptions", filterLabel: "Show", artKind: "dropper", artTone: "#F58A1F" },
];
